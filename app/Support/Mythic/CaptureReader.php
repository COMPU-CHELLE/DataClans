<?php

namespace App\Support\Mythic;

use App\Exceptions\Mythic\CaptureReaderException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Lee la captura de resultados de una partida con la API de Anthropic.
 */
class CaptureReader
{
    private const PROMPT = 'Es una captura de resultados de una partida de Call of Duty Mobile. '
        .'Devuelve SOLO JSON: {"puesto":numero|null,"fecha":"YYYY-MM-DD HH:MM:SS"|null,'
        .'"jugadores":[{"juego":"nombre sin el prefijo de clan (ej. MS •)","kills":numero}]}. '
        .'Las "bajas" son las kills; el puesto es el número de "#N/total" junto a Victoria/Derrota; '
        .'la fecha y hora aparecen abajo a la izquierda. '
        .'Incluye a todos los jugadores del equipo en el orden en que aparecen. '
        .'Transcribe cada nombre exactamente como se ve, cuidando letras parecidas (O, 0, D, I, l, 1).';

    /**
     * @return array{puesto: int|null, fecha: string|null, jugadores: array<int, array{juego: string, kills: int|null}>}
     *
     * @throws CaptureReaderException
     */
    public function read(UploadedFile $image): array
    {
        $key = config('services.anthropic.key');

        if (! is_string($key) || $key === '') {
            throw new CaptureReaderException('La lectura de capturas no está configurada: falta ANTHROPIC_API_KEY en el servidor.', 503);
        }

        $response = Http::withHeaders([
            'x-api-key' => $key,
            'anthropic-version' => (string) config('services.anthropic.version'),
        ])
            ->acceptJson()
            ->timeout(90)
            ->post((string) config('services.anthropic.url'), [
                'model' => config('services.anthropic.model'),
                'max_tokens' => 1000,
                'messages' => [[
                    'role' => 'user',
                    'content' => [
                        [
                            'type' => 'image',
                            'source' => [
                                'type' => 'base64',
                                'media_type' => $image->getMimeType(),
                                'data' => base64_encode((string) $image->get()),
                            ],
                        ],
                        ['type' => 'text', 'text' => self::PROMPT],
                    ],
                ]],
            ]);

        if ($response->failed()) {
            Log::warning('Falló la lectura de una captura con Anthropic.', [
                'status' => $response->status(),
                'body' => Str::limit($response->body(), 500),
            ]);

            throw new CaptureReaderException('No se pudo leer la captura: el servicio de lectura respondió con un error.', 502);
        }

        /** @var list<array<string, mixed>> $blocks */
        $blocks = $response->json('content', []);
        $text = collect($blocks)
            ->where('type', 'text')
            ->pluck('text')
            ->implode("\n");

        return $this->parse($text);
    }

    /**
     * @return array{puesto: int|null, fecha: string|null, jugadores: array<int, array{juego: string, kills: int|null}>}
     *
     * @throws CaptureReaderException
     */
    private function parse(string $text): array
    {
        if (preg_match('/\{.*\}/s', $text, $match) !== 1) {
            throw new CaptureReaderException('No pude interpretar la captura. Intenta con otra imagen.', 422);
        }

        $data = json_decode($match[0], true);

        if (! is_array($data)) {
            throw new CaptureReaderException('No pude interpretar la captura. Intenta con otra imagen.', 422);
        }

        $puesto = is_numeric($data['puesto'] ?? null) ? (int) $data['puesto'] : null;

        if ($puesto !== null && ($puesto < 1 || $puesto > 50)) {
            $puesto = null;
        }

        $fecha = $data['fecha'] ?? null;

        if (! is_string($fecha) || preg_match('/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/', $fecha) !== 1) {
            $fecha = null;
        }

        $jugadores = collect(is_array($data['jugadores'] ?? null) ? $data['jugadores'] : [])
            ->filter(fn (mixed $player): bool => is_array($player))
            ->map(fn (array $player): array => [
                'juego' => Str::limit(trim((string) ($player['juego'] ?? '')), 60, ''),
                'kills' => is_numeric($player['kills'] ?? null) ? max(0, min(200, (int) $player['kills'])) : null,
            ])
            ->filter(fn (array $player): bool => $player['juego'] !== '')
            ->take(12)
            ->values()
            ->all();

        return ['puesto' => $puesto, 'fecha' => $fecha, 'jugadores' => $jugadores];
    }
}
