<?php

namespace App\Http\Controllers;

use App\Models\Player;
use App\Models\Roster;
use Inertia\Inertia;
use Inertia\Response;

class PlayerNetworksController extends Controller
{
    public function index(): Response
    {
        $rosters = Roster::query()->orderBy('sort_order')->orderBy('name')->get(['id', 'name']);

        $players = Player::query()
            ->with('roster:id,name')
            ->where('share_socials', true)
            ->where('active', true)
            ->orderBy('name')
            ->get()
            ->map(static function (Player $player): array {
                $networks = collect($player->socials ?? [])
                    ->filter(static fn (mixed $value): bool => is_string($value) && trim($value) !== '')
                    ->map(static fn (string $value): string => str_starts_with($value, 'http') ? $value : '@'.ltrim($value, '@'));

                return [
                    'id' => $player->id,
                    'name' => $player->name,
                    'game_name' => $player->game_name,
                    'roster_id' => $player->roster_id,
                    'roster_name' => $player->roster?->name,
                    'networks' => $networks,
                ];
            })
            ->filter(static fn (array $player): bool => $player['networks']->isNotEmpty())
            ->values();

        return Inertia::render('player-networks', [
            'players' => $players,
            'rosters' => $rosters,
        ]);
    }
}
