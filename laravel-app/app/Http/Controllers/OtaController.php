<?php

namespace App\Http\Controllers;

use App\Enums\UploadStatus;
use App\Models\Device;
use App\Models\FirmwareRelease;
use App\Models\FirmwareRollout;
use App\Services\FirmwareInoCompilerService;
use App\Services\FirmwareOtaService;
use App\Services\OtaResumableUploadService;
use App\Services\Upload\Exceptions\FileValidationException;
use App\Services\Upload\SecureFileUploadService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class OtaController extends Controller
{
    public function __construct(
        private readonly FirmwareOtaService $otaService
    ) {
    }

    /**
     * Device API (device.token): Cek pembaruan firmware & unduh manifest bertanda tangan HMAC-SHA256.
     */
    public function check(Request $request): JsonResponse
    {
        /** @var Device $device */
        $device = $request->attributes->get('device');

        return response()->json(
            $this->otaService->checkForDevice($device, $request->getSchemeAndHttpHost(), 'HTTP_FALLBACK')
        );
    }

    /**
     * Device API (device.token): Unduh file binary firmware .bin disertai header SHA-256 & HMAC signature.
     */
    public function download(Request $request, string $version): BinaryFileResponse|JsonResponse
    {
        /** @var Device $device */
        $device = $request->attributes->get('device');

        $release = FirmwareRelease::where('version', $version)
            ->where('is_active', true)
            ->first();

        if (!$release) {
            return response()->json([
                'success' => false,
                'error' => 'FIRMWARE_NOT_FOUND',
                'message' => "Rilis firmware '{$version}' tidak ditemukan atau sudah dinonaktifkan.",
            ], 404);
        }

        if (!$release->isScanApproved()) {
            return response()->json([
                'success' => false,
                'error' => 'FIRMWARE_NOT_VERIFIED',
                'message' => "Rilis firmware '{$version}' belum lolos pemindaian keamanan.",
            ], 403);
        }

        $compat = $this->otaService->evaluateCompatibility($device, $release);

        if (!$compat['authorized']) {
            return response()->json([
                'success' => false,
                'error' => 'FIRMWARE_ACCESS_DENIED_FOR_DEVICE',
                'message' => "Token alat {$device->device_code} tidak diberi hak akses untuk mengunduh firmware {$release->version}.",
            ], 403);
        }

        if (!$compat['compatible']) {
            return response()->json([
                'success' => false,
                'error' => 'FIRMWARE_INCOMPATIBLE_WITH_DEVICE',
                'message' => 'Firmware tidak kompatibel dengan perangkat ini: ' . implode(' ', $compat['reasons']),
                'reasons' => $compat['reasons'],
            ], 422);
        }

        $absPath = $this->otaService->absoluteBinaryPath($release);
        if (!is_file($absPath)) {
            return response()->json([
                'success' => false,
                'error' => 'FIRMWARE_BINARY_MISSING',
                'message' => 'File binary firmware tidak ditemukan di penyimpanan server.',
            ], 404);
        }

        $fileSize = (int) filesize($absPath);
        $md5Hash = strtolower((string) md5_file($absPath));
        $requestedRolloutId = $request->header('X-OTA-Rollout-Id');
        $activePartitionHeader = trim((string) $request->header('X-Active-Partition', ''));
        $activePartition = $activePartitionHeader !== '' ? mb_substr($activePartitionHeader, 0, 24) : null;

        $activeRolloutQuery = $device->firmwareRollouts()
            ->where('firmware_release_id', $release->id)
            ->whereNotIn('status', ['COMPLETED', 'CANCELLED', 'ROLLED_BACK', 'FAILED']);

        $activeRollout = ($requestedRolloutId && is_numeric($requestedRolloutId))
            ? (clone $activeRolloutQuery)->where('id', (int) $requestedRolloutId)->first()
            : (clone $activeRolloutQuery)->latest('id')->first();

        $rangeHeader = (string) $request->header('Range', '');
        if ($activeRollout && $fileSize > 0) {
            if (preg_match('/bytes=(\d+)-(\d*)/i', $rangeHeader, $m)) {
                $rangeStart = (int) $m[1];
                $rangeEnd = ($m[2] !== '') ? min($fileSize - 1, (int) $m[2]) : ($fileSize - 1);

                $startedAt = $activeRollout->started_at ?? now();
                $elapsed = max(0.25, microtime(true) - $startedAt->getTimestamp());
                $speedKbps = $rangeStart > 0 ? round(($rangeStart / 1024) / $elapsed, 1) : null;
                $retryHeader = $request->header('X-OTA-Retry-Count');
                $retryCount = ($retryHeader !== null && is_numeric($retryHeader)) ? max(0, (int) $retryHeader) : 0;

                if ($rangeStart === 0) {
                    $statusPayload = [
                        'rollout_id' => $activeRollout->id,
                        'status' => 'DOWNLOADING',
                        'progress_pct' => 2,
                        'bytes_written' => 0,
                        'bytes_total' => $fileSize,
                        'phase_detail' => $retryCount >= 1
                            ? "Pemulihan WiFi (retry #{$retryCount}) · Memulai ulang stream awal..."
                            : 'Memulai stream segmen awal binary ke partisi OTA...',
                    ];
                    if ($activePartition !== null) {
                        $statusPayload['active_partition'] = $activePartition;
                    }
                    $this->otaService->recordDeviceStatus($device, $statusPayload, 'HTTP_FALLBACK');
                } else {
                    $pct = min(95, max(3, (int) round(($rangeStart / $fileSize) * 95)));
                    $sizePart = round($rangeStart / 1024) . ' / ' . round($fileSize / 1024) . ' KB';
                    $statusPayload = [
                        'rollout_id' => $activeRollout->id,
                        'status' => 'FLASHING',
                        'progress_pct' => $pct,
                        'bytes_written' => $rangeStart,
                        'bytes_total' => $fileSize,
                        'speed_kbps' => $speedKbps,
                        'phase_detail' => $retryCount >= 1
                            ? "Pemulihan WiFi (retry #{$retryCount}) · Menulis flash {$pct}% ({$sizePart})"
                            : "Menulis flash {$pct}% ({$sizePart})",
                    ];
                    if ($activePartition !== null) {
                        $statusPayload['active_partition'] = $activePartition;
                    }
                    $this->otaService->recordDeviceStatus($device, $statusPayload, 'HTTP_FALLBACK');
                }

                if ($rangeEnd + 1 >= $fileSize) {
                    $rolloutIdForTerm = $activeRollout->id;
                    $deviceIdForTerm = $device->id;
                    $otaService = $this->otaService;
                    app()->terminating(function () use ($otaService, $rolloutIdForTerm, $deviceIdForTerm, $fileSize, $activePartition) {
                        $freshRollout = FirmwareRollout::find($rolloutIdForTerm);
                        $freshDevice = Device::find($deviceIdForTerm);
                        if (
                            $freshRollout
                            && $freshDevice
                            && in_array($freshRollout->status, ['QUEUED', 'NOTIFIED', 'DOWNLOADING', 'FLASHING'], true)
                        ) {
                            $started = $freshRollout->started_at ?? now();
                            $elapsed = max(0.25, microtime(true) - $started->getTimestamp());
                            $termPayload = [
                                'rollout_id' => $freshRollout->id,
                                'status' => 'FLASHING',
                                'progress_pct' => 95,
                                'bytes_written' => $fileSize,
                                'bytes_total' => $fileSize,
                                'speed_kbps' => round(($fileSize / 1024) / $elapsed, 1),
                                'phase_detail' => '100% segmen diterima, memverifikasi MD5 & menutup partisi OTA...',
                            ];
                            if ($activePartition !== null) {
                                $termPayload['active_partition'] = $activePartition;
                            }
                            $otaService->recordDeviceStatus($freshDevice, $termPayload, 'HTTP_FALLBACK');
                        }
                    });
                }
            } elseif (in_array($activeRollout->status, ['QUEUED', 'NOTIFIED'], true)) {
                $statusPayload = [
                    'rollout_id' => $activeRollout->id,
                    'status' => 'DOWNLOADING',
                    'progress_pct' => 5,
                    'bytes_written' => 0,
                    'bytes_total' => $fileSize,
                    'phase_detail' => 'Mengunduh binary penuh via HTTP...',
                ];
                if ($activePartition !== null) {
                    $statusPayload['active_partition'] = $activePartition;
                }
                $this->otaService->recordDeviceStatus($device, $statusPayload, 'HTTP_FALLBACK');
            }
        }

        return response()->download($absPath, $release->file_name, [
            'Content-Type' => 'application/octet-stream',
            'Content-Encoding' => 'identity',
            'Cache-Control' => 'no-store, no-transform',
            'Accept-Ranges' => 'bytes',
            'X-Accel-Buffering' => 'no',
            'X-Firmware-Version' => $release->version,
            'X-Firmware-Size' => (string) $fileSize,
            'X-Firmware-Sha256' => $release->sha256_checksum,
            'X-Firmware-Md5' => $md5Hash,
            'X-Firmware-Signature' => $release->hmac_signature,
        ]);
    }

    /**
     * Device API (device.token): Laporkan progres flashing, boot health check 60s, atau auto-rollback.
     */
    public function reportStatus(Request $request): JsonResponse
    {
        /** @var Device $device */
        $device = $request->attributes->get('device');

        $validated = $request->validate([
            'rollout_id' => ['nullable', 'integer'],
            'to_version' => ['nullable', 'string', 'max:64'],
            'status' => ['required', 'in:NOTIFIED,DOWNLOADING,VERIFYING,FLASHING,REBOOTING,HEALTH_CHECK,COMPLETED,FAILED,ROLLED_BACK'],
            'progress_pct' => ['nullable', 'integer', 'min:0', 'max:100'],
            'active_partition' => ['nullable', 'string', 'max:24'],
            'boot_health_ok' => ['nullable', 'boolean'],
            'error_message' => ['nullable', 'string', 'max:500'],
            'bytes_written' => ['nullable', 'integer', 'min:0'],
            'bytes_total' => ['nullable', 'integer', 'min:0'],
            'speed_kbps' => ['nullable', 'numeric', 'min:0'],
            'phase_detail' => ['nullable', 'string', 'max:160'],
        ]);

        $rollout = $this->otaService->recordDeviceStatus($device, $validated, 'HTTP_FALLBACK');
        if (!$rollout) {
            return response()->json([
                'success' => false,
                'error' => 'OTA_ROLLOUT_NOT_FOUND',
                'message' => 'Tidak ditemukan rollout OTA untuk perangkat ini.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'message' => 'Status OTA berhasil dicatat.',
            'device_code' => $device->device_code,
            'firmware_version' => $device->fresh()->firmware_version,
            'rollout' => $rollout,
        ]);
    }

    /**
     * Super Admin / Peternak Self-OTA: Ringkasan rilis firmware & status rollout perangkat terotorisasi.
     */
    public function overview(): JsonResponse
    {
        $user = $this->authorizeOtaOperator();

        return response()->json([
            'success' => true,
            'overview' => $this->otaService->getOverview($user),
        ]);
    }

    /**
     * Super Admin: Unggah binary firmware .bin atau sketch .ino ESP32 baru melalui Secure Upload Pipeline & AI Compiler.
     */
    public function storeRelease(
        Request $request,
        SecureFileUploadService $uploadService,
        FirmwareInoCompilerService $compilerService
    ): JsonResponse {
        $admin = $this->authorizeAdmin();
        ignore_user_abort(true);
        @set_time_limit(240);

        $validated = $request->validate([
            'version' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9._-]+$/', 'unique:firmware_releases,version'],
            'channel' => ['required', 'in:stable,beta,canary'],
            'target_hardware' => ['nullable', 'string', 'max:80'],
            'min_previous_version' => ['nullable', 'string', 'max:64'],
            'rollback_timeout_s' => ['nullable', 'integer', 'min:15', 'max:300'],
            'changelog' => ['nullable', 'string', 'max:2000'],
            'is_mandatory' => ['nullable', 'boolean'],
            'allowed_device_ids' => ['nullable', 'array'],
            'allowed_device_ids.*' => ['integer', 'exists:devices,id'],
            'firmware_file' => ['required', 'file', 'max:16384'],
            'upload_token' => ['nullable', 'string', 'regex:/^[A-Za-z0-9_-]{8,64}$/'],
        ]);

        $uploadToken = (string) ($validated['upload_token'] ?? '');
        $startTime = microtime(true);
        $uploadedExt = strtolower((string) $request->file('firmware_file')->getClientOriginalExtension());
        $isProbablyIno = $uploadedExt === 'ino';

        $emitProgress = function (int $pct, string $phase, string $stageLabel, string $detail, ?string $logLine = null, array $extra = []) use ($uploadToken, $startTime) {
            if ($uploadToken === '') {
                return;
            }
            $this->otaService->publishUploadProgress($uploadToken, array_merge([
                'phase' => $phase,
                'stage_label' => $stageLabel,
                'percent' => $pct,
                'detail' => $detail,
                'log_line' => $logLine,
                'elapsed_s' => round(microtime(true) - $startTime, 1),
            ], $extra));
        };

        $emitProgress(
            $isProbablyIno ? 18 : 62,
            'SECURITY_SCAN',
            'Validasi Keamanan & Karantina',
            'Memindai magic bytes, struktur file & malware ClamAV di karantina...'
        );

        try {
            $upload = $uploadService->ingest(
                $request->file('firmware_file'),
                'firmware',
                $admin,
                null,
                ['version' => $validated['version']]
            );
        } catch (FileValidationException $e) {
            $emitProgress(100, 'FAILED', 'Validasi Gagal', $e->getMessage());

            return response()->json([
                'success' => false,
                'error' => $e->errorCode(),
                'message' => $e->getMessage(),
            ], $e->httpStatus());
        }

        if ($upload->status === UploadStatus::SCAN_FAILED) {
            $msg = $upload->rejection_reason ?: 'Pemindaian malware firmware gagal; rilis tidak dibuat.';
            $emitProgress(100, 'FAILED', 'Pemindaian Gagal', $msg);

            return response()->json([
                'success' => false,
                'error' => 'SCAN_FAILED',
                'message' => $msg,
                'upload_id' => $upload->uuid,
            ], 503);
        }

        if ($upload->status === UploadStatus::QUARANTINED || $upload->status === UploadStatus::REJECTED) {
            $msg = $upload->rejection_reason ?: 'File firmware ditolak oleh pemeriksaan keamanan.';
            $emitProgress(100, 'FAILED', 'File Ditolak', $msg);

            return response()->json([
                'success' => false,
                'error' => $upload->status->value,
                'message' => $msg,
                'upload_id' => $upload->uuid,
            ], 422);
        }

        $isAsyncPending = $upload->status === UploadStatus::PENDING_SCAN || $upload->status === UploadStatus::SCANNING;
        $isInoUpload = strtolower((string) $upload->detected_extension) === 'ino';

        $compileResult = null;
        if (! $isAsyncPending && $isInoUpload) {
            $emitProgress(28, 'COMPILING', 'Auto-Compile .ino -> .bin', 'Menyiapkan kompilasi native ESP32 dengan build cache...');

            try {
                $compileResult = $compilerService->compileFromSecureUpload(
                    $upload,
                    $validated['version'],
                    (string) ($validated['target_hardware'] ?? 'ESP32-WROOM-CoreHub-v2'),
                    function (int $pct, string $stage, string $detail, ?string $logLine) use ($emitProgress) {
                        $emitProgress($pct, $stage, 'Auto-Compile .ino -> .bin', $detail, $logLine);
                    }
                );
            } catch (\Throwable $e) {
                $errMsg = 'AI Agent gagal mengompilasi file .ino menjadi binary: ' . $e->getMessage();
                $emitProgress(100, 'FAILED', 'Kompilasi .ino Gagal', $errMsg);

                return response()->json([
                    'success' => false,
                    'error' => 'INO_COMPILE_FAILED',
                    'message' => $errMsg,
                ], 422);
            }
        }

        $emitProgress(
            $isInoUpload ? 93 : 90,
            'SIGNING',
            'SHA-256 & Tanda Tangan HMAC',
            'Menghitung checksum SHA-256, MD5 & tanda tangan HMAC-SHA256 manifest OTA...'
        );

        $release = $this->otaService->createReleaseFromSecureUpload(
            $validated,
            $upload,
            $admin->name . ' (' . $admin->role . ')',
            !$isAsyncPending,
            $isAsyncPending ? 'PENDING_SCAN' : 'CLEAN',
            $compileResult
        );

        if ($isAsyncPending) {
            $meta = is_array($upload->metadata) ? $upload->metadata : [];
            $meta['firmware_release_id'] = $release->id;
            $upload->forceFill(['metadata' => $meta])->save();

            $emitProgress(100, 'COMPLETED', 'Menunggu Pemindaian Latar', "Firmware {$release->version} masuk karantina.");

            return response()->json([
                'success' => true,
                'pending' => true,
                'message' => "Firmware {$release->version} masuk karantina untuk pemindaian keamanan sebelum diaktifkan.",
                'upload_id' => $upload->uuid,
                'scan_status' => 'PENDING_SCAN',
                'release' => $release,
                'overview' => $this->otaService->getOverview(),
            ], 202);
        }

        $durationSec = round(microtime(true) - $startTime, 1);
        $emitProgress(
            100,
            'COMPLETED',
            'Rilis Siap OTA',
            $isInoUpload
                ? "Sketch .ino dikompilasi ke .bin (" . round($release->file_size_bytes / 1024, 1) . " KB) dalam {$durationSec}s."
                : "Binary .bin (" . round($release->file_size_bytes / 1024, 1) . " KB) ditandatangani dalam {$durationSec}s.",
            null,
            [
                'version' => $release->version,
                'file_size_bytes' => $release->file_size_bytes,
                'sha256' => $release->sha256_checksum,
            ]
        );

        return response()->json([
            'success' => true,
            'message' => $isInoUpload
                ? "Sketch .ino {$release->version} berhasil diaudit & dikompilasi menjadi .bin (" . round($release->file_size_bytes / 1024, 1) . " KB) dalam {$durationSec}s."
                : "Rilis firmware {$release->version} berhasil diunggah dengan SHA-256 & tanda tangan HMAC.",
            'upload_id' => $upload->uuid,
            'scan_status' => 'CLEAN',
            'duration_s' => $durationSec,
            'release' => $release,
            'overview' => $this->otaService->getOverview(),
        ], 201);
    }

    /**
     * Super Admin: Polling progres unggah & kompilasi .ino -> .bin secara realtime.
     */
    public function uploadProgress(string $token): JsonResponse
    {
        $this->authorizeAdmin();

        if (!preg_match('/^[A-Za-z0-9_-]{8,64}$/', $token)) {
            return response()->json([
                'success' => false,
                'message' => 'Token progres unggah tidak valid.',
            ], 422);
        }

        return response()->json([
            'success' => true,
            'progress' => $this->otaService->getUploadProgress($token),
        ]);
    }

    /**
     * Super Admin: Inisialisasi atau pulihkan sesi unggah firmware bertahap (tahan putus WiFi).
     */
    public function initResumableUpload(Request $request, OtaResumableUploadService $resumable): JsonResponse
    {
        $admin = $this->authorizeAdmin();

        $validated = $request->validate([
            'upload_token' => ['required', 'string', 'regex:' . OtaResumableUploadService::TOKEN_REGEX],
            'version' => ['required', 'string', 'max:64', 'regex:/^[A-Za-z0-9._-]+$/'],
            'channel' => ['required', 'in:stable,beta,canary'],
            'target_hardware' => ['nullable', 'string', 'max:80'],
            'min_previous_version' => ['nullable', 'string', 'max:64'],
            'rollback_timeout_s' => ['nullable', 'integer', 'min:15', 'max:300'],
            'changelog' => ['nullable', 'string', 'max:2000'],
            'is_mandatory' => ['nullable', 'boolean'],
            'allowed_device_ids' => ['nullable', 'array'],
            'allowed_device_ids.*' => ['integer', 'exists:devices,id'],
            'file_name' => ['required', 'string', 'max:255'],
            'file_size' => ['required', 'integer', 'min:1', 'max:' . OtaResumableUploadService::MAX_FILE_BYTES],
            'chunk_size' => ['required', 'integer', 'min:' . OtaResumableUploadService::MIN_CHUNK_BYTES, 'max:' . OtaResumableUploadService::MAX_CHUNK_BYTES],
            'total_chunks' => ['required', 'integer', 'min:1', 'max:' . OtaResumableUploadService::MAX_TOTAL_CHUNKS],
            'file_fingerprint' => ['nullable', 'string', 'max:180'],
        ]);

        try {
            $session = $resumable->initSession($validated, $admin);
        } catch (FileValidationException $e) {
            return response()->json([
                'success' => false,
                'error' => $e->errorCode(),
                'message' => $e->getMessage(),
            ], $e->httpStatus());
        }

        return response()->json(array_merge(['success' => true], $session), 200);
    }

    /**
     * Super Admin: Unggah satu chunk firmware beserta verifikasi SHA-256 per-chunk.
     */
    public function uploadResumableChunk(
        Request $request,
        string $token,
        OtaResumableUploadService $resumable
    ): JsonResponse {
        $admin = $this->authorizeAdmin();

        if (! OtaResumableUploadService::isValidToken($token)) {
            return response()->json([
                'success' => false,
                'error' => 'INVALID_UPLOAD_TOKEN',
                'message' => 'Token sesi unggah tidak valid.',
            ], 422);
        }

        $validated = $request->validate([
            'chunk_index' => ['required', 'integer', 'min:0'],
            'chunk_sha256' => ['nullable', 'string', 'regex:/^[A-Fa-f0-9]{64}$/'],
            'chunk' => ['required', 'file', 'max:2560'],
        ]);

        try {
            $chunkRes = $resumable->storeChunk(
                $token,
                (int) $validated['chunk_index'],
                $request->file('chunk'),
                $validated['chunk_sha256'] ?? null,
                $admin
            );
        } catch (FileValidationException $e) {
            return response()->json([
                'success' => false,
                'error' => $e->errorCode(),
                'message' => $e->getMessage(),
            ], $e->httpStatus());
        }

        return response()->json(array_merge(['success' => true], $chunkRes), 200);
    }

    /**
     * Super Admin: Finalisasi sesi chunk dan jalankan kompilasi/signing secara tahan putus di server.
     */
    public function finalizeResumableUpload(string $token, OtaResumableUploadService $resumable): JsonResponse
    {
        $admin = $this->authorizeAdmin();

        if (! OtaResumableUploadService::isValidToken($token)) {
            return response()->json([
                'success' => false,
                'error' => 'INVALID_UPLOAD_TOKEN',
                'message' => 'Token sesi unggah tidak valid.',
            ], 422);
        }

        $res = $resumable->startFinalize($token, $admin);
        $status = (int) ($res['http_status'] ?? 200);
        unset($res['http_status']);

        return response()->json($res, $status);
    }

    /**
     * Super Admin: Cek status sesi unggah & kompilasi (untuk pemulihan otomatis pasca putus WiFi / reload).
     */
    public function resumableUploadStatus(string $token, OtaResumableUploadService $resumable): JsonResponse
    {
        $admin = $this->authorizeAdmin();

        if (! OtaResumableUploadService::isValidToken($token)) {
            return response()->json([
                'success' => false,
                'error' => 'INVALID_UPLOAD_TOKEN',
                'message' => 'Token sesi unggah tidak valid.',
            ], 422);
        }

        $session = $resumable->getSessionStatus($token, $admin);
        if ($session === null) {
            return response()->json([
                'success' => false,
                'error' => 'UPLOAD_SESSION_NOT_FOUND',
                'message' => 'Sesi unggah tidak ditemukan atau sudah kedaluwarsa.',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'session' => $session,
        ]);
    }

    /**
     * Super Admin: Batalkan & bersihkan sesi unggah resumable yang belum selesai.
     */
    public function abortResumableUpload(string $token, OtaResumableUploadService $resumable): JsonResponse
    {
        $admin = $this->authorizeAdmin();

        if (! OtaResumableUploadService::isValidToken($token)) {
            return response()->json([
                'success' => false,
                'message' => 'Token sesi unggah tidak valid.',
            ], 422);
        }

        $deleted = $resumable->abortSession($token, $admin);

        return response()->json([
            'success' => true,
            'aborted' => $deleted,
            'message' => $deleted ? 'Sesi unggah dibatalkan & dibersihkan.' : 'Sesi tidak aktif atau sudah selesai.',
        ]);
    }

    /**
     * Super Admin / Peternak Self-OTA: Snapshot ringan riwayat & progres rollout OTA realtime.
     */
    public function liveRollouts(): JsonResponse
    {
        $user = $this->authorizeOtaOperator();

        return response()->json([
            'success' => true,
            'live' => $this->otaService->getLiveRolloutsSnapshot($user),
        ]);
    }

    /**
     * Super Admin / Peternak Self-OTA: Batalkan rollout OTA yang macet atau sedang antri.
     */
    public function cancelRollout(FirmwareRollout $rollout): JsonResponse
    {
        $actorUser = $this->authorizeOtaOperator();
        $rollout->loadMissing('device');

        if (!$actorUser->isAdmin() && (!$rollout->device || !$rollout->device->isAccessibleBy($actorUser))) {
            return response()->json([
                'success' => false,
                'error' => 'TENANT_DEVICE_FORBIDDEN',
                'message' => 'Akses ditolak: rollout bukan milik tenant akun Anda.',
            ], 403);
        }

        $cancelled = $this->otaService->cancelRollout($rollout, $actorUser->name . ' (' . $actorUser->role . ')');

        return response()->json([
            'success' => true,
            'message' => "Rollout #{$cancelled->id} untuk {$cancelled->to_version} berhasil dibatalkan.",
            'rollout' => $cancelled,
            'live' => $this->otaService->getLiveRolloutsSnapshot($actorUser),
        ]);
    }

    /**
     * Super Admin: Buat sampel firmware binary .bin bertanda tangan resmi langsung di server untuk pengujian OTA.
     */
    public function storeSampleRelease(Request $request): JsonResponse
    {
        $admin = $this->authorizeAdmin();
        ignore_user_abort(true);
        @set_time_limit(240);

        $validated = $request->validate([
            'version' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9._-]+$/'],
            'channel' => ['nullable', 'in:stable,beta,canary'],
            'target_hardware' => ['nullable', 'string', 'max:80'],
            'min_previous_version' => ['nullable', 'string', 'max:64'],
            'allowed_device_ids' => ['nullable', 'array'],
            'allowed_device_ids.*' => ['integer', 'exists:devices,id'],
        ]);

        $release = $this->otaService->createSampleRelease(
            $validated,
            $admin->name . ' (' . $admin->role . ')'
        );

        return response()->json([
            'success' => true,
            'message' => "Sampel firmware uji {$release->version} berhasil dibuat ({$release->target_hardware}).",
            'release' => $release,
            'overview' => $this->otaService->getOverview(),
        ], 201);
    }

    /**
     * Super Admin: Atur alat IoT mana saja yang berhak mengakses rilis firmware tertentu.
     */
    public function updateReleaseAccess(Request $request, FirmwareRelease $release): JsonResponse
    {
        $this->authorizeAdmin();

        $validated = $request->validate([
            'allowed_device_ids' => ['present', 'array'],
            'allowed_device_ids.*' => ['integer', 'exists:devices,id'],
        ]);

        $updated = $this->otaService->syncDeviceAccess($release, $validated['allowed_device_ids']);

        return response()->json([
            'success' => true,
            'message' => "Hak akses perangkat untuk rilis {$updated->version} berhasil diperbarui.",
            'release' => $updated,
            'overview' => $this->otaService->getOverview(),
        ]);
    }

    /**
     * Super Admin / Peternak Self-OTA: Perbarui profil hardware & izin rilis untuk satu alat IoT tertentu.
     */
    public function updateDeviceOtaProfile(Request $request, Device $device): JsonResponse
    {
        $user = $this->authorizeOtaOperator();
        if (!$user->isAdmin() && !$device->isAccessibleBy($user)) {
            return response()->json([
                'success' => false,
                'error' => 'TENANT_DEVICE_FORBIDDEN',
                'message' => "Alat {$device->device_code} bukan milik tenant akun Anda.",
            ], 403);
        }

        $validated = $request->validate([
            'hardware_profile' => ['required', 'string', 'max:80'],
            'firmware_version' => ['nullable', 'string', 'max:64'],
            'allowed_release_ids' => ['nullable', 'array'],
            'allowed_release_ids.*' => ['integer', 'exists:firmware_releases,id'],
        ]);

        // Peternak non-admin tidak boleh memberi izin rilis baru secara sepihak lewat endpoint ini
        if (!$user->isAdmin()) {
            unset($validated['allowed_release_ids'], $validated['firmware_version']);
        }

        $updated = $this->otaService->updateDeviceProfile($device, $validated);

        return response()->json([
            'success' => true,
            'message' => "Profil OTA untuk {$updated->device_code} berhasil disimpan.",
            'overview' => $this->otaService->getOverview($user),
        ]);
    }

    /**
     * Super Admin / Peternak Self-OTA: Jadwalkan rollout ke perangkat terpilih (wajib per-alat, terisolasi tenant & kompatibel).
     */
    public function initiateRollout(Request $request): JsonResponse
    {
        $actorUser = $this->authorizeOtaOperator();

        $validated = $request->validate([
            'release_id' => ['required', 'integer', 'exists:firmware_releases,id'],
            'device_ids' => ['required', 'array', 'min:1'],
            'device_ids.*' => ['integer', 'exists:devices,id'],
        ]);

        $targetDevices = Device::whereIn('id', $validated['device_ids'])->get();
        if (!$actorUser->isAdmin()) {
            foreach ($targetDevices as $targetDev) {
                if (!$targetDev->isAccessibleBy($actorUser)) {
                    return response()->json([
                        'success' => false,
                        'error' => 'TENANT_DEVICE_FORBIDDEN',
                        'message' => "Akses ditolak: alat {$targetDev->device_code} milik tenant peternak lain.",
                    ], 403);
                }
            }
        }

        $release = FirmwareRelease::findOrFail($validated['release_id']);
        if (!$release->is_active || !$release->isScanApproved()) {
            return response()->json([
                'success' => false,
                'error' => !$release->isScanApproved() ? 'FIRMWARE_NOT_VERIFIED' : 'FIRMWARE_INACTIVE',
                'message' => "Rilis {$release->version} sedang dinonaktifkan atau belum lolos pemindaian keamanan.",
            ], 422);
        }

        if (!$actorUser->isAdmin()) {
            foreach ($targetDevices as $targetDev) {
                if (!$release->isDeviceAllowed((int) $targetDev->id)) {
                    return response()->json([
                        'success' => false,
                        'error' => 'FIRMWARE_ACCESS_DENIED_FOR_DEVICE',
                        'message' => "Alat {$targetDev->device_code} belum diberi izin akses ke versi {$release->version} oleh Super Admin.",
                    ], 403);
                }
            }
        }

        try {
            $rollouts = $this->otaService->initiateRollout(
                $release,
                $validated['device_ids'],
                $actorUser->name . ' (' . $actorUser->role . ')',
                $request->getSchemeAndHttpHost()
            );
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'success' => false,
                'error' => 'OTA_DEVICE_INCOMPATIBLE',
                'message' => $e->getMessage(),
            ], 422);
        }

        return response()->json([
            'success' => true,
            'message' => count($rollouts) . " rollout OTA untuk versi {$release->version} berhasil dijadwalkan.",
            'rollouts' => $rollouts,
            'overview' => $this->otaService->getOverview($actorUser),
        ], 201);
    }

    /**
     * Super Admin / Peternak Self-OTA: Jalankan simulasi end-to-end protokol Dual-OTA untuk perangkat yang diizinkan.
     */
    public function simulate(Request $request): JsonResponse
    {
        $actorUser = $this->authorizeOtaOperator();

        $validated = $request->validate([
            'device_id' => ['required', 'integer', 'exists:devices,id'],
            'release_id' => ['required', 'integer', 'exists:firmware_releases,id'],
            'scenario' => ['required', 'in:NORMAL_SUCCESS,INCOMPATIBLE_BLOCKED,CHECKSUM_TAMPERED,WATCHDOG_ROLLBACK_60S'],
        ]);

        $device = Device::findOrFail($validated['device_id']);
        if (!$actorUser->isAdmin() && !$device->isAccessibleBy($actorUser)) {
            return response()->json([
                'success' => false,
                'error' => 'TENANT_DEVICE_FORBIDDEN',
                'message' => "Akses ditolak: alat {$device->device_code} milik tenant peternak lain.",
            ], 403);
        }

        $release = FirmwareRelease::findOrFail($validated['release_id']);

        $simulation = $this->otaService->simulateOtaFlow(
            $device,
            $release,
            $validated['scenario'],
            $actorUser->name . ' (' . $actorUser->role . ')',
            $request->getSchemeAndHttpHost()
        );

        return response()->json([
            'success' => true,
            'simulation' => $simulation,
            'overview' => $this->otaService->getOverview($actorUser),
        ]);
    }

    /**
     * Super Admin: Aktifkan / nonaktifkan rilis firmware.
     */
    public function toggleRelease(FirmwareRelease $release): JsonResponse
    {
        $this->authorizeAdmin();

        $release->update(['is_active' => !$release->is_active]);

        return response()->json([
            'success' => true,
            'message' => "Rilis {$release->version} sekarang " . ($release->is_active ? 'AKTIF' : 'NONAKTIF') . '.',
            'overview' => $this->otaService->getOverview(),
        ]);
    }

    /**
     * Super Admin: Hapus rilis firmware beserta file binary-nya.
     */
    public function destroyRelease(FirmwareRelease $release): JsonResponse
    {
        $this->authorizeAdmin();

        $absPath = $this->otaService->absoluteBinaryPath($release);
        if (is_file($absPath)) {
            @unlink($absPath);
        }

        $ver = $release->version;
        $release->delete();

        return response()->json([
            'success' => true,
            'message' => "Rilis firmware {$ver} berhasil dihapus.",
            'overview' => $this->otaService->getOverview(),
        ]);
    }

    private function authorizeAdmin()
    {
        $user = Auth::user();
        if (!$user || !$user->isAdmin()) {
            abort(403, 'Akses terbatas untuk Super Administrator.');
        }
        return $user;
    }

    private function authorizeOtaOperator()
    {
        $user = Auth::user();
        if (
            !$user ||
            (!$user->isAdmin() && !$user->hasPermission('view_docs_api') && !$user->hasPermission('update_device_firmware'))
        ) {
            abort(403, 'Akun Anda tidak memiliki hak akses Update Firmware Alat IoT.');
        }
        return $user;
    }
}
