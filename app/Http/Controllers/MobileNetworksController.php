<?php

namespace App\Http\Controllers;

use App\Models\Player;
use App\Models\Roster;
use Illuminate\Http\JsonResponse;

class MobileNetworksController extends Controller
{
    public function index(): JsonResponse
    {
        $players = Player::query()->with('roster:id,name')->where('share_socials', true)->where('active', true)->orderBy('name')->get()
            ->map(static fn (Player $player): array => [
                'id' => $player->id, 'name' => $player->name, 'game_name' => $player->game_name,
                'roster_id' => $player->roster_id, 'roster_name' => $player->roster?->name,
                'networks' => collect(Player::SOCIAL_NETWORKS)->mapWithKeys(function (string $network) use ($player): array {
                    $value = $player->socials[$network] ?? null;
                    return [$network => is_string($value) && trim($value) !== ''
                        ? (str_starts_with($value, 'http') ? $value : '@'.ltrim($value, '@'))
                        : null];
                })->all(),
            ])->filter(fn (array $player) => collect($player['networks'])->filter()->isNotEmpty())->values();
        return response()->json(['players' => $players, 'rosters' => Roster::query()->orderBy('sort_order')->orderBy('name')->get(['id', 'name'])]);
    }
}
