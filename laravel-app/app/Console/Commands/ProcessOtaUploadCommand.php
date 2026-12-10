<?php

namespace App\Console\Commands;

use App\Services\OtaResumableUploadService;
use Illuminate\Console\Command;

class ProcessOtaUploadCommand extends Command
{
    protected $signature = 'ota:process-upload {token : Token sesi unggah resumable OTA}';

    protected $description = 'Rakit chunk firmware OTA, pindai keamanan, kompilasi .ino, dan terbitkan rilis secara terpisah di latar belakang';

    public function handle(OtaResumableUploadService $service): int
    {
        $token = trim((string) $this->argument('token'));
        if (! OtaResumableUploadService::isValidToken($token)) {
            $this->error('Token sesi unggah tidak valid.');

            return self::FAILURE;
        }

        $result = $service->processSession($token);
        if (! empty($result['success'])) {
            $this->info('[OK] ' . ($result['message'] ?? "Sesi {$token} selesai diproses."));

            return self::SUCCESS;
        }

        $this->error('[ERR] ' . ($result['message'] ?? "Sesi {$token} gagal diproses."));

        return self::FAILURE;
    }
}
