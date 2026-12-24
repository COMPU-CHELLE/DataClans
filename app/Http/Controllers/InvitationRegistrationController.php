<?php

namespace App\Http\Controllers;

use App\Models\InvitationLink;
use App\Models\Player;
use App\Models\User;
use App\Support\PlayerLinker;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class InvitationRegistrationController extends Controller
{
    public function show(string $token)
    {
        $invite = $this->usableInvite($token);

        return Inertia::render('auth/invitation-register', [
            'token' => $token,
            'roster' => $invite->roster?->name,
            'clanTag' => $this->currentClanTag(),
        ]);
    }

    public function store(Request $request, string $token)
    {
        $invite = $this->usableInvite($token);

        $gameName = trim((string) preg_replace('/\s+/u', ' ', (string) $request->input('game_name')));
        $request->merge([
            'username' => Str::lower(trim((string) $request->input('username'))),
            'player_name' => trim((string) preg_replace('/\s+/u', ' ', (string) $request->input('player_name'))),
            'game_name' => $gameName,
            'uid' => trim((string) $request->input('uid')),
            'whatsapp_number' => trim((string) $request->input('whatsapp_number')),
        ]);

        $data = $request->validate([
            'player_name' => ['required', 'string', 'max:120'],
            'username' => [
                'required', 'string', 'min:3', 'max:30',
                'regex:/^[a-z0-9_.-]+$/',
                'unique:users,username',
            ],
            'game_name' => ['required', 'string', 'min:1', 'max:120'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'uid' => ['required', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]+$/'],
            'whatsapp_number' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+().\s-]*$/'],
            'password' => ['required', 'confirmed', Password::min(10)],
        ], [
            'username.regex' => 'El usuario de acceso solo admite letras sin acentos, números, punto, guion y guion bajo.',
            'username.min' => 'El usuario de acceso debe tener al menos 3 caracteres.',
            'game_name.min' => 'Escribe el nick que usas dentro del juego.',
            'uid.regex' => 'El UID solo puede tener letras, números, guion y guion bajo.',
        ]);

        DB::transaction(function () use ($data, $token): void {
            $invite = InvitationLink::where('token_hash', hash('sha256', $token))->lockForUpdate()->first();
            abort_unless($invite && $invite->isUsable(), 404, 'La invitación ya no está disponible.');

            // Si el UID ya está en el roster sin cuenta, se vincula; si ya tiene cuenta, se rechaza.
            $tag = $this->currentClanTag();
            $storedGameName = $this->withClanTag($data['game_name'], $tag);
            if (mb_strlen($storedGameName) > 120) {
                throw ValidationException::withMessages(['game_name' => 'El nick más el tag del clan supera los 120 caracteres.']);
            }

            $player = Player::query()->where('uid', $data['uid'])->lockForUpdate()->first();
            if ($player === null) {
                $normalize = static fn (string $value): string => mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', $value)));
                $normalizedGameName = $normalize($data['game_name']);
                $normalizedTaggedName = $normalize($storedGameName);
                $matches = Player::query()
                    ->lockForUpdate()
                    ->get()
                    ->filter(function (Player $candidate) use ($normalize, $normalizedGameName, $normalizedTaggedName, $tag): bool {
                        $candidateName = trim((string) $candidate->game_name);
                        $withoutTag = $tag !== '' && str_starts_with(mb_strtolower($candidateName), mb_strtolower($tag))
                            ? mb_substr($candidateName, mb_strlen($tag))
                            : $candidateName;
                        $nameMatches = in_array($normalize($candidateName), [$normalizedGameName, $normalizedTaggedName], true)
                            || $normalize($withoutTag) === $normalizedGameName;
                        $aliases = is_array($candidate->aliases) ? $candidate->aliases : [];
                        $aliasMatches = collect($aliases)->contains(fn (mixed $alias): bool => $normalize((string) $alias) === $normalizedGameName);

                        return $nameMatches || $aliasMatches;
                    })
                    ->values();

                if ($matches->count() > 1) {
                    throw ValidationException::withMessages(['game_name' => 'Ese nick coincide con varias fichas. Contacta al administrador para elegir la correcta.']);
                }

                if ($matches->count() === 1) {
                    $player = $matches->first();
                    if ($player->user_id !== null) {
                        throw ValidationException::withMessages(['game_name' => 'Ese nick ya tiene una cuenta vinculada. Verifica tu UID con el administrador.']);
                    }
                    if ($player->uid !== null && strcasecmp((string) $player->uid, $data['uid']) !== 0) {
                        throw ValidationException::withMessages(['uid' => 'Ese nick ya está asociado a otro UID. Contacta al administrador para verificar la ficha.']);
                    }
                }
            }
            if ($player && $player->user_id !== null) {
                throw ValidationException::withMessages(['uid' => 'Ese UID ya está registrado en otra cuenta.']);
            }

            // El rol siempre es jugador: los manager los agrega el administrador.
            $user = new User([
                'username' => $data['username'],
                'email' => Str::lower($data['email']),
                'password' => $data['password'],
                'role' => 'player',
                'is_active' => true,
            ]);
            $user->email_verified_at = now();
            $user->save();

            PlayerLinker::link($user, $player?->id, $data['uid'], $storedGameName, $invite->roster_id, $data['whatsapp_number'] ?: null, $data['player_name']);

            $invite->increment('used_count');
        });

        return redirect()->route('login')->with('status', 'Cuenta creada. Ya puedes iniciar sesión con tu usuario de acceso.');
    }

    private function usableInvite(string $token): InvitationLink
    {
        $invite = InvitationLink::with('roster')->where('token_hash', hash('sha256', $token))->first();
        abort_unless($invite && $invite->isUsable(), 404, 'La invitación no existe, venció o ya fue utilizada.');

        return $invite;
    }

    private function withClanTag(string $gameName, string $tag): string
    {
        if ($tag === '' || str_starts_with(mb_strtolower($gameName), mb_strtolower($tag))) {
            return $gameName;
        }

        return $tag.$gameName;
    }

    private function currentClanTag(): string
    {
        $settings = DB::table('clan_settings')->where('id', 1)->first(['tag']);

        return $settings ? trim((string) ($settings->tag ?? '')) : 'мѕ・';
    }
}
