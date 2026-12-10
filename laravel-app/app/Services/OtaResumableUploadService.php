<?php

namespace App\Services;

use App\Enums\UploadStatus;
use App\Models\FirmwareRelease;
use App\Models\User;
use App\Services\Upload\Exceptions\FileValidationException;
use App\Services\Upload\SecureFileUploadService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class OtaResumableUploadService
{
    public const TOKEN_REGEX = '/^[A-Za-z0-9_-]{12,64}$/';
    public const MIN_CHUNK_BYTES = 65536;
    public const MAX_CHUNK_BYTES = 2097152;
    public const MAX_FILE_BYTES = 16777216;
    public const MAX_TOTAL_CHUNKS = 256;

    public function __construct(
        private readonly FirmwareOtaService $otaService,
        private readonly SecureFileUploadService $uploadService,
        private readonly FirmwareInoCompilerService $compilerService,
    ) {}

    public static function isValidToken(string $token): bool
    {
        return (bool) preg_match(self::TOKEN_REGEX, $token);
    }

    public function sessionDir(string $token): string
    {
        if (! self::isValidToken($token)) {
            throw new \InvalidArgumentException('Token sesi unggah tidak valid.');
        }

        $base = rtrim(Storage::disk((string) config('uploads.quarantine.disk', 'quarantine'))->path('ota_sessions'), DIRECTORY_SEPARATOR);

        return $base . DIRECTORY_SEPARATOR . $token;
    }

    /**
     * Inisialisasi atau pulihkan sesi unggah firmware bertahap (resumable) beserta seluruh metadatanya.
     *
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    public function initSession(array $validated, User $admin): array
    {
        $this->opportunisticCleanup();

        $token = (string) $validated['upload_token'];
        $fileName = (string) $validated['file_name'];
        $ext = $this->validateFirmwareFilename($fileName);

        $fileSize = (int) $validated['file_size'];
        $chunkSize = (int) $validated['chunk_size'];
        $totalChunks = (int) $validated['total_chunks'];
        $expectedChunks = (int) ceil($fileSize / $chunkSize);

        if ($totalChunks !== $expectedChunks || $totalChunks < 1 || $totalChunks > self::MAX_TOTAL_CHUNKS) {
            throw new FileValidationException(
                'INVALID_CHUNK_GEOMETRY',
                "Jumlah chunk ({$totalChunks}) tidak sesuai dengan ukuran file & ukuran chunk."
            );
        }

        $dir = $this->sessionDir($token);
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $chunksDir = $dir . DIRECTORY_SEPARATOR . 'chunks';
        if (! is_dir($chunksDir)) {
            @mkdir($chunksDir, 0755, true);
        }

        return $this->withSessionLock($token, function () use ($token, $validated, $fileName, $ext, $fileSize, $chunkSize, $totalChunks, $admin, $chunksDir) {
            $existing = $this->readMetaUnsafe($token);
            if ($existing !== null) {
                if ((int) ($existing['user_id'] ?? 0) !== (int) $admin->id && ! $admin->isAdmin()) {
                    abort(403, 'Sesi unggah ini milik pengguna lain.');
                }

                // Pastikan chunk yang tercatat di meta benar-benar ada di disk
                $verifiedChunks = $this->scanExistingChunks($chunksDir, (int) ($existing['total_chunks'] ?? $totalChunks));
                if (($existing['status'] ?? '') === 'UPLOADING' && $verifiedChunks !== ($existing['received_chunks'] ?? [])) {
                    $existing['received_chunks'] = $verifiedChunks;
                    $existing['updated_at'] = now()->toIso8601String();
                    $this->writeMetaUnsafe($token, $existing);
                }

                $missing = $this->computeMissingChunks((int) ($existing['total_chunks'] ?? $totalChunks), $existing['received_chunks'] ?? $verifiedChunks);

                return [
                    'resumed' => true,
                    'upload_token' => $token,
                    'status' => $existing['status'] ?? 'UPLOADING',
                    'received_chunks' => $existing['received_chunks'] ?? $verifiedChunks,
                    'missing_chunks' => $missing,
                    'total_chunks' => (int) ($existing['total_chunks'] ?? $totalChunks),
                    'chunk_size' => (int) ($existing['chunk_size'] ?? $chunkSize),
                    'metadata' => [
                        'version' => $existing['version'] ?? $validated['version'],
                        'channel' => $existing['channel'] ?? 'stable',
                        'target_hardware' => $existing['target_hardware'] ?? 'ESP32-WROOM-CoreHub-v2',
                    ],
                    'progress' => $this->otaService->getUploadProgress($token),
                ];
            }

            $version = trim((string) $validated['version']);
            if (FirmwareRelease::where('version', $version)->exists()) {
                throw new FileValidationException(
                    'VERSION_ALREADY_EXISTS',
                    "Versi firmware '{$version}' sudah terdaftar."
                );
            }

            $meta = [
                'upload_token' => $token,
                'user_id' => (int) $admin->id,
                'actor' => $admin->name . ' (' . $admin->role . ')',
                'version' => $version,
                'channel' => strtolower((string) $validated['channel']),
                'target_hardware' => trim((string) ($validated['target_hardware'] ?? 'ESP32-WROOM-CoreHub-v2')),
                'min_previous_version' => ! empty($validated['min_previous_version']) ? trim((string) $validated['min_previous_version']) : null,
                'rollback_timeout_s' => (int) ($validated['rollback_timeout_s'] ?? 60),
                'changelog' => isset($validated['changelog']) && trim((string) $validated['changelog']) !== '' ? trim((string) $validated['changelog']) : null,
                'is_mandatory' => (bool) ($validated['is_mandatory'] ?? false),
                'allowed_device_ids' => array_values(array_unique(array_map('intval', $validated['allowed_device_ids'] ?? []))),
                'file_name' => $fileName,
                'file_extension' => $ext,
                'file_size' => $fileSize,
                'chunk_size' => $chunkSize,
                'total_chunks' => $totalChunks,
                'file_fingerprint' => (string) ($validated['file_fingerprint'] ?? ''),
                'status' => 'UPLOADING',
                'received_chunks' => [],
                'release_id' => null,
                'scan_status' => null,
                'message' => null,
                'error' => null,
                'error_code' => null,
                'http_status' => null,
                'duration_s' => null,
                'created_at' => now()->toIso8601String(),
                'updated_at' => now()->toIso8601String(),
            ];

            $this->writeMetaUnsafe($token, $meta);

            $this->otaService->publishUploadProgress($token, [
                'phase' => 'UPLOADING',
                'stage_label' => 'Sesi Unggah Resumable Siap',
                'percent' => 1,
                'detail' => "Menyiapkan unggahan {$fileName} ({$totalChunks} bagian)...",
                'chunks_completed' => 0,
                'total_chunks' => $totalChunks,
            ]);

            return [
                'resumed' => false,
                'upload_token' => $token,
                'status' => 'UPLOADING',
                'received_chunks' => [],
                'missing_chunks' => range(0, $totalChunks - 1),
                'total_chunks' => $totalChunks,
                'chunk_size' => $chunkSize,
                'metadata' => [
                    'version' => $version,
                    'channel' => $meta['channel'],
                    'target_hardware' => $meta['target_hardware'],
                ],
                'progress' => $this->otaService->getUploadProgress($token),
            ];
        });
    }

    /**
     * Simpan satu chunk biner beserta verifikasi checksum SHA-256 per-chunk secara atomik.
     *
     * @return array<string, mixed>
     */
    public function storeChunk(
        string $token,
        int $chunkIndex,
        UploadedFile $chunkFile,
        ?string $expectedSha256,
        User $admin
    ): array {
        if (! $chunkFile->isValid()) {
            throw new FileValidationException('CHUNK_TRANSFER_ERROR', 'Potongan file gagal diterima server.');
        }

        $chunkRealPath = $chunkFile->getRealPath();
        if (! is_string($chunkRealPath) || ! is_file($chunkRealPath)) {
            throw new FileValidationException('CHUNK_UNREADABLE', 'File chunk sementara tidak terbaca.');
        }

        if ($expectedSha256 !== null && trim($expectedSha256) !== '') {
            $actualSha = strtolower((string) hash_file('sha256', $chunkRealPath));
            if (! hash_equals(strtolower(trim($expectedSha256)), $actualSha)) {
                throw new FileValidationException(
                    'CHUNK_CHECKSUM_MISMATCH',
                    "Checksum SHA-256 chunk #{$chunkIndex} tidak cocok (indikasi korupsi di jaringan).",
                    422
                );
            }
        }

        $dir = $this->sessionDir($token);
        if (! is_dir($dir)) {
            throw new FileValidationException('UPLOAD_SESSION_NOT_FOUND', 'Sesi unggah tidak ditemukan atau sudah kedaluwarsa.', 404);
        }

        return $this->withSessionLock($token, function () use ($token, $chunkIndex, $chunkRealPath, $admin, $dir) {
            $meta = $this->readMetaUnsafe($token);
            if ($meta === null) {
                throw new FileValidationException('UPLOAD_SESSION_NOT_FOUND', 'Metadata sesi unggah tidak ditemukan.', 404);
            }

            if ((int) ($meta['user_id'] ?? 0) !== (int) $admin->id && ! $admin->isAdmin()) {
                abort(403, 'Sesi unggah ini milik pengguna lain.');
            }

            if (($meta['status'] ?? '') !== 'UPLOADING') {
                throw new FileValidationException(
                    'UPLOAD_SESSION_NOT_WRITABLE',
                    'Sesi unggah sudah masuk tahap pemrosesan atau selesai (' . ($meta['status'] ?? 'UNKNOWN') . ').',
                    409
                );
            }

            $totalChunks = (int) $meta['total_chunks'];
            if ($chunkIndex < 0 || $chunkIndex >= $totalChunks) {
                throw new FileValidationException('INVALID_CHUNK_INDEX', "Indeks chunk #{$chunkIndex} di luar batas (0.." . ($totalChunks - 1) . ').', 422);
            }

            $chunksDir = $dir . DIRECTORY_SEPARATOR . 'chunks';
            if (! is_dir($chunksDir)) {
                @mkdir($chunksDir, 0755, true);
            }

            $destPath = $chunksDir . DIRECTORY_SEPARATOR . $chunkIndex . '.part';
            $tmpPath = $destPath . '.tmp';

            $in = @fopen($chunkRealPath, 'rb');
            $out = @fopen($tmpPath, 'wb');
            if ($in === false || $out === false) {
                if (is_resource($in)) {
                    fclose($in);
                }
                if (is_resource($out)) {
                    fclose($out);
                }
                throw new \RuntimeException("Gagal menulis chunk #{$chunkIndex} ke karantina.");
            }

            try {
                stream_copy_to_stream($in, $out);
            } finally {
                fclose($in);
                fclose($out);
            }

            @chmod($tmpPath, 0600);
            @rename($tmpPath, $destPath);

            $received = array_values(array_unique(array_merge(
                array_map('intval', $meta['received_chunks'] ?? []),
                [$chunkIndex]
            )));
            sort($received);

            $meta['received_chunks'] = $received;
            $meta['updated_at'] = now()->toIso8601String();
            $this->writeMetaUnsafe($token, $meta);

            $missing = $this->computeMissingChunks($totalChunks, $received);
            $isIno = strtolower((string) ($meta['file_extension'] ?? '')) === 'ino';
            $uploadMaxPct = $isIno ? 15 : 60;
            $pct = max(2, min($uploadMaxPct, (int) round((count($received) / max(1, $totalChunks)) * $uploadMaxPct)));

            $this->otaService->publishUploadProgress($token, [
                'phase' => 'UPLOADING',
                'stage_label' => count($missing) === 0 ? 'Semua Bagian Diterima' : 'Mengunggah Bertahap',
                'percent' => $pct,
                'detail' => "Chunk " . count($received) . "/{$totalChunks} tersimpan aman di server.",
                'chunks_completed' => count($received),
                'total_chunks' => $totalChunks,
            ]);

            return [
                'chunk_index' => $chunkIndex,
                'received_chunks' => $received,
                'received_count' => count($received),
                'total_chunks' => $totalChunks,
                'missing_chunks' => $missing,
                'complete' => empty($missing),
            ];
        });
    }

    /**
     * Memicu perakitan file + scan keamanan + kompilasi .ino secara idempoten dan tahan putus koneksi.
     *
     * @return array<string, mixed>
     */
    public function startFinalize(string $token, User $admin): array
    {
        $dir = $this->sessionDir($token);
        if (! is_dir($dir)) {
            return [
                'http_status' => 404,
                'success' => false,
                'error' => 'UPLOAD_SESSION_NOT_FOUND',
                'message' => 'Sesi unggah tidak ditemukan atau sudah kedaluwarsa.',
            ];
        }

        $prep = $this->withSessionLock($token, function () use ($token, $admin, $dir) {
            $meta = $this->readMetaUnsafe($token);
            if ($meta === null) {
                return [
                    'action' => 'ERROR',
                    'http_status' => 404,
                    'error' => 'UPLOAD_SESSION_NOT_FOUND',
                    'message' => 'Metadata sesi unggah tidak ditemukan.',
                ];
            }

            if ((int) ($meta['user_id'] ?? 0) !== (int) $admin->id && ! $admin->isAdmin()) {
                abort(403, 'Sesi unggah ini milik pengguna lain.');
            }

            $status = (string) ($meta['status'] ?? 'UPLOADING');
            if ($status === 'COMPLETED') {
                $release = ! empty($meta['release_id']) ? FirmwareRelease::find((int) $meta['release_id']) : null;

                return [
                    'action' => 'ALREADY_COMPLETED',
                    'http_status' => 200,
                    'meta' => $meta,
                    'release' => $release,
                ];
            }

            if ($status === 'PROCESSING') {
                return [
                    'action' => 'ALREADY_PROCESSING',
                    'http_status' => 202,
                    'meta' => $meta,
                ];
            }

            $chunksDir = $dir . DIRECTORY_SEPARATOR . 'chunks';
            $totalChunks = (int) $meta['total_chunks'];
            $existingChunks = $this->scanExistingChunks($chunksDir, $totalChunks);
            $missing = $this->computeMissingChunks($totalChunks, $existingChunks);

            if (! empty($missing)) {
                return [
                    'action' => 'MISSING_CHUNKS',
                    'http_status' => 409,
                    'error' => 'MISSING_CHUNKS',
                    'missing_chunks' => $missing,
                    'received_chunks' => $existingChunks,
                    'message' => 'Masih ada bagian file yang belum terunggah: ' . implode(', ', $missing),
                ];
            }

            $meta['status'] = 'PROCESSING';
            $meta['received_chunks'] = $existingChunks;
            $meta['started_processing_at'] = now()->toIso8601String();
            $meta['updated_at'] = now()->toIso8601String();
            $this->writeMetaUnsafe($token, $meta);

            return [
                'action' => 'START_PROCESSING',
                'meta' => $meta,
            ];
        });

        if ($prep['action'] === 'ERROR') {
            return [
                'http_status' => $prep['http_status'],
                'success' => false,
                'error' => $prep['error'],
                'message' => $prep['message'],
            ];
        }

        if ($prep['action'] === 'MISSING_CHUNKS') {
            return [
                'http_status' => 409,
                'success' => false,
                'error' => 'MISSING_CHUNKS',
                'missing_chunks' => $prep['missing_chunks'],
                'received_chunks' => $prep['received_chunks'],
                'message' => $prep['message'],
            ];
        }

        if ($prep['action'] === 'ALREADY_COMPLETED') {
            $meta = $prep['meta'];

            return [
                'http_status' => 200,
                'success' => true,
                'status' => 'COMPLETED',
                'message' => $meta['message'] ?? 'Rilis firmware sudah selesai diproses.',
                'upload_token' => $token,
                'scan_status' => $meta['scan_status'] ?? 'CLEAN',
                'duration_s' => $meta['duration_s'] ?? null,
                'release' => $prep['release'],
                'overview' => $this->otaService->getOverview($admin),
            ];
        }

        if ($prep['action'] === 'ALREADY_PROCESSING') {
            return [
                'http_status' => 202,
                'success' => true,
                'processing' => true,
                'status' => 'PROCESSING',
                'upload_token' => $token,
                'message' => 'Server sedang memindai & mengompilasi firmware di latar belakang.',
                'progress' => $this->otaService->getUploadProgress($token),
            ];
        }

        $isIno = strtolower((string) ($prep['meta']['file_extension'] ?? '')) === 'ino';
        $this->otaService->publishUploadProgress($token, [
            'phase' => 'SECURITY_SCAN',
            'stage_label' => 'Merakit & Memindai File',
            'percent' => $isIno ? 18 : 62,
            'detail' => 'Merakit seluruh chunk & memindai keamanan ClamAV di server...',
        ]);

        // Dalam unit/feature test jalankan sinkron agar assertion langsung memverifikasi hasil akhir
        if (app()->runningUnitTests()) {
            $res = $this->processSession($token);
            $res['overview'] = $this->otaService->getOverview($admin);

            return $res;
        }

        if (! $this->spawnDetachedProcessor($token)) {
            ignore_user_abort(true);
            @set_time_limit(240);
            app()->terminating(function () use ($token) {
                $this->processSession($token);
            });
        }

        return [
            'http_status' => 202,
            'success' => true,
            'processing' => true,
            'status' => 'PROCESSING',
            'upload_token' => $token,
            'message' => $isIno
                ? 'Seluruh file diterima server. Auto-compile .ino berjalan aman di latar belakang (tahan putus WiFi).'
                : 'Seluruh file diterima server. Pemindaian keamanan & signing berjalan aman di latar belakang.',
            'progress' => $this->otaService->getUploadProgress($token),
        ];
    }

    /**
     * Rakit chunk, jalankan Secure Upload Pipeline, kompilasi .ino, dan buat FirmwareRelease.
     *
     * @return array<string, mixed>
     */
    public function processSession(string $token): array
    {
        ignore_user_abort(true);
        @set_time_limit(240);

        $lock = Cache::lock("ota:process_session:{$token}", 300);
        if (! $lock->get()) {
            return [
                'http_status' => 202,
                'success' => true,
                'processing' => true,
                'status' => 'PROCESSING',
                'upload_token' => $token,
                'message' => 'Pemrosesan sesi unggah sedang berjalan.',
            ];
        }

        $startTime = microtime(true);

        try {
            $meta = $this->withSessionLock($token, fn () => $this->readMetaUnsafe($token));
            if ($meta === null) {
                return [
                    'http_status' => 404,
                    'success' => false,
                    'error' => 'UPLOAD_SESSION_NOT_FOUND',
                    'message' => 'Metadata sesi unggah tidak ditemukan.',
                ];
            }

            if (($meta['status'] ?? '') === 'COMPLETED') {
                $release = ! empty($meta['release_id']) ? FirmwareRelease::find((int) $meta['release_id']) : null;

                return [
                    'http_status' => 200,
                    'success' => true,
                    'status' => 'COMPLETED',
                    'message' => $meta['message'] ?? 'Rilis firmware selesai diproses.',
                    'upload_token' => $token,
                    'scan_status' => $meta['scan_status'] ?? 'CLEAN',
                    'release' => $release,
                ];
            }

            $admin = User::find((int) ($meta['user_id'] ?? 0));
            if (! $admin) {
                return $this->markSessionFailed($token, 'USER_NOT_FOUND', 'Akun pengunggah tidak ditemukan.', 403, $startTime);
            }

            $dir = $this->sessionDir($token);
            $chunksDir = $dir . DIRECTORY_SEPARATOR . 'chunks';
            $assembledDir = $dir . DIRECTORY_SEPARATOR . 'assembled';
            if (! is_dir($assembledDir)) {
                @mkdir($assembledDir, 0755, true);
            }

            $safeFilename = basename((string) $meta['file_name']);
            $assembledPath = $assembledDir . DIRECTORY_SEPARATOR . $safeFilename;
            $out = @fopen($assembledPath, 'wb');
            if ($out === false) {
                return $this->markSessionFailed($token, 'ASSEMBLE_OPEN_FAILED', 'Gagal membuat file rakitan di server.', 500, $startTime);
            }

            $totalChunks = (int) $meta['total_chunks'];
            try {
                for ($i = 0; $i < $totalChunks; $i++) {
                    $chunkPath = $chunksDir . DIRECTORY_SEPARATOR . $i . '.part';
                    if (! is_file($chunkPath)) {
                        return $this->markSessionFailed($token, 'MISSING_CHUNKS', "Chunk #{$i} hilang sebelum perakitan.", 409, $startTime);
                    }
                    $in = @fopen($chunkPath, 'rb');
                    if ($in === false) {
                        return $this->markSessionFailed($token, 'CHUNK_UNREADABLE', "Chunk #{$i} tidak dapat dibaca.", 500, $startTime);
                    }
                    try {
                        stream_copy_to_stream($in, $out);
                    } finally {
                        fclose($in);
                    }
                }
            } finally {
                fclose($out);
            }

            clearstatcache(true, $assembledPath);
            $actualSize = (int) @filesize($assembledPath);
            $expectedSize = (int) $meta['file_size'];
            if ($actualSize !== $expectedSize) {
                return $this->markSessionFailed(
                    $token,
                    'ASSEMBLED_SIZE_MISMATCH',
                    "Ukuran file rakitan ({$actualSize} B) tidak sesuai metadata ({$expectedSize} B).",
                    422,
                    $startTime
                );
            }

            $isIno = strtolower((string) ($meta['file_extension'] ?? '')) === 'ino';
            $emitProgress = function (int $pct, string $phase, string $stageLabel, string $detail, ?string $logLine = null, array $extra = []) use ($token, $startTime) {
                $this->otaService->publishUploadProgress($token, array_merge([
                    'phase' => $phase,
                    'stage_label' => $stageLabel,
                    'percent' => $pct,
                    'detail' => $detail,
                    'log_line' => $logLine,
                    'elapsed_s' => round(microtime(true) - $startTime, 1),
                ], $extra));
            };

            $emitProgress(
                $isIno ? 20 : 65,
                'SECURITY_SCAN',
                'Validasi Keamanan & Karantina',
                'Memindai magic bytes, struktur file & malware ClamAV di karantina...'
            );

            $uploadedFile = new UploadedFile($assembledPath, (string) $meta['file_name'], null, UPLOAD_ERR_OK, true);

            try {
                $upload = $this->uploadService->ingest(
                    $uploadedFile,
                    'firmware',
                    $admin,
                    null,
                    ['version' => (string) $meta['version']]
                );
            } catch (FileValidationException $e) {
                return $this->markSessionFailed($token, $e->errorCode(), $e->getMessage(), $e->httpStatus(), $startTime);
            }

            if ($upload->status === UploadStatus::SCAN_FAILED) {
                $msg = $upload->rejection_reason ?: 'Pemindaian malware firmware gagal; rilis tidak dibuat.';

                return $this->markSessionFailed($token, 'SCAN_FAILED', $msg, 503, $startTime);
            }

            if ($upload->status === UploadStatus::QUARANTINED || $upload->status === UploadStatus::REJECTED) {
                $msg = $upload->rejection_reason ?: 'File firmware ditolak oleh pemeriksaan keamanan.';

                return $this->markSessionFailed($token, $upload->status->value, $msg, 422, $startTime);
            }

            $isAsyncPending = $upload->status === UploadStatus::PENDING_SCAN || $upload->status === UploadStatus::SCANNING;
            $isInoUpload = strtolower((string) $upload->detected_extension) === 'ino';

            $compileResult = null;
            if (! $isAsyncPending && $isInoUpload) {
                $emitProgress(28, 'COMPILING', 'Auto-Compile .ino -> .bin', 'Menyiapkan kompilasi native ESP32 dengan build cache...');
                try {
                    $compileResult = $this->compilerService->compileFromSecureUpload(
                        $upload,
                        (string) $meta['version'],
                        (string) ($meta['target_hardware'] ?? 'ESP32-WROOM-CoreHub-v2'),
                        function (int $pct, string $stage, string $detail, ?string $logLine) use ($emitProgress) {
                            $emitProgress($pct, $stage, 'Auto-Compile .ino -> .bin', $detail, $logLine);
                        }
                    );
                } catch (\Throwable $e) {
                    $errMsg = 'AI Agent gagal mengompilasi file .ino menjadi binary: ' . $e->getMessage();

                    return $this->markSessionFailed($token, 'INO_COMPILE_FAILED', $errMsg, 422, $startTime);
                }
            }

            $emitProgress(
                $isInoUpload ? 93 : 90,
                'SIGNING',
                'SHA-256 & Tanda Tangan HMAC',
                'Menghitung checksum SHA-256, MD5 & tanda tangan HMAC-SHA256 manifest OTA...'
            );

            $releaseData = [
                'version' => (string) $meta['version'],
                'channel' => (string) $meta['channel'],
                'target_hardware' => (string) $meta['target_hardware'],
                'min_previous_version' => $meta['min_previous_version'] ?? null,
                'rollback_timeout_s' => (int) ($meta['rollback_timeout_s'] ?? 60),
                'changelog' => $meta['changelog'] ?? null,
                'is_mandatory' => (bool) ($meta['is_mandatory'] ?? false),
                'allowed_device_ids' => $meta['allowed_device_ids'] ?? [],
            ];

            $release = $this->otaService->createReleaseFromSecureUpload(
                $releaseData,
                $upload,
                (string) ($meta['actor'] ?? ($admin->name . ' (' . $admin->role . ')')),
                ! $isAsyncPending,
                $isAsyncPending ? 'PENDING_SCAN' : 'CLEAN',
                $compileResult
            );

            if ($isAsyncPending) {
                $uMeta = is_array($upload->metadata) ? $upload->metadata : [];
                $uMeta['firmware_release_id'] = $release->id;
                $upload->forceFill(['metadata' => $uMeta])->save();
            }

            $durationSec = round(microtime(true) - $startTime, 1);
            $successMsg = $isAsyncPending
                ? "Firmware {$release->version} masuk karantina untuk pemindaian keamanan sebelum diaktifkan."
                : ($isInoUpload
                    ? "Sketch .ino {$release->version} berhasil diaudit & dikompilasi menjadi .bin (" . round($release->file_size_bytes / 1024, 1) . " KB) dalam {$durationSec}s."
                    : "Rilis firmware {$release->version} berhasil diunggah dengan SHA-256 & tanda tangan HMAC.");

            $scanStatus = $isAsyncPending ? 'PENDING_SCAN' : 'CLEAN';

            $this->withSessionLock($token, function () use ($token, $release, $successMsg, $scanStatus, $durationSec) {
                $cur = $this->readMetaUnsafe($token);
                if ($cur !== null) {
                    $cur['status'] = 'COMPLETED';
                    $cur['release_id'] = $release->id;
                    $cur['scan_status'] = $scanStatus;
                    $cur['message'] = $successMsg;
                    $cur['duration_s'] = $durationSec;
                    $cur['http_status'] = $scanStatus === 'PENDING_SCAN' ? 202 : 201;
                    $cur['updated_at'] = now()->toIso8601String();
                    $this->writeMetaUnsafe($token, $cur);
                }
            });

            $emitProgress(
                100,
                'COMPLETED',
                $isAsyncPending ? 'Menunggu Pemindaian Latar' : 'Rilis Siap OTA',
                $successMsg,
                null,
                [
                    'version' => $release->version,
                    'file_size_bytes' => $release->file_size_bytes,
                    'sha256' => $release->sha256_checksum,
                ]
            );

            $this->cleanupPayloadDirs($dir);

            return [
                'http_status' => $isAsyncPending ? 202 : 201,
                'success' => true,
                'status' => 'COMPLETED',
                'pending' => $isAsyncPending,
                'message' => $successMsg,
                'upload_token' => $token,
                'upload_id' => $upload->uuid,
                'scan_status' => $scanStatus,
                'duration_s' => $durationSec,
                'release' => $release,
            ];
        } catch (\Throwable $e) {
            Log::error("OTA resumable upload process failed [{$token}]: " . $e->getMessage());

            return $this->markSessionFailed($token, 'PROCESSING_ERROR', $e->getMessage(), 500, $startTime);
        } finally {
            $lock->release();
        }
    }

    /**
     * Ambil status sesi unggah/kompilasi tahan putus untuk re-attach UI setelah reload atau putus WiFi.
     *
     * @return array<string, mixed>|null
     */
    public function getSessionStatus(string $token, User $admin): ?array
    {
        $dir = $this->sessionDir($token);
        if (! is_dir($dir)) {
            return null;
        }

        return $this->withSessionLock($token, function () use ($token, $admin, $dir) {
            $meta = $this->readMetaUnsafe($token);
            if ($meta === null) {
                return null;
            }

            if ((int) ($meta['user_id'] ?? 0) !== (int) $admin->id && ! $admin->isAdmin()) {
                abort(403, 'Sesi unggah ini milik pengguna lain.');
            }

            $totalChunks = (int) ($meta['total_chunks'] ?? 1);
            $received = ($meta['status'] ?? '') === 'UPLOADING'
                ? $this->scanExistingChunks($dir . DIRECTORY_SEPARATOR . 'chunks', $totalChunks)
                : ($meta['received_chunks'] ?? range(0, $totalChunks - 1));

            $missing = ($meta['status'] ?? '') === 'UPLOADING'
                ? $this->computeMissingChunks($totalChunks, $received)
                : [];

            $payload = [
                'upload_token' => $token,
                'status' => $meta['status'] ?? 'UPLOADING',
                'file_name' => $meta['file_name'] ?? null,
                'file_size' => (int) ($meta['file_size'] ?? 0),
                'file_fingerprint' => $meta['file_fingerprint'] ?? null,
                'chunk_size' => (int) ($meta['chunk_size'] ?? 524288),
                'total_chunks' => $totalChunks,
                'received_chunks' => $received,
                'missing_chunks' => $missing,
                'version' => $meta['version'] ?? null,
                'channel' => $meta['channel'] ?? 'stable',
                'target_hardware' => $meta['target_hardware'] ?? 'ESP32-WROOM-CoreHub-v2',
                'message' => $meta['message'] ?? null,
                'error' => $meta['error'] ?? null,
                'error_code' => $meta['error_code'] ?? null,
                'scan_status' => $meta['scan_status'] ?? null,
                'duration_s' => $meta['duration_s'] ?? null,
                'progress' => $this->otaService->getUploadProgress($token),
                'updated_at' => $meta['updated_at'] ?? null,
            ];

            if (($meta['status'] ?? '') === 'COMPLETED' && ! empty($meta['release_id'])) {
                $payload['release'] = FirmwareRelease::find((int) $meta['release_id']);
                $payload['overview'] = $this->otaService->getOverview($admin);
            }

            return $payload;
        });
    }

    public function abortSession(string $token, User $admin): bool
    {
        $dir = $this->sessionDir($token);
        if (! is_dir($dir)) {
            Cache::forget("ota:upload_progress:{$token}");

            return false;
        }

        return $this->withSessionLock($token, function () use ($token, $admin, $dir) {
            $meta = $this->readMetaUnsafe($token);
            if ($meta !== null) {
                if ((int) ($meta['user_id'] ?? 0) !== (int) $admin->id && ! $admin->isAdmin()) {
                    abort(403, 'Sesi unggah ini milik pengguna lain.');
                }
                if (($meta['status'] ?? '') === 'COMPLETED') {
                    return false;
                }
            }

            Cache::forget("ota:upload_progress:{$token}");
            $this->deleteDir($dir);

            return true;
        });
    }

    public function cleanupExpiredSessions(int $hours = 24): int
    {
        $root = Storage::disk((string) config('uploads.quarantine.disk', 'quarantine'))->path('ota_sessions');
        if (! is_dir($root)) {
            return 0;
        }

        $cutoff = time() - ($hours * 3600);
        $completedCutoff = time() - 3600;
        $purged = 0;

        foreach (@scandir($root) ?: [] as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            $dir = $root . DIRECTORY_SEPARATOR . $entry;
            if (! is_dir($dir)) {
                continue;
            }

            $metaPath = $dir . DIRECTORY_SEPARATOR . 'meta.json';
            $mtime = is_file($metaPath) ? (int) @filemtime($metaPath) : (int) @filemtime($dir);
            $meta = is_file($metaPath) ? json_decode((string) @file_get_contents($metaPath), true) : null;
            $status = is_array($meta) ? ($meta['status'] ?? '') : '';

            if (
                ($status === 'COMPLETED' && $mtime < $completedCutoff)
                || ($mtime < $cutoff)
            ) {
                $this->deleteDir($dir);
                $purged++;
            }
        }

        return $purged;
    }

    /**
     * @return array<string, mixed>
     */
    private function markSessionFailed(string $token, string $code, string $message, int $httpStatus, float $startTime): array
    {
        $this->withSessionLock($token, function () use ($token, $code, $message, $httpStatus) {
            $cur = $this->readMetaUnsafe($token);
            if ($cur !== null) {
                $cur['status'] = 'FAILED';
                $cur['error_code'] = $code;
                $cur['error'] = $message;
                $cur['message'] = $message;
                $cur['http_status'] = $httpStatus;
                $cur['updated_at'] = now()->toIso8601String();
                $this->writeMetaUnsafe($token, $cur);
            }
        });

        $this->otaService->publishUploadProgress($token, [
            'phase' => 'FAILED',
            'stage_label' => 'Gagal Diproses',
            'percent' => 100,
            'detail' => $message,
            'elapsed_s' => round(microtime(true) - $startTime, 1),
        ]);

        $this->cleanupPayloadDirs($this->sessionDir($token));

        return [
            'http_status' => $httpStatus,
            'success' => false,
            'status' => 'FAILED',
            'error' => $code,
            'message' => $message,
            'upload_token' => $token,
        ];
    }

    private function spawnDetachedProcessor(string $token): bool
    {
        if (! function_exists('exec') && ! function_exists('proc_open')) {
            return false;
        }

        $phpBin = PHP_BINARY ?: 'php';
        $artisan = base_path('artisan');
        if (! is_file($artisan)) {
            return false;
        }

        $logPath = storage_path('logs/ota-compile.log');

        try {
            if (DIRECTORY_SEPARATOR === '\\') {
                $cmd = 'start "" /B ' . escapeshellarg($phpBin) . ' ' . escapeshellarg($artisan) . ' ota:process-upload ' . escapeshellarg($token);
                @pclose(@popen($cmd, 'r'));

                return true;
            }

            $cmd = 'nohup ' . escapeshellarg($phpBin) . ' ' . escapeshellarg($artisan)
                . ' ota:process-upload ' . escapeshellarg($token)
                . ' >> ' . escapeshellarg($logPath) . ' 2>&1 </dev/null &';
            @exec($cmd);

            return true;
        } catch (\Throwable $e) {
            Log::warning('Gagal spawn proses background OTA upload: ' . $e->getMessage());

            return false;
        }
    }

    private function validateFirmwareFilename(string $rawName): string
    {
        if ($rawName === '' || str_contains($rawName, "\0") || stripos($rawName, '%00') !== false) {
            throw new FileValidationException('INVALID_FILENAME', 'Nama file mengandung null byte atau kosong.');
        }

        if (str_contains($rawName, '..') || str_contains($rawName, '/') || str_contains($rawName, '\\') || str_contains($rawName, ':')) {
            throw new FileValidationException('PATH_TRAVERSAL_FILENAME', 'Nama file mengandung karakter path traversal.');
        }

        $ext = strtolower(pathinfo($rawName, PATHINFO_EXTENSION));
        if (! in_array($ext, ['bin', 'ino'], true)) {
            throw new FileValidationException('DISALLOWED_EXTENSION', "Ekstensi .{$ext} tidak diizinkan. Hanya .bin atau .ino.");
        }

        return $ext;
    }

    /**
     * @template T
     * @param  callable(): T  $callback
     * @return T
     */
    private function withSessionLock(string $token, callable $callback): mixed
    {
        $dir = $this->sessionDir($token);
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $lockPath = $dir . DIRECTORY_SEPARATOR . 'session.lock';
        $fp = @fopen($lockPath, 'c');
        if ($fp !== false) {
            @flock($fp, LOCK_EX);
        }

        try {
            return $callback();
        } finally {
            if ($fp !== false) {
                @flock($fp, LOCK_UN);
                @fclose($fp);
            }
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    private function readMetaUnsafe(string $token): ?array
    {
        $path = $this->sessionDir($token) . DIRECTORY_SEPARATOR . 'meta.json';
        if (! is_file($path)) {
            return null;
        }
        $decoded = json_decode((string) @file_get_contents($path), true);

        return is_array($decoded) ? $decoded : null;
    }

    /**
     * @param  array<string, mixed>  $meta
     */
    private function writeMetaUnsafe(string $token, array $meta): void
    {
        $path = $this->sessionDir($token) . DIRECTORY_SEPARATOR . 'meta.json';
        $tmp = $path . '.tmp';
        @file_put_contents($tmp, json_encode($meta, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        @chmod($tmp, 0600);
        @rename($tmp, $path);
    }

    /**
     * @return array<int, int>
     */
    private function scanExistingChunks(string $chunksDir, int $totalChunks): array
    {
        $found = [];
        for ($i = 0; $i < $totalChunks; $i++) {
            $p = $chunksDir . DIRECTORY_SEPARATOR . $i . '.part';
            if (is_file($p) && filesize($p) > 0) {
                $found[] = $i;
            }
        }

        return $found;
    }

    /**
     * @param  array<int, int>  $received
     * @return array<int, int>
     */
    private function computeMissingChunks(int $totalChunks, array $received): array
    {
        $set = array_flip($received);
        $missing = [];
        for ($i = 0; $i < $totalChunks; $i++) {
            if (! isset($set[$i])) {
                $missing[] = $i;
            }
        }

        return $missing;
    }

    private function opportunisticCleanup(): void
    {
        try {
            if (Cache::add('ota:sessions_cleanup_cooldown', 1, 3600)) {
                $this->cleanupExpiredSessions(24);
            }
        } catch (\Throwable) {
            // ignore
        }
    }

    private function cleanupPayloadDirs(string $dir): void
    {
        $this->deleteDir($dir . DIRECTORY_SEPARATOR . 'chunks');
        $this->deleteDir($dir . DIRECTORY_SEPARATOR . 'assembled');
    }

    private function deleteDir(string $dir): void
    {
        if (! is_dir($dir)) {
            return;
        }
        foreach (@scandir($dir) ?: [] as $item) {
            if ($item === '.' || $item === '..') {
                continue;
            }
            $path = $dir . DIRECTORY_SEPARATOR . $item;
            if (is_dir($path)) {
                $this->deleteDir($path);
            } else {
                @unlink($path);
            }
        }
        @rmdir($dir);
    }
}
