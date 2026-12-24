<?php

namespace App\Http\Controllers;

use App\Models\InvitationLink;
use App\Models\Player;
use App\Models\User;
use App\Support\PlayerLinker;
use App\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class AdminUserController extends Controller
{
    public function index(Request $request)
    {
        $me = $request->user();
        $canInvite = $me->hasPermission('invitations.manage');

        return Inertia::render('admin/users', [
            'can' => [
                'manage' => $me->hasPermission('users.manage'),
                'invite' => $canInvite,
                'permissions' => $me->isAdmin(),
            ],
            'permissionCatalog' => $me->isAdmin() ? Permissions::catalog() : [],
            'managerPermissions' => $me->isAdmin() ? Permissions::forRole('manager') : (object) [],
            'playerPermissionCatalog' => $me->isAdmin() ? Permissions::catalogForRole('player') : [],
            'playerPermissions' => $me->isAdmin() ? Permissions::forRole('player') : (object) [],
            'users' => User::query()->with('player:id,user_id')->orderBy('username')->get()->map(fn (User $u): array => [
                'id' => $u->id,
                'username' => $u->username,
                'email' => $u->email,
                'role' => $u->role,
                'is_active' => $u->is_active,
                'player_id' => $u->player?->id,
            ]),
            'players' => Player::query()->orderBy('name')->get(['id', 'name', 'game_name', 'uid', 'user_id']),
            'rosters' => $canInvite ? DB::table('rosters')->orderBy('sort_order')->get(['id', 'name']) : [],
            'invitations' => ! $canInvite ? [] : InvitationLink::with('roster')->latest()->get()->map(fn (InvitationLink $i): array => [
                'id' => $i->id,
                'role' => $i->role,
                'roster' => $i->roster?->name,
                'max_uses' => $i->max_uses,
                'used_count' => $i->used_count,
                'expires_at' => $i->expires_at?->toDateTimeString(),
                'revoked' => (bool) $i->revoked_at,
            ]),
        ]);
    }

    public function store(Request $request)
    {
        $request->merge(['username' => Str::lower(trim((string) $request->input('username')))]);

        $data = $request->validate([
            'username' => ['required', 'string', 'regex:/^[a-z0-9_.-]{3,30}$/', 'unique:users,username'],
            'email' => ['nullable', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:10'],
            'role' => ['required', Rule::in(['admin', 'manager', 'player'])],
            'player_id' => ['nullable', 'exists:game_players,id'],
        ]);

        if ($data['role'] === 'player' && empty($data['player_id'])) {
            throw ValidationException::withMessages(['player_id' => 'Para una cuenta de jugador, vincula un jugador existente.']);
        }

        DB::transaction(function () use ($data): void {
            $user = new User(collect($data)->only(['username', 'email', 'password', 'role'])->all() + ['is_active' => true]);
            $user->email_verified_at = now();
            $user->save();

            if ($data['role'] === 'player') {
                PlayerLinker::link($user, $data['player_id'], null, null);
            }
        });

        return back()->with('success', 'Usuario creado.');
    }

    public function update(Request $request, User $user)
    {
        $data = $request->validate([
            'role' => ['sometimes', 'required', Rule::in(['admin', 'manager', 'player'])],
            'is_active' => ['sometimes', 'boolean'],
            'player_id' => ['nullable', 'exists:game_players,id'],
        ]);

        $effectiveRole = $data['role'] ?? $user->role;
        $effectivePlayer = array_key_exists('player_id', $data) ? $data['player_id'] : $user->player?->id;
        abort_if($effectiveRole === 'player' && ! $effectivePlayer, 422, 'Asigna un jugador a toda cuenta con rol jugador.');
        abort_if($user->is($request->user()) && (($data['role'] ?? $user->role) !== 'admin' || ($data['is_active'] ?? true) === false), 422, 'No puedes quitarte tu propio acceso de administrador.');

        DB::transaction(function () use ($data, $user): void {
            $user->update(collect($data)->only(['role', 'is_active'])->all());

            if (array_key_exists('player_id', $data)) {
                PlayerLinker::unlink($user);
                if ($data['player_id']) {
                    PlayerLinker::link($user, $data['player_id'], null, null);
                }
            }

            $user->unsetRelation('player');
        });

        return back()->with('success', 'Usuario actualizado.');
    }

    public function updatePermissions(Request $request)
    {
        $data = $request->validate([
            'role' => ['required', 'in:manager,player'],
            'permissions' => ['required', 'array'],
            'permissions.*' => ['boolean'],
        ]);

        $role = $data['role'];
        Permissions::save($role, array_intersect_key($data['permissions'], array_flip(Permissions::keysForRole($role))));

        return back()->with('success', 'Permisos del rol actualizados.');
    }

    public function invite(Request $request)
    {
        $data = $request->validate([
            'role' => ['required', Rule::in(['player'])],
            'roster_id' => ['nullable', 'exists:rosters,id'],
            'max_uses' => ['required', 'integer', 'min:1', 'max:500'],
            'expires_days' => ['required', 'integer', 'min:1', 'max:90'],
        ]);

        $token = Str::random(64);
        InvitationLink::create([
            'token_hash' => hash('sha256', $token),
            'role' => $data['role'],
            'roster_id' => $data['role'] === 'player' ? ($data['roster_id'] ?? null) : null,
            'max_uses' => $data['max_uses'],
            'expires_at' => now()->addDays($data['expires_days']),
            'created_by' => $request->user()->id,
        ]);

        return back()->with('invite_url', route('invitation.show', ['token' => $token]))
            ->with('success', 'Enlace de invitación generado.');
    }

    public function revoke(InvitationLink $invitation)
    {
        $invitation->update(['revoked_at' => now()]);

        return back()->with('success', 'Invitación revocada.');
    }
}
