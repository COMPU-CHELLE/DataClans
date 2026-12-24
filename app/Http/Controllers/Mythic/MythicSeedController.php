<?php

namespace App\Http\Controllers\Mythic;

use App\Http\Controllers\Controller;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class MythicSeedController extends Controller
{
    /**
     * Datos iniciales (rosters, jugadores y capturas de noviembre). Solo para administradores.
     */
    public function __invoke(): BinaryFileResponse
    {
        return response()->file(resource_path('mythic/seed.json'), [
            'Content-Type' => 'application/json',
            'Cache-Control' => 'no-store',
        ]);
    }
}
