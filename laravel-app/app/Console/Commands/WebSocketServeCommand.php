<?php

namespace App\Console\Commands;

use App\Models\Device;
use App\Models\RelayLog;
use App\Services\FirmwareOtaService;
use App\Services\RealtimeBroadcaster;
use App\Services\TelemetryIngestionService;
use App\Services\WebSocketProtocol;
use Illuminate\Console\Command;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class WebSocketServeCommand extends Command
{
    private const MAX_CLIENTS = 256;
    private const MAX_BUFFER_BYTES = 262144;
    private const MAX_WRITE_BUFFER_BYTES = 524288;
    private const HANDSHAKE_TIMEOUT_SEC = 10;
    private const PING_INTERVAL_SEC = 25;
    private const CLIENT_IDLE_TIMEOUT_SEC = 90;

    protected $signature = 'ws:serve {--host= : Host bind (default dari config services.realtime.ws_host)} {--port= : Port bind (default dari config services.realtime.ws_port)}';
    protected $description = 'Menjalankan server WebSocket multi-protokol BanyuWening (telemetry, control, alerts, heartbeat, stream)';

    /** @var array<int, array<string, mixed>> */
    private array $clients = [];

    private int $busOffset = 0;

    public function handle(
        TelemetryIngestionService $ingestionService,
        RealtimeBroadcaster $broadcaster
    ): int {
        $host = (string) ($this->option('host') ?: config('services.realtime.ws_host', '0.0.0.0'));
        $port = (int) ($this->option('port') ?: config('services.realtime.ws_port', 8081));

        $errno = 0;
        $errstr = '';
        $server = @stream_socket_server("tcp://{$host}:{$port}", $errno, $errstr);

        if (!$server) {
            $this->error("Gagal membuka socket WebSocket di {$host}:{$port} — {$errstr} ({$errno})");
            return 1;
        }

        stream_set_blocking($server, false);

        // Mulai baca bus dari akhir file saat server dimulai agar tidak replay event lama
        $busPath = $broadcaster->busFilePath();
        if (is_file($busPath)) {
            $this->busOffset = (int) filesize($busPath);
        }

        $this->info("[✓] BanyuWening Multi-Protocol WebSocket Server aktif di ws://{$host}:{$port}");
        $this->line('    Protokol tersedia:');
        $this->line('      - /ws/telemetry  [banyuwening.telemetry.v1]  (Device token)');
        $this->line('      - /ws/control    [banyuwening.control.v1]    (Device token)');
        $this->line('      - /ws/alerts     [banyuwening.alerts.v1]     (Device token / Dashboard ticket)');
        $this->line('      - /ws/heartbeat  [banyuwening.heartbeat.v1]  (Device token)');
        $this->line('      - /ws/ota        [banyuwening.ota.v1]        (Device token)');
        $this->line('      - /ws/stream     [banyuwening.dashboard.v1]  (Dashboard ticket)');

        $lastSweepAt = time();

        while (true) {
            $read = [$server];
            $write = [];
            foreach ($this->clients as $client) {
                $read[] = $client['socket'];
                if (($client['write_buffer'] ?? '') !== '') {
                    $write[] = $client['socket'];
                }
            }

            $writeArg = empty($write) ? null : $write;
            $except = null;

            $changed = @stream_select($read, $writeArg, $except, 0, 20000); // 20ms tick
            if ($changed === false) {
                usleep(20000);
                continue;
            }

            if ($changed > 0) {
                // Drain non-blocking write queue for sockets ready to write
                if (is_array($writeArg)) {
                    foreach ($writeArg as $wSock) {
                        $wid = (int) $wSock;
                        if (isset($this->clients[$wid])) {
                            $this->flushWriteBuffer($wid);
                        }
                    }
                }

                // Terima koneksi masuk baru
                if (in_array($server, $read, true)) {
                    $conn = @stream_socket_accept($server, 0);
                    if ($conn) {
                        if (count($this->clients) >= self::MAX_CLIENTS) {
                            $errResp = WebSocketProtocol::buildHttpErrorResponse(
                                503,
                                'Service Unavailable',
                                json_encode(['success' => false, 'message' => 'Kapasitas koneksi WebSocket penuh'])
                            );
                            @fwrite($conn, $errResp);
                            @fclose($conn);
                        } else {
                            stream_set_blocking($conn, false);
                            $nowInit = time();
                            $id = (int) $conn;
                            $this->clients[$id] = [
                                'id' => $id,
                                'socket' => $conn,
                                'handshaked' => false,
                                'buffer' => '',
                                'write_buffer' => '',
                                'role' => null, // 'device' | 'dashboard'
                                'is_admin' => false,
                                'allowed_devices' => [],
                                'device_id' => null,
                                'device_code' => null,
                                'channels' => [],
                                'protocol' => null,
                                'connected_at' => $nowInit,
                                'last_activity' => $nowInit,
                                'last_ping_at' => $nowInit,
                            ];
                        }
                    }
                }

                // Baca data dari klien yang sudah terhubung
                foreach ($read as $sock) {
                    if ($sock === $server) {
                        continue;
                    }

                    $id = (int) $sock;
                    if (!isset($this->clients[$id])) {
                        continue;
                    }

                    $chunk = @fread($sock, 65536);
                    if ($chunk === '' || $chunk === false) {
                        if (feof($sock)) {
                            $this->disconnectClient($id);
                        }
                        continue;
                    }

                    $this->clients[$id]['last_activity'] = time();
                    $this->clients[$id]['buffer'] .= $chunk;
                    if (strlen($this->clients[$id]['buffer']) > self::MAX_BUFFER_BYTES) {
                        $this->disconnectClient($id);
                        continue;
                    }

                    if (!$this->clients[$id]['handshaked']) {
                        $this->handleHandshake($id, $broadcaster);
                    } else {
                        $this->handleFrames($id, $ingestionService, $broadcaster);
                    }
                }
            }

            // Tutup koneksi lambat (Slowloris) & kirim keepalive ping/prune klien idle tiap 1 detik
            $nowTs = time();
            if ($nowTs > $lastSweepAt) {
                $lastSweepAt = $nowTs;
                foreach (array_keys($this->clients) as $cid) {
                    if (!isset($this->clients[$cid])) {
                        continue;
                    }
                    $cMeta = $this->clients[$cid];
                    if (!$cMeta['handshaked']) {
                        if (($nowTs - ($cMeta['connected_at'] ?? $nowTs)) > self::HANDSHAKE_TIMEOUT_SEC) {
                            $this->disconnectClient($cid);
                        }
                        continue;
                    }

                    $lastAct = (int) ($cMeta['last_activity'] ?? $nowTs);
                    if (($nowTs - $lastAct) > self::CLIENT_IDLE_TIMEOUT_SEC) {
                        $this->disconnectClient($cid);
                        continue;
                    }

                    $lastPing = (int) ($cMeta['last_ping_at'] ?? $nowTs);
                    if (($nowTs - $lastAct) >= self::PING_INTERVAL_SEC && ($nowTs - $lastPing) >= self::PING_INTERVAL_SEC) {
                        $this->clients[$cid]['last_ping_at'] = $nowTs;
                        $this->queueRawWrite($cid, WebSocketProtocol::encodeFrame('bw-ping', WebSocketProtocol::OPCODE_PING));
                    }
                }
            }

            // Teruskan event baru dari realtime-bus.jsonl (HTTP fallback, MQTT, ML Jobs, Control)
            $this->pumpRealtimeBus($broadcaster);
        }
    }

    private function handleHandshake(int $id, RealtimeBroadcaster $broadcaster): void
    {
        $client = &$this->clients[$id];
        if (!str_contains($client['buffer'], "\r\n\r\n")) {
            if (strlen($client['buffer']) > 16384) {
                $this->rejectAndClose($id, 400, 'Bad Request', 'Header terlalu besar');
            }
            return;
        }

        $req = WebSocketProtocol::parseHttpRequest($client['buffer']);
        if (!$req) {
            $this->rejectAndClose($id, 400, 'Bad Request', 'Format HTTP Upgrade tidak valid');
            return;
        }

        $client['buffer'] = substr($client['buffer'], $req['consumed_bytes']);
        $wsKey = $req['headers']['sec-websocket-key'] ?? null;
        if (!$wsKey) {
            $this->rejectAndClose($id, 400, 'Bad Request', 'Header Sec-WebSocket-Key wajib ada');
            return;
        }

        $path = rtrim($req['path'], '/') ?: '/';
        $routeMap = [
            '/ws/telemetry' => ['channel' => 'telemetry', 'subprotocol' => 'banyuwening.telemetry.v1', 'auth' => 'device'],
            '/ws/control' => ['channel' => 'control', 'subprotocol' => 'banyuwening.control.v1', 'auth' => 'device'],
            '/ws/alerts' => ['channel' => 'alerts', 'subprotocol' => 'banyuwening.alerts.v1', 'auth' => 'either'],
            '/ws/heartbeat' => ['channel' => 'heartbeat', 'subprotocol' => 'banyuwening.heartbeat.v1', 'auth' => 'device'],
            '/ws/ota' => ['channel' => 'ota', 'subprotocol' => 'banyuwening.ota.v1', 'auth' => 'device'],
            '/ws/stream' => ['channel' => 'stream', 'subprotocol' => RealtimeBroadcaster::DASHBOARD_SUBPROTOCOL, 'auth' => 'dashboard'],
        ];

        if (!isset($routeMap[$path])) {
            $this->rejectAndClose($id, 404, 'Not Found', "Kanal WebSocket '{$path}' tidak dikenal");
            return;
        }

        $route = $routeMap[$path];
        $deviceToken = $this->extractDeviceToken($req);
        $dashboardTicket = $req['query']['ticket'] ?? null;

        $authedDevice = null;
        $authedDashboard = null;

        if ($route['auth'] === 'device') {
            $authedDevice = $deviceToken ? Device::findByPlainToken($deviceToken) : null;
            if (!$authedDevice) {
                $this->rejectAndClose($id, 401, 'Unauthorized', 'Token per alat tidak valid atau nonaktif');
                return;
            }
        } elseif ($route['auth'] === 'dashboard') {
            $authedDashboard = $dashboardTicket ? $broadcaster->verifyDashboardTicket((string) $dashboardTicket) : null;
            if (!$authedDashboard) {
                $this->rejectAndClose($id, 401, 'Unauthorized', 'Tiket sesi WebSocket dashboard tidak valid atau kedaluwarsa');
                return;
            }
        } else {
            // 'either': terima token alat atau tiket dashboard
            if ($deviceToken) {
                $authedDevice = Device::findByPlainToken($deviceToken);
            } elseif ($dashboardTicket) {
                $authedDashboard = $broadcaster->verifyDashboardTicket((string) $dashboardTicket);
            }
            if (!$authedDevice && !$authedDashboard) {
                $this->rejectAndClose($id, 401, 'Unauthorized', 'Wajib menyertakan token alat atau tiket dashboard');
                return;
            }
        }

        $supportedSubprotocols = array_values(array_merge(
            array_map(fn ($p) => $p['subprotocol'], RealtimeBroadcaster::PROTOCOLS),
            [RealtimeBroadcaster::DASHBOARD_SUBPROTOCOL]
        ));
        $selectedProtocol = WebSocketProtocol::negotiateSubprotocol(
            $req['headers']['sec-websocket-protocol'] ?? null,
            $supportedSubprotocols
        );

        $handshake = WebSocketProtocol::buildHandshakeResponse($wsKey, $selectedProtocol);
        $this->queueRawWrite($id, $handshake);
        if (!isset($this->clients[$id])) {
            return;
        }

        $client = &$this->clients[$id];
        $client['handshaked'] = true;
        $client['protocol'] = $selectedProtocol ?? $route['subprotocol'];
        $client['last_activity'] = time();
        $client['last_ping_at'] = time();

        if ($authedDevice) {
            // Deduplikasi koneksi device pada kanal yang sama agar koneksi reconnect tidak menumpuk
            foreach (array_keys($this->clients) as $otherId) {
                if ($otherId === $id || !isset($this->clients[$otherId])) {
                    continue;
                }
                $other = $this->clients[$otherId];
                if (
                    ($other['role'] ?? null) === 'device'
                    && (int) ($other['device_id'] ?? 0) === (int) $authedDevice->id
                    && ($other['channels'][0] ?? null) === $route['channel']
                ) {
                    $this->disconnectClient($otherId);
                }
            }

            if (!isset($this->clients[$id])) {
                return;
            }

            $this->clients[$id]['role'] = 'device';
            $this->clients[$id]['device_id'] = $authedDevice->id;
            $this->clients[$id]['device_code'] = $authedDevice->device_code;
            $this->clients[$id]['channels'] = [$route['channel']];

            $authedDevice->forceFill([
                'status' => 'ONLINE',
                'transport_protocol' => 'WEBSOCKET',
                'ws_connected_at' => now(),
                'token_last_used_at' => now(),
            ])->saveQuietly();

            $this->info("[WS+] Device {$authedDevice->device_code} terhubung di {$path} ({$this->clients[$id]['protocol']})");

            $this->sendJson($id, [
                'type' => 'connection.ready',
                'protocol' => $this->clients[$id]['protocol'],
                'channel' => $route['channel'],
                'device_code' => $authedDevice->device_code,
                'server_time' => now()->toIso8601String(),
            ]);

            // Jika alat terhubung ke kanal control dan ada perintah tertunda, kirim langsung
            if ($route['channel'] === 'control' && is_array($authedDevice->pending_command)) {
                $this->sendJson($id, [
                    'type' => 'control.command',
                    'protocol' => 'banyuwening.control.v1',
                    'device_code' => $authedDevice->device_code,
                    'payload' => $authedDevice->pending_command,
                    'timestamp' => now()->toIso8601String(),
                ]);
            }

            // Jika alat terhubung ke kanal OTA dan ada rilis QUEUED/NOTIFIED, push manifest sekali (hindari spam saat sedang downloading/flashing)
            if ($route['channel'] === 'ota') {
                $otaCheck = app(FirmwareOtaService::class)->checkForDevice(
                    $authedDevice,
                    (string) config('app.url'),
                    'WEBSOCKET'
                );
                $rolloutStatus = strtoupper((string) ($otaCheck['rollout_status'] ?? ''));
                if (
                    !empty($otaCheck['update_available'])
                    && !empty($otaCheck['manifest'])
                    && in_array($rolloutStatus, ['QUEUED', 'NOTIFIED'], true)
                ) {
                    $this->sendJson($id, [
                        'type' => 'ota.manifest',
                        'protocol' => 'banyuwening.ota.v1',
                        'device_code' => $authedDevice->device_code,
                        'payload' => $otaCheck['manifest'],
                        'timestamp' => now()->toIso8601String(),
                    ]);
                }
            }
        } else {
            $requestedChannels = isset($req['query']['channels'])
                ? array_filter(array_map('trim', explode(',', (string) $req['query']['channels'])))
                : ['telemetry', 'control', 'alerts', 'heartbeat', 'ota'];

            $client['role'] = 'dashboard';
            $client['is_admin'] = (bool) ($authedDashboard['is_admin'] ?? (strtoupper((string) ($authedDashboard['role'] ?? '')) === 'ADMIN'));
            $client['allowed_devices'] = is_array($authedDashboard['allowed_devices'] ?? null)
                ? $authedDashboard['allowed_devices']
                : [];
            $client['channels'] = $route['channel'] === 'stream' ? $requestedChannels : [$route['channel']];

            $this->info('[WS+] Dashboard client #' . $id . ' terhubung (' . implode(',', $client['channels']) . ')');

            $this->sendJson($id, [
                'type' => 'connection.ready',
                'protocol' => $client['protocol'],
                'channels' => $client['channels'],
                'transport' => 'WEBSOCKET',
                'server_time' => now()->toIso8601String(),
            ]);
        }
    }

    private function handleFrames(
        int $id,
        TelemetryIngestionService $ingestionService,
        RealtimeBroadcaster $broadcaster
    ): void {
        if (!isset($this->clients[$id])) {
            return;
        }

        $frames = WebSocketProtocol::decodeFrames($this->clients[$id]['buffer']);
        $isOtaChannel = (($this->clients[$id]['channels'][0] ?? null) === 'ota');

        // Coalesce burst non-terminal ota.status frames in a single batch so rapid progress bursts don't pile up DB writes
        $latestOtaProgressFrameIdx = [];
        $otaProgressFrameIndices = [];
        if ($isOtaChannel && count($frames) > 1) {
            foreach ($frames as $idx => $frame) {
                if ($frame['opcode'] !== WebSocketProtocol::OPCODE_TEXT) {
                    continue;
                }
                $decoded = json_decode($frame['payload'], true);
                if (!is_array($decoded)) {
                    continue;
                }
                $type = strtolower((string) ($decoded['type'] ?? ''));
                if ($type !== 'ota.status') {
                    continue;
                }
                $payload = is_array($decoded['payload'] ?? null) ? $decoded['payload'] : $decoded;
                $status = strtoupper((string) ($payload['status'] ?? ''));
                if (in_array($status, ['DOWNLOADING', 'FLASHING', 'VERIFYING'], true)) {
                    $key = (string) ($payload['rollout_id'] ?? 'active') . ':' . $status;
                    $otaProgressFrameIndices[$idx] = $key;
                    $latestOtaProgressFrameIdx[$key] = $idx;
                }
            }
        }

        foreach ($frames as $idx => $frame) {
            if (!isset($this->clients[$id])) {
                return;
            }

            $opcode = $frame['opcode'];
            $payload = $frame['payload'];

            if ($opcode === WebSocketProtocol::OPCODE_CLOSE) {
                $this->queueRawWrite($id, WebSocketProtocol::encodeFrame('', WebSocketProtocol::OPCODE_CLOSE));
                $this->disconnectClient($id);
                return;
            }

            if ($opcode === WebSocketProtocol::OPCODE_PING) {
                $this->queueRawWrite($id, WebSocketProtocol::encodeFrame($payload, WebSocketProtocol::OPCODE_PONG));
                continue;
            }

            if ($opcode === WebSocketProtocol::OPCODE_PONG) {
                continue;
            }

            if ($opcode === WebSocketProtocol::OPCODE_TEXT) {
                if (isset($otaProgressFrameIndices[$idx])) {
                    $key = $otaProgressFrameIndices[$idx];
                    if (($latestOtaProgressFrameIdx[$key] ?? $idx) !== $idx) {
                        continue;
                    }
                }
                $this->handleTextMessage($id, $payload, $ingestionService, $broadcaster);
            }
        }
    }

    private function handleTextMessage(
        int $id,
        string $rawPayload,
        TelemetryIngestionService $ingestionService,
        RealtimeBroadcaster $broadcaster
    ): void {
        $client = $this->clients[$id] ?? null;
        if (!$client) {
            return;
        }

        $msg = json_decode($rawPayload, true);
        if (!is_array($msg)) {
            $this->sendJson($id, [
                'type' => 'error',
                'code' => 'INVALID_JSON',
                'message' => 'Payload WebSocket harus berupa objek JSON valid.',
            ]);
            return;
        }

        $type = strtolower((string) ($msg['type'] ?? ''));

        // Ping aplikasi universal (dashboard & alat)
        if ($type === 'ping') {
            $this->sendJson($id, [
                'type' => 'pong',
                'client_ts' => $msg['ts'] ?? null,
                'server_time' => now()->toIso8601String(),
            ]);
            return;
        }

        if ($client['role'] !== 'device' || !$client['device_id']) {
            return;
        }

        try {
            $device = Device::find($client['device_id']);
        } catch (QueryException) {
            DB::reconnect();
            $device = Device::find($client['device_id']);
        }
        if (!$device || !$device->token_active) {
            $this->rejectAndClose($id, 401, 'Unauthorized', 'Token alat dicabut');
            return;
        }

        $primaryChannel = $client['channels'][0] ?? 'telemetry';

        for ($dbAttempt = 0; $dbAttempt < 2; $dbAttempt++) {
        try {
            // 1. Protokol banyuwening.telemetry.v1
            if ($primaryChannel === 'telemetry' || $type === 'telemetry') {
                $sensorData = is_array($msg['payload'] ?? null) ? $msg['payload'] : $msg;
                $result = $ingestionService->ingest($device, $sensorData, 'WEBSOCKET');

                $this->sendJson($id, [
                    'type' => 'telemetry.ack',
                    'protocol' => 'banyuwening.telemetry.v1',
                    'seq' => $msg['seq'] ?? null,
                    'reading_id' => $result['reading']->id,
                    'aerator_command' => $result['aerator_command'],
                    'failsafe_triggered' => $result['failsafe_triggered'],
                    'server_time' => now()->toIso8601String(),
                ]);
                return;
            }

            // 2. Protokol banyuwening.heartbeat.v1
            if ($primaryChannel === 'heartbeat' || $type === 'heartbeat') {
                $device->forceFill([
                    'status' => 'ONLINE',
                    'transport_protocol' => 'WEBSOCKET',
                    'last_heartbeat_at' => now(),
                    'ws_connected_at' => now(),
                ])->saveQuietly();

                $broadcaster->publish('heartbeat', 'device.heartbeat', [
                    'device_code' => $device->device_code,
                    'status' => 'ONLINE',
                    'transport_protocol' => 'WEBSOCKET',
                    'rssi' => $msg['rssi'] ?? null,
                    'uptime_s' => $msg['uptime_s'] ?? null,
                    'free_heap' => $msg['free_heap'] ?? null,
                    'battery_v' => $msg['battery_v'] ?? null,
                ], $device->device_code);

                $this->sendJson($id, [
                    'type' => 'heartbeat.pong',
                    'protocol' => 'banyuwening.heartbeat.v1',
                    'device_code' => $device->device_code,
                    'server_time' => now()->toIso8601String(),
                ]);
                return;
            }

            // 3. Protokol banyuwening.control.v1 (ACK eksekusi relay dari alat)
            if ($primaryChannel === 'control' && in_array($type, ['control.ack', 'ack'], true)) {
                $applied = strtoupper((string) ($msg['applied_action'] ?? ($msg['aerator_on'] ? 'ON' : 'OFF')));
                $device->forceFill([
                    'aerator_on' => $applied === 'ON',
                    'mode' => strtoupper((string) ($msg['mode'] ?? $device->mode)),
                    'pending_command' => null,
                    'last_heartbeat_at' => now(),
                ])->save();

                RelayLog::create([
                    'device_id' => $device->id,
                    'action' => $applied,
                    'mode' => $device->mode,
                    'reason' => 'Konfirmasi eksekusi relay via WebSocket (banyuwening.control.v1)',
                    'actor' => $device->device_code,
                    'triggered_at' => now(),
                ]);

                $broadcaster->publish('control', 'control.ack', [
                    'device_code' => $device->device_code,
                    'command_id' => $msg['command_id'] ?? null,
                    'applied_action' => $applied,
                    'aerator_on' => (bool) $device->aerator_on,
                    'mode' => $device->mode,
                ], $device->device_code);

                $this->sendJson($id, [
                    'type' => 'control.ack_recorded',
                    'protocol' => 'banyuwening.control.v1',
                    'server_time' => now()->toIso8601String(),
                ]);
                return;
            }

            // 4. Protokol banyuwening.ota.v1 (Cek manifest & laporan status flashing / rollback)
            if ($primaryChannel === 'ota' || str_starts_with($type, 'ota.')) {
                $otaService = app(FirmwareOtaService::class);
                if ($type === 'ota.check') {
                    $check = $otaService->checkForDevice($device, (string) config('app.url'), 'WEBSOCKET');
                    if (!empty($check['update_available']) && !empty($check['manifest'])) {
                        $this->sendJson($id, [
                            'type' => 'ota.manifest',
                            'protocol' => 'banyuwening.ota.v1',
                            'device_code' => $device->device_code,
                            'payload' => $check['manifest'],
                            'server_time' => now()->toIso8601String(),
                        ]);
                    } else {
                        $this->sendJson($id, [
                            'type' => 'ota.up_to_date',
                            'protocol' => 'banyuwening.ota.v1',
                            'device_code' => $device->device_code,
                            'current_version' => $device->firmware_version,
                            'server_time' => now()->toIso8601String(),
                        ]);
                    }
                    return;
                }

                $statusData = is_array($msg['payload'] ?? null) ? $msg['payload'] : $msg;
                $rollout = $otaService->recordDeviceStatus($device, $statusData, 'WEBSOCKET');
                $this->line("[OTA] {$device->device_code} rollout=#" . ($rollout?->id ?? '?') . " status=" . ($rollout?->status ?? '?') . " pct=" . ($rollout?->progress_pct ?? 0) . "% part=" . ($rollout?->active_partition ?? '-'));
                Log::info('WS OTA status', [
                    'device_code' => $device->device_code,
                    'rollout_id' => $rollout?->id,
                    'status' => $rollout?->status,
                    'progress_pct' => $rollout?->progress_pct,
                    'active_partition' => $rollout?->active_partition,
                    'boot_health_ok' => $rollout?->boot_health_ok,
                    'error_message' => $rollout?->error_message,
                ]);
                $this->sendJson($id, [
                    'type' => 'ota.status_ack',
                    'protocol' => 'banyuwening.ota.v1',
                    'device_code' => $device->device_code,
                    'rollout_id' => $rollout?->id,
                    'status' => $rollout?->status,
                    'server_time' => now()->toIso8601String(),
                ]);
                return;
            return;
            }
        } catch (QueryException $e) {
            if ($dbAttempt === 0) {
                Log::warning('WS DB connection stale, reconnecting: ' . $e->getMessage());
                DB::reconnect();
                continue;
            }
            Log::error('WS DB query error: ' . $e->getMessage());
            $this->sendJson($id, [
                'type' => 'error',
                'code' => 'PROCESSING_ERROR',
                'message' => 'Gagal memproses frame WebSocket (DB).',
            ]);
            return;
        } catch (\Throwable $e) {
            Log::error('WS message handling error: ' . $e->getMessage());
            $this->sendJson($id, [
                'type' => 'error',
                'code' => 'PROCESSING_ERROR',
                'message' => 'Gagal memproses frame WebSocket.',
            ]);
            return;
        }
        }
    }

    private function pumpRealtimeBus(RealtimeBroadcaster $broadcaster): void
    {
        $path = $broadcaster->busFilePath();
        if (!is_file($path)) {
            return;
        }

        clearstatcache(true, $path);
        $size = (int) @filesize($path);
        if ($size < $this->busOffset) {
            $this->busOffset = 0; // Bus dirotasi
        }
        if ($size === $this->busOffset) {
            return;
        }

        $fp = @fopen($path, 'rb');
        if (!$fp) {
            return;
        }

        fseek($fp, $this->busOffset);
        $content = stream_get_contents($fp, 524288);
        fclose($fp);

        if ($content === false || $content === '') {
            return;
        }

        $lastNl = strrpos($content, "\n");
        if ($lastNl === false) {
            if (strlen($content) >= 524288) {
                $this->busOffset += strlen($content);
            }
            return;
        }

        $this->busOffset += $lastNl + 1;
        $content = substr($content, 0, $lastNl);

        foreach (explode("\n", trim($content)) as $line) {
            if ($line === '') {
                continue;
            }
            $envelope = json_decode($line, true);
            if (!is_array($envelope)) {
                continue;
            }
            $this->broadcastEnvelope($envelope);
        }
    }

    private function broadcastEnvelope(array $envelope): void
    {
        $channel = $envelope['channel'] ?? 'telemetry';
        $encoded = WebSocketProtocol::encodeFrame(
            json_encode($envelope, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        );

        foreach (array_keys($this->clients) as $id) {
            if (!isset($this->clients[$id])) {
                continue;
            }
            $client = $this->clients[$id];
            if (!$client['handshaked']) {
                continue;
            }
            if (!in_array($channel, $client['channels'], true)) {
                continue;
            }
            if (!RealtimeBroadcaster::canClientReceiveEnvelope($client, $envelope)) {
                continue;
            }

            $this->queueRawWrite($id, $encoded);
        }
    }

    private function extractDeviceToken(array $req): ?string
    {
        $auth = $req['headers']['authorization'] ?? '';
        if (preg_match('/^Bearer\s+(.+)$/i', $auth, $m)) {
            return trim($m[1]);
        }

        if (!empty($req['headers']['x-device-token'])) {
            return trim($req['headers']['x-device-token']);
        }

        if (!empty($req['query']['token'])) {
            return trim((string) $req['query']['token']);
        }

        return null;
    }

    private function sendJson(int $id, array $data): void
    {
        if (!isset($this->clients[$id])) {
            return;
        }
        $frame = WebSocketProtocol::encodeFrame(
            json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)
        );
        $this->queueRawWrite($id, $frame);
    }

    private function queueRawWrite(int $id, string $bytes): void
    {
        if (!isset($this->clients[$id]) || $bytes === '') {
            return;
        }

        $this->clients[$id]['write_buffer'] .= $bytes;
        if (strlen($this->clients[$id]['write_buffer']) > self::MAX_WRITE_BUFFER_BYTES) {
            $this->disconnectClient($id);
            return;
        }

        $this->flushWriteBuffer($id);
    }

    private function flushWriteBuffer(int $id): void
    {
        if (!isset($this->clients[$id])) {
            return;
        }

        $buf = $this->clients[$id]['write_buffer'];
        if ($buf === '') {
            return;
        }

        $written = @fwrite($this->clients[$id]['socket'], $buf);
        if ($written === false) {
            $this->disconnectClient($id);
            return;
        }

        if ($written > 0) {
            $this->clients[$id]['write_buffer'] = $written >= strlen($buf)
                ? ''
                : substr($buf, $written);
        }
    }

    private function rejectAndClose(int $id, int $status, string $reason, string $message): void
    {
        if (!isset($this->clients[$id])) {
            return;
        }
        $resp = WebSocketProtocol::buildHttpErrorResponse($status, $reason, json_encode([
            'success' => false,
            'message' => $message,
        ]));
        @fwrite($this->clients[$id]['socket'], $resp);
        $this->disconnectClient($id);
    }

    private function disconnectClient(int $id): void
    {
        if (!isset($this->clients[$id])) {
            return;
        }
        $client = $this->clients[$id];
        @fclose($client['socket']);
        unset($this->clients[$id]);

        if ($client['role'] === 'device' && $client['device_code']) {
            $this->line("[WS-] Device {$client['device_code']} terputus.");
        }
    }
}
