<?php

namespace App\Http\Controllers;

use App\Models\Player;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\JsonResponse;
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

    /**
     * Mobile equivalent of the Inertia edit page.
     */
    public function mobileEdit(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->mobileData($this->linkedPlayer($request))]);
    }

    /**
     * Mobile equivalent of the web update action.
     */
    public function mobileUpdate(Request $request): JsonResponse
    {
        $player = $this->linkedPlayer($request);
        $data = $request->validate([
            'socials' => ['nullable', 'array'],
            'socials.*' => ['nullable', 'string', 'max:160'],
            'share_socials' => ['sometimes', 'boolean'],
        ]);

        $socials = $this->cleanSocials($data['socials'] ?? []);
        $player->forceFill([
            'socials' => $socials,
            'share_socials' => array_key_exists('share_socials', $data)
                ? (bool) $data['share_socials']
                : (bool) $player->share_socials,
        ])->save();

        return response()->json([
            'data' => $this->mobileData($player->fresh()),
            'message' => 'Tus redes se actualizaron.',
        ]);
    }

    private function linkedPlayer(Request $request): Player
    {
        $player = $request->user()?->player;
        abort_unless($player instanceof Player && trim($player->name) !== '', 403, 'Vincula primero tu cuenta a un jugador.');

        return $player;
    }

    /** @return array<string, mixed> */
    private function mobileData(Player $player): array
    {
        return [
            'playerName' => $player->name,
            'gameName' => $player->game_name,
            'socials' => $player->socials ?? [],
            'shareSocials' => (bool) $player->share_socials,
            'networks' => Player::SOCIAL_NETWORKS,
        ];
    }

    /** @param array<string, mixed> $values */
    private function cleanSocials(array $values): array
    {
        $socials = [];
        foreach (Player::SOCIAL_NETWORKS as $network) {
            $value = trim((string) ($values[$network] ?? ''));
            if ($value !== '') {
                $socials[$network] = ltrim($value, '@');
            }
        }

        return $socials;
    }
}
