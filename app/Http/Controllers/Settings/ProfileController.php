<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileDeleteRequest;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use App\Models\Player;
use Illuminate\Support\Facades\DB;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Show the user's profile settings page.
     */
    public function edit(Request $request): Response
    {
        $player = $request->user()->player;

        return Inertia::render('settings/profile', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
            // null = la cuenta no es de un jugador y no muestra la sección "Datos de jugador".
            'player' => $player !== null ? [
                'player_name' => $player->name,
                'uid' => $player?->uid ?? '',
                'game_name' => $player?->game_name ?? '',
                'whatsapp_number' => $player?->whatsapp_number ?? '',
            ] : null,
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $user = $request->user();
        $validated = $request->validated();

        DB::transaction(function () use ($user, $validated, $request): void {
            $user->fill(collect($validated)->only(['username', 'email'])->all());
            $user->save();

            if ($request->hasPlayerProfile()) {
                $this->savePlayerProfile($user, $validated);
            }
        });

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Profile updated.')]);

        return to_route('profile.edit');
    }

    /**
     * Guarda UID, nombre en el juego y redes en el jugador enlazado (lo crea si una cuenta de jugador aún no lo tiene).
     *
     * @param  array<string, mixed>  $validated
     */
    private function savePlayerProfile(\App\Models\User $user, array $validated): void
    {
        $player = $user->player;
        abort_unless($player instanceof Player, 403, 'Vincula primero tu cuenta a un jugador.');

        $uid = trim((string) ($validated['uid'] ?? ''));
        $playerName = trim((string) ($validated['player_name'] ?? ''));
        $gameName = trim((string) ($validated['game_name'] ?? ''));
        $whatsappNumber = trim((string) ($validated['whatsapp_number'] ?? ''));
        // Los alias (que usa el lector de capturas) no repiten el nombre de juego.
        $aliases = array_values(array_filter(
            $player->aliases ?? [],
            static fn (mixed $alias): bool => trim((string) $alias) !== '' && strcasecmp(trim((string) $alias), $gameName) !== 0,
        ));

        $player->forceFill([
            'name' => $playerName,
            'uid' => $uid === '' ? null : $uid,
            'game_name' => $gameName === '' ? null : $gameName,
            'whatsapp_number' => $whatsappNumber === '' ? null : $whatsappNumber,
            'aliases' => $aliases,
        ])->save();
    }

    /**
     * Delete the user's profile.
     */
    public function destroy(ProfileDeleteRequest $request): RedirectResponse
    {
        $user = $request->user();

        Auth::logout();

        $user->delete();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
