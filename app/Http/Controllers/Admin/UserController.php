<?php

namespace App\Http\Controllers\Admin;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreUserRequest;
use App\Http\Requests\Admin\UpdateUserRequest;
use App\Models\MythicInvitation;
use App\Models\MythicPlayer;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    /**
     * Usuarios, invitaciones y jugadores disponibles para vincular.
     */
    public function index(Request $request): Response
    {
        $linkedPlayers = User::query()->whereNotNull('player_id')->pluck('player_id')->all();

        return Inertia::render('admin/users', [
            'users' => User::query()->with('player')->orderBy('username')->get()
                ->map(fn (User $user): array => [
                    'id' => $user->id,
                    'username' => $user->username,
                    'email' => $user->email,
                    'role' => $user->role,
                    'playerId' => $user->player_id,
                    'playerName' => $user->player?->name,
                    'isSelf' => $user->is($request->user()),
                ])
                ->all(),
            'invitations' => MythicInvitation::query()->with(['player', 'creator'])->latest('id')->limit(50)->get()
                ->map(fn (MythicInvitation $invitation): array => [
                    'id' => $invitation->id,
                    'role' => $invitation->role->value,
                    'roleLabel' => $invitation->role->label(),
                    'playerName' => $invitation->player?->name,
                    'createdBy' => $invitation->creator?->username,
                    'expiresAt' => $invitation->expires_at->toIso8601String(),
                    'status' => $invitation->status(),
                ])
                ->all(),
            'players' => MythicPlayer::query()->with('roster')->orderBy('name')->get()
                ->map(fn (MythicPlayer $player): array => [
                    'id' => $player->id,
                    'name' => $player->name,
                    'roster' => $player->roster?->name,
                    'linked' => in_array($player->id, $linkedPlayers, true),
                ])
                ->all(),
            'roles' => array_map(
                fn (Role $role): array => ['value' => $role->value, 'label' => $role->label()],
                Role::cases(),
            ),
            'newInvitationUrl' => $request->session()->get('invitation_url'),
            'status' => $request->session()->get('status'),
        ]);
    }

    /**
     * Crea un usuario directamente, sin invitación.
     */
    public function store(StoreUserRequest $request): RedirectResponse
    {
        $data = $request->validated();

        $user = User::query()->create([
            'username' => $data['username'],
            'email' => $data['email'],
            'password' => $data['password'],
        ]);

        $user->forceFill([
            'role' => $data['role'],
            'player_id' => $data['player_id'] ?? null,
            'email_verified_at' => now(),
        ])->save();

        return back()->with('status', "Usuario {$user->username} creado.");
    }

    /**
     * Cambia el rol y el jugador vinculado.
     */
    public function update(UpdateUserRequest $request, User $user): RedirectResponse
    {
        $data = $request->validated();
        $role = Role::from($data['role']);

        if ($user->role === Role::Admin->value && $role !== Role::Admin && $this->isLastAdmin($user)) {
            throw ValidationException::withMessages(['role' => 'Debe quedar al menos un administrador.']);
        }

        $user->forceFill(['role' => $role->value, 'player_id' => $data['player_id'] ?? null])->save();

        return back()->with('status', "Se actualizó a {$user->username}.");
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($user->is($request->user())) {
            throw ValidationException::withMessages(['user' => 'No puedes eliminar tu propio usuario.']);
        }

        if ($user->role === Role::Admin->value && $this->isLastAdmin($user)) {
            throw ValidationException::withMessages(['user' => 'Debe quedar al menos un administrador.']);
        }

        $user->delete();

        return back()->with('status', "Se eliminó a {$user->username}.");
    }

    private function isLastAdmin(User $user): bool
    {
        return User::query()
            ->where('role', Role::Admin->value)
            ->whereKeyNot($user->getKey())
            ->doesntExist();
    }
}
