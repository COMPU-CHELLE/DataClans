<?php

namespace App\Support\Mythic;

use App\Exceptions\Mythic\StateConflictException;
use App\Models\MythicCapture;
use App\Models\MythicCaptureKill;
use App\Models\MythicCaptureSupport;
use App\Models\MythicHistoryPlayerDay;
use App\Models\MythicHistoryRosterDay;
use App\Models\MythicPlayer;
use App\Models\MythicRoster;
use App\Models\MythicSetting;
use Illuminate\Support\Facades\DB;
use stdClass;

/**
 * Lee y guarda el estado de Mythic Shadows en las tablas relacionales.
 *
 * El cliente trabaja con un único documento (cfg, R, J, C) y un histórico (P, R).
 * Este repositorio lo reparte en tablas y lo vuelve a armar con la misma forma.
 */
class StateRepository
{
    /** Salas válidas: horario de 7 a 10 p. m. más sala 1 o 2. */
    public const SALAS = ['7S1', '7S2', '8S1', '8S2', '9S1', '9S2', '10S1', '10S2'];

    /**
     * @return array{version: int, empty: bool, state: array<string, mixed>|null, history: array{P: array<int, array<string, mixed>>, R: array<int, array<string, mixed>>}}
     */
    public function load(): array
    {
        $setting = MythicSetting::query()->first();

        return [
            'version' => $setting === null ? 0 : $setting->version,
            'empty' => $setting === null,
            'state' => $setting === null ? null : $this->loadState($setting),
            'history' => $this->loadHistory(),
        ];
    }

    /**
     * Estado reducido a lo que un jugador puede ver: solo sus propios datos.
     *
     * Se quitan las kills de los demás, los demás jugadores y el histórico por squad.
     * El cliente calcula sus puntos con las kills, el puesto de cada sala y la configuración.
     *
     * @return array{version: int, empty: bool, state: array<string, mixed>|null, history: array{P: array<int, array<string, mixed>>, R: array<int, array<string, mixed>>}}
     */
    public function loadForPlayer(?MythicPlayer $player): array
    {
        $setting = MythicSetting::query()->first();

        if ($setting === null) {
            return ['version' => 0, 'empty' => true, 'state' => null, 'history' => ['P' => [], 'R' => []]];
        }

        $state = $this->loadState($setting);
        $playerId = $player?->id;

        $state['J'] = array_values(array_filter(
            $state['J'],
            fn (array $row): bool => $playerId !== null && $row['id'] === $playerId,
        ));
        $state['C'] = $playerId === null ? new stdClass : $this->onlyPlayerCaptures($state['C'], $playerId);

        $history = $this->loadHistory();
        $name = $player?->name;

        return [
            'version' => $setting->version,
            'empty' => false,
            'state' => $state,
            'history' => [
                'P' => array_values(array_filter(
                    $history['P'],
                    fn (array $row): bool => $name !== null && $row['j'] === $name,
                )),
                'R' => [],
            ],
        ];
    }

    /**
     * Guarda el estado completo. Devuelve la nueva versión.
     *
     * @param  array<string, mixed>  $state
     *
     * @throws StateConflictException
     */
    public function save(array $state, ?int $baseVersion): int
    {
        return DB::transaction(function () use ($state, $baseVersion): int {
            $setting = MythicSetting::query()->lockForUpdate()->first();
            $this->assertVersion($setting, $baseVersion);

            $attributes = [
                'year' => $state['cfg']['y'],
                'month' => $state['cfg']['m'],
                'kill_value' => $state['cfg']['vk'] ?? 1,
                'positions' => array_values($state['cfg']['pos']),
                'imported' => (bool) ($state['imp'] ?? false),
            ];

            if ($setting === null) {
                $setting = MythicSetting::query()->create($attributes + ['version' => 1]);
            } else {
                $setting->update($attributes + ['version' => $setting->version + 1]);
            }

            $this->syncRostersAndPlayers($state['R'], $state['J']);
            $this->syncCaptures($state['C']);

            return $setting->version;
        });
    }

    /**
     * Reemplaza el histórico archivado. Devuelve la nueva versión.
     *
     * @param  array{P: array<int, array<string, mixed>>, R: array<int, array<string, mixed>>}  $history
     *
     * @throws StateConflictException
     */
    public function saveHistory(array $history, ?int $baseVersion): int
    {
        return DB::transaction(function () use ($history, $baseVersion): int {
            $setting = MythicSetting::query()->lockForUpdate()->first();
            $this->assertVersion($setting, $baseVersion);

            if ($setting === null) {
                throw new StateConflictException('Guarda primero la configuración antes de archivar el histórico.');
            }

            $setting->update(['version' => $setting->version + 1]);

            MythicHistoryRosterDay::query()->delete();
            MythicHistoryPlayerDay::query()->delete();

            $rosterRows = [];
            foreach ($history['R'] as $r) {
                $rosterRows[] = [
                    'year' => $r['y'],
                    'month' => $r['m'],
                    'week' => $r['w'],
                    'played_on' => $r['f'],
                    'roster' => $r['r'],
                    'partidas' => $r['part'],
                    'kills' => $r['k'],
                    'points_kills' => $r['pk'],
                    'points_position' => $r['pp'],
                    'points' => $r['pts'],
                    'tops_1' => $r['t'][0] ?? 0,
                    'tops_2' => $r['t'][1] ?? 0,
                    'tops_3' => $r['t'][2] ?? 0,
                    'tops_4' => $r['t'][3] ?? 0,
                    'horarios' => isset($r['h']) ? json_encode(array_values($r['h'])) : null,
                ];
            }

            $playerRows = [];
            foreach ($history['P'] as $p) {
                $playerRows[] = [
                    'year' => $p['y'],
                    'month' => $p['m'],
                    'week' => $p['w'],
                    'played_on' => $p['f'],
                    'roster' => $p['r'],
                    'player' => $p['j'],
                    'game_name' => $p['g'] ?? '',
                    'own_roster' => $p['o'] ?? '',
                    'kills' => $p['k'],
                    'partidas' => $p['pa'],
                    'tops' => $p['t'],
                    'points' => $p['pts'],
                    'support' => (bool) ($p['ap'] ?? 0),
                ];
            }

            foreach (array_chunk($rosterRows, 150) as $chunk) {
                MythicHistoryRosterDay::query()->insert($chunk);
            }

            foreach (array_chunk($playerRows, 150) as $chunk) {
                MythicHistoryPlayerDay::query()->insert($chunk);
            }

            return $setting->version;
        });
    }

    private function assertVersion(?MythicSetting $setting, ?int $baseVersion): void
    {
        $current = $setting === null ? 0 : $setting->version;

        if (($baseVersion ?? 0) !== $current) {
            throw new StateConflictException;
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $rosters
     * @param  array<int, array<string, mixed>>  $players
     */
    private function syncRostersAndPlayers(array $rosters, array $players): void
    {
        $now = now();
        $rosterIds = array_column($rosters, 'id');
        $playerIds = array_column($players, 'id');

        // Primero se borra lo que ya no está, para que un nombre liberado pueda reutilizarse.
        MythicPlayer::query()->whereNotIn('id', $playerIds)->delete();
        MythicRoster::query()->whereNotIn('id', $rosterIds)->delete();

        $rosterRows = [];
        foreach (array_values($rosters) as $i => $roster) {
            $rosterRows[] = [
                'id' => $roster['id'],
                'name' => $roster['n'],
                'sort_order' => $i,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rosterRows !== []) {
            MythicRoster::query()->upsert($rosterRows, ['id'], ['name', 'sort_order', 'updated_at']);
        }

        $playerRows = [];
        foreach (array_values($players) as $i => $player) {
            $playerRows[] = [
                'id' => $player['id'],
                'name' => $player['n'],
                'game_names' => $player['g'] ?? '',
                'roster_id' => ($player['r'] ?? null) ?: null,
                'active' => (bool) $player['e'],
                'sort_order' => $i,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($playerRows, 100) as $chunk) {
            MythicPlayer::query()->upsert($chunk, ['id'], ['name', 'game_names', 'roster_id', 'active', 'sort_order', 'updated_at']);
        }
    }

    /**
     * @param  array<string, array<string, array<string, mixed>>>  $captures
     */
    private function syncCaptures(array $captures): void
    {
        MythicCaptureKill::query()->delete();
        MythicCapture::query()->delete();
        MythicCaptureSupport::query()->delete();

        $now = now();
        $supports = [];
        $kills = [];

        foreach ($captures as $rosterId => $days) {
            foreach ($days as $date => $day) {
                foreach (array_unique($day['a'] ?? []) as $playerId) {
                    $supports[] = ['roster_id' => $rosterId, 'played_on' => $date, 'player_id' => $playerId];
                }

                foreach ($day['s'] ?? [] as $sala => $entry) {
                    $position = $entry['p'] ?? null;
                    $playerKills = $entry['k'] ?? [];

                    if ($position === null && $playerKills === []) {
                        continue;
                    }

                    $captureId = MythicCapture::query()->insertGetId([
                        'roster_id' => $rosterId,
                        'played_on' => $date,
                        'sala' => $sala,
                        'position' => $position,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);

                    foreach ($playerKills as $playerId => $count) {
                        $kills[] = ['capture_id' => $captureId, 'player_id' => $playerId, 'kills' => $count];
                    }
                }
            }
        }

        foreach (array_chunk($supports, 300) as $chunk) {
            MythicCaptureSupport::query()->insert($chunk);
        }

        foreach (array_chunk($kills, 300) as $chunk) {
            MythicCaptureKill::query()->insert($chunk);
        }
    }

    /**
     * @return stdClass roster → fecha → {a, s} solo con lo del jugador indicado
     */
    private function onlyPlayerCaptures(stdClass $captures, string $playerId): stdClass
    {
        $result = new stdClass;

        foreach ((array) $captures as $rosterId => $dates) {
            $kept = new stdClass;

            foreach ((array) $dates as $date => $day) {
                $isSupport = in_array($playerId, $day['a'], true);
                $salas = [];

                foreach ((array) $day['s'] as $sala => $entry) {
                    $kills = isset($entry['k']) ? (array) $entry['k'] : [];

                    if (! array_key_exists($playerId, $kills)) {
                        continue;
                    }

                    $row = ['k' => (object) [$playerId => $kills[$playerId]]];

                    if (isset($entry['p'])) {
                        $row['p'] = $entry['p'];
                    }

                    $salas[$sala] = $row;
                }

                if ($salas === [] && ! $isSupport) {
                    continue;
                }

                $kept->{$date} = ['a' => $isSupport ? [$playerId] : [], 's' => (object) $salas];
            }

            if ((array) $kept !== []) {
                $result->{$rosterId} = $kept;
            }
        }

        return $result;
    }

    /**
     * @return array<string, mixed>
     */
    private function loadState(MythicSetting $setting): array
    {
        $rosters = MythicRoster::query()->orderBy('sort_order')->get()
            ->map(fn (MythicRoster $roster): array => ['id' => $roster->id, 'n' => $roster->name])
            ->all();

        $players = MythicPlayer::query()->orderBy('sort_order')->get()
            ->map(fn (MythicPlayer $player): array => [
                'id' => $player->id,
                'n' => $player->name,
                'g' => $player->game_names,
                'r' => $player->roster_id ?? '',
                'e' => $player->active ? 1 : 0,
            ])
            ->all();

        return [
            'cfg' => [
                'y' => $setting->year,
                'm' => $setting->month,
                'vk' => $setting->kill_value,
                'pos' => array_values($setting->positions),
            ],
            'R' => $rosters,
            'J' => $players,
            'C' => $this->loadCaptures(),
            'imp' => $setting->imported,
        ];
    }

    /**
     * Devuelve C como objeto (roster → fecha → {a, s}) para que JSON lo codifique como diccionario.
     */
    private function loadCaptures(): stdClass
    {
        /** @var array<string, array<string, array{a?: list<string>, s?: array<string, array<string, mixed>>}>> $days */
        $days = [];

        foreach (MythicCaptureSupport::query()->orderBy('id')->get() as $support) {
            $days[$support->roster_id][$support->played_on->format('Y-m-d')]['a'][] = $support->player_id;
        }

        $kills = MythicCaptureKill::query()->orderBy('id')->get()->groupBy('capture_id');

        foreach (MythicCapture::query()->orderBy('id')->get() as $capture) {
            $entry = [];

            if ($capture->position !== null) {
                $entry['p'] = $capture->position;
            }

            $playerKills = [];
            foreach ($kills->get($capture->id, collect()) as $kill) {
                $playerKills[$kill->player_id] = $kill->kills;
            }

            if ($playerKills !== []) {
                $entry['k'] = (object) $playerKills;
            }

            $days[$capture->roster_id][$capture->played_on->format('Y-m-d')]['s'][$capture->sala] = $entry;
        }

        $result = new stdClass;

        foreach ($days as $rosterId => $byDate) {
            $dates = new stdClass;

            foreach ($byDate as $date => $day) {
                $dates->{$date} = ['a' => $day['a'] ?? [], 's' => (object) ($day['s'] ?? [])];
            }

            $result->{$rosterId} = $dates;
        }

        return $result;
    }

    /**
     * @return array{P: array<int, array<string, mixed>>, R: array<int, array<string, mixed>>}
     */
    private function loadHistory(): array
    {
        $rosterDays = MythicHistoryRosterDay::query()->orderBy('played_on')->orderBy('id')->get()
            ->map(function (MythicHistoryRosterDay $day): array {
                $row = [
                    'y' => $day->year,
                    'm' => $day->month,
                    'w' => $day->week,
                    'f' => $day->played_on->format('Y-m-d'),
                    'r' => $day->roster,
                    'part' => $day->partidas,
                    'k' => $day->kills,
                    'pk' => $day->points_kills,
                    'pp' => $day->points_position,
                    'pts' => $day->points,
                    't' => [$day->tops_1, $day->tops_2, $day->tops_3, $day->tops_4],
                ];

                if ($day->horarios !== null) {
                    $row['h'] = $day->horarios;
                }

                return $row;
            })
            ->values()
            ->all();

        $playerDays = MythicHistoryPlayerDay::query()->orderBy('played_on')->orderBy('id')->get()
            ->map(fn (MythicHistoryPlayerDay $day): array => [
                'y' => $day->year,
                'm' => $day->month,
                'w' => $day->week,
                'f' => $day->played_on->format('Y-m-d'),
                'r' => $day->roster,
                'j' => $day->player,
                'g' => $day->game_name,
                'o' => $day->own_roster,
                'k' => $day->kills,
                'pa' => $day->partidas,
                't' => $day->tops,
                'pts' => $day->points,
                'ap' => $day->support ? 1 : 0,
            ])
            ->values()
            ->all();

        return ['P' => $playerDays, 'R' => $rosterDays];
    }
}
