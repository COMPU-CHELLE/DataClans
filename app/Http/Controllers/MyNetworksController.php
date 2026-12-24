<?php

namespace App\Http\Controllers;

use App\Models\Player;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class MyNetworksController extends Controller
{
    public function edit(Request $request): Response
    {
        $player = $this->linkedPlayer($request);

        return Inertia::render('my-networks', [
            'playerName' => $player->name,
            'gameName' => $player->game_name,
            'socials' => $player->socials ?? [],
            'shareSocials' => $player->share_socials,
            'networks' => Player::SOCIAL_NETWORKS,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $player = $this->linkedPlayer($request);
        $data = $request->validate([
            'socials' => ['nullable', 'array'],
            'socials.*' => ['nullable', 'string', 'max:160'],
            'share_socials' => ['sometimes', 'boolean'],
        ]);

        $socials = [];
        foreach (Player::SOCIAL_NETWORKS as $network) {
            $value = trim((string) ($data['socials'][$network] ?? ''));
            if ($value !== '') {
                $socials[$network] = ltrim($value, '@');
            }
        }

        $player->forceFill([
            'socials' => $socials,
            'share_socials' => (bool) ($data['share_socials'] ?? false),
        ])->save();

        return back()->with('success', 'Tus redes se actualizaron.');
    }

    private function linkedPlayer(Request $request): Player
    {
        $player = $request->user()?->player;
        abort_unless($player instanceof Player && trim($player->name) !== '', 403, 'Vincula primero tu cuenta a un jugador.');

        return $player;
    }
}
