<?php

namespace App\Http\Controllers;

use App\Models\Player;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class MobileAuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate(['login' => ['required', 'string'], 'password' => ['required', 'string']]);
        $login = Str::lower(trim($data['login']));
        $user = User::query()->where('username', $login)->orWhere('email', $login)->first();
        if (! $user || ! $user->is_active || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Las credenciales no son válidas.'], 422);
        }
        $token = $user->createToken($request->input('device_name', 'MythicShadows Android'), ['*'], now()->addHours(12))->plainTextToken;
        return response()->json(['data' => ['token' => $token, 'usuario' => ['id' => $user->id, 'nombre' => $user->username, 'codigo' => $user->username, 'email' => $user->email, 'role' => $user->role], 'empresa' => ['id' => 1, 'codigo' => 'MYTHICSHADOWS', 'nombre' => 'Mythic Shadows']]]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();
        return response()->json(['message' => 'Sesión cerrada.']);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        return response()->json(['data' => ['usuario' => ['id' => $user->id, 'nombre' => $user->username, 'codigo' => $user->username, 'email' => $user->email, 'role' => $user->role], 'empresa' => ['id' => 1, 'codigo' => 'MYTHICSHADOWS', 'nombre' => 'Mythic Shadows']]]);
    }

    public function profile(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->profileData($request->user())]);
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $hasPlayer = $user->player !== null;
        $rules = [
            'username' => ['required', 'string', 'min:3', 'max:30', 'regex:/^[A-Za-z0-9_.-]+$/', Rule::unique('users', 'username')->ignore($user->id)],
            'email' => ['nullable', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
        ];
        if ($hasPlayer) {
            $rules += [
                'player_name' => ['required', 'string', 'max:120'],
                'uid' => ['nullable', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/', Rule::unique('game_players', 'uid')->ignore($user->player->id, 'id')],
                'game_name' => ['nullable', 'string', 'max:120'],
                'whatsapp_number' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+().\s-]*$/'],
            ];
        }
        $validated = $request->validate($rules);

        DB::transaction(function () use ($user, $validated, $hasPlayer): void {
            $user->forceFill([
                'username' => Str::lower(trim((string) $validated['username'])),
                'email' => ($validated['email'] ?? '') === '' ? null : Str::lower(trim((string) $validated['email'])),
            ])->save();

            if ($hasPlayer) {
                /** @var Player $player */
                $player = $user->player;
                $player->forceFill([
                    'name' => trim((string) $validated['player_name']),
                    'uid' => trim((string) ($validated['uid'] ?? '')) ?: null,
                    'game_name' => trim((string) ($validated['game_name'] ?? '')) ?: null,
                    'whatsapp_number' => trim((string) ($validated['whatsapp_number'] ?? '')) ?: null,
                ])->save();
            }
        });

        return response()->json(['data' => $this->profileData($user->fresh())]);
    }

    /** @return array<string, mixed> */
    private function profileData(User $user): array
    {
        $player = $user->player;

        return [
            'usuario' => ['id' => $user->id, 'nombre' => $user->username, 'codigo' => $user->username, 'email' => $user->email, 'role' => $user->role],
            'player' => $player === null ? null : [
                'player_name' => $player->name,
                'uid' => $player->uid ?? '',
                'game_name' => $player->game_name ?? '',
                'whatsapp_number' => $player->whatsapp_number ?? '',
            ],
            'empresa' => ['id' => 1, 'codigo' => 'MYTHICSHADOWS', 'nombre' => 'Mythic Shadows'],
        ];
    }
}
