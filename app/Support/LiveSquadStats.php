<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/**
 * Resultados por squad y día del mes en curso (capturas aún no archivadas).
 *
 * Réplica en PHP del cálculo `calc()/live()` de la consola. Existe para que un jugador pueda ver el
 * ranking de squads SIN recibir las kills de los demás jugadores: aquí solo salen totales por squad.
 */
class LiveSquadStats
{
    /** Franjas del día en el mismo orden que la consola: 7S1, 7S2, 8S1 … 10S2. */
    private const SLOTS = [
        ['k' => '7S1', 'h' => 0], ['k' => '7S2', 'h' => 0],
        ['k' => '8S1', 'h' => 1], ['k' => '8S2', 'h' => 1],
        ['k' => '9S1', 'h' => 2], ['k' => '9S2', 'h' => 2],
        ['k' => '10S1', 'h' => 3], ['k' => '10S2', 'h' => 3],
    ];

    /**
     * @param  array<string, array<string, array{a?: array<int, string>, s?: array<string, array<string, mixed>>}>>  $captures  por roster y fecha
     * @param  array<int, array{id: string, r: string, e: int|bool}>  $players
     * @param  array<int, array{id: string, n: string}>  $rosters
     * @param  array{vk?: float|int, pos?: array<int, float|int>, slotKills?: array<int, float|int>, activeHours?: array<int, bool>}  $cfg
     * @return array<int, array<string, mixed>>
     */
    public static function rows(array $captures, array $players, array $rosters, array $cfg): array
    {
        $names = [];
        foreach ($rosters as $roster) {
            $names[$roster['id']] = $roster['n'];
        }

        $rows = [];
        foreach ($captures as $rosterId => $dates) {
            if (! isset($names[$rosterId]) || ! is_array($dates)) {
                continue;
            }
            $active = [];
            foreach ($players as $player) {
                if (($player['r'] ?? '') === $rosterId && ! empty($player['e'])) {
                    $active[] = $player['id'];
                }
            }
            ksort($dates);

            foreach ($dates as $date => $day) {
                $row = self::day((string) $rosterId, $names[$rosterId], (string) $date, $day, $active, $cfg);
                if ($row !== null) {
                    $rows[] = $row;
                }
            }
        }

        return $rows;
    }

    /**
     * @param  array<string, mixed>  $day
     * @param  array<int, string>  $active
     * @param  array<string, mixed>  $cfg
     * @return array<string, mixed>|null
     */
    private static function day(string $rosterId, string $rosterName, string $date, array $day, array $active, array $cfg): ?array
    {
        $ids = array_values(array_unique(array_merge($active, $day['a'] ?? [])));
        $baseKill = is_numeric($cfg['vk'] ?? null) ? (float) $cfg['vk'] : 1.0;

        $total = ['part' => 0, 'k' => 0, 'pk' => 0.0, 'pp' => 0.0, 'pts' => 0.0, 't' => [0, 0, 0, 0]];
        $hours = [0.0, 0.0, 0.0, 0.0];
        $positions = [];

        foreach (self::SLOTS as $index => $slot) {
            if (($cfg['activeHours'][$slot['h']] ?? true) === false) {
                continue;
            }

            $capture = $day['s'][$slot['k']] ?? [];
            $kills = is_array($capture['k'] ?? null) ? $capture['k'] : [];
            $placement = is_numeric($capture['p'] ?? null) ? (int) $capture['p'] : null;
            $positions[] = $placement;
            $killValue = is_numeric($cfg['slotKills'][$index] ?? null) ? (float) $cfg['slotKills'][$index] : $baseKill;

            $squadKills = 0;
            $hasKills = false;
            foreach ($ids as $id) {
                if (isset($kills[$id]) && is_numeric($kills[$id])) {
                    $squadKills += (int) $kills[$id];
                    $hasKills = true;
                }
            }
            if ($placement === null && ! $hasKills) {
                continue;
            }

            $placementPoints = $placement !== null && $placement >= 1 ? (float) ($cfg['pos'][$placement - 1] ?? 1) : 0.0;
            $killPoints = $squadKills * $killValue;

            $total['part']++;
            $total['k'] += $squadKills;
            $total['pk'] += $killPoints;
            $total['pp'] += $placementPoints;
            $total['pts'] += $killPoints + $placementPoints;
            $hours[$slot['h']] += $killPoints + $placementPoints;
            if ($placement !== null && $placement >= 1) {
                $total['t'][$placement >= 4 ? 3 : $placement - 1]++;
            }
        }

        if ($total['part'] === 0) {
            return null;
        }

        $moment = CarbonImmutable::parse($date);

        return [
            'y' => $moment->year,
            'm' => $moment->month,
            'w' => $moment->isoWeek,
            'f' => $date,
            'r' => $rosterName,
            'ri' => $rosterId,
            'sp' => $positions,
            'part' => $total['part'],
            'k' => $total['k'],
            'pk' => $total['pk'],
            'pp' => $total['pp'],
            'pts' => $total['pts'],
            't' => $total['t'],
            'h' => $hours,
        ];
    }
}
