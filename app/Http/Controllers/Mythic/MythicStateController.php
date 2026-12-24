<?php

namespace App\Http\Controllers\Mythic;

use App\Enums\Role;
use App\Exceptions\Mythic\StateConflictException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Mythic\UpdateMythicHistoryRequest;
use App\Http\Requests\Mythic\UpdateMythicStateRequest;
use App\Models\MythicSetting;
use App\Models\User;
use App\Support\Mythic\StateRepository;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MythicStateController extends Controller
{
    public function __construct(private readonly StateRepository $repository) {}

    /**
     * Estado de Mythic Shadows. Un jugador recibe solo sus propios datos.
     */
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        assert($user instanceof User);

        $data = $user->role === Role::Player->value
            ? $this->repository->loadForPlayer($user->player)
            : $this->repository->load();

        return response()->json($data + ['me' => [
            'id' => $user->id,
            'name' => $user->username,
            'role' => $user->role,
            'playerId' => $user->player_id,
            'playerName' => $user->player?->name,
        ]]);
    }

    /**
     * Guarda configuración, rosters, jugadores y captura del mes.
     * Solo un administrador puede cambiar los puntos por posición y el valor por kill.
     */
    public function update(UpdateMythicStateRequest $request): JsonResponse
    {
        $user = $request->user();
        assert($user instanceof User);

        $state = $request->validated('state');

        if ($user->role !== Role::Admin->value) {
            $setting = MythicSetting::query()->first();

            if ($setting === null) {
                return response()->json(['message' => 'Un administrador debe iniciar la base de datos.'], 403);
            }

            if (! $this->sameScoring($setting, $state['cfg'])) {
                return response()->json(['message' => 'Solo un administrador puede cambiar la configuración de puntos.'], 403);
            }
        }

        try {
            $version = $this->repository->save($state, $request->validated('version'));
        } catch (StateConflictException $exception) {
            return response()->json(['message' => $exception->getMessage()], 409);
        }

        return response()->json(['version' => $version]);
    }

    /**
     * Guarda el histórico de meses cerrados.
     */
    public function updateHistory(UpdateMythicHistoryRequest $request): JsonResponse
    {
        try {
            $version = $this->repository->saveHistory(
                $request->validated('history'),
                $request->validated('version'),
            );
        } catch (StateConflictException $exception) {
            return response()->json(['message' => $exception->getMessage()], 409);
        }

        return response()->json(['version' => $version]);
    }

    /**
     * @param  array<string, mixed>  $cfg
     */
    private function sameScoring(MythicSetting $setting, array $cfg): bool
    {
        if (abs((float) ($cfg['vk'] ?? 1) - $setting->kill_value) > 0.0001) {
            return false;
        }

        $stored = array_values($setting->positions);
        $incoming = array_values($cfg['pos']);

        foreach ($stored as $i => $points) {
            if (abs((float) ($incoming[$i] ?? -1) - (float) $points) > 0.0001) {
                return false;
            }
        }

        return count($stored) === count($incoming);
    }
}
