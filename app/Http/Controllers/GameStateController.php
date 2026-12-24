<?php

namespace App\Http\Controllers;

use App\Models\GameState;
use App\Models\Player;
use App\Support\LiveSquadStats;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class GameStateController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $record = GameState::query()->find(1);
        $hasGameData = DB::table('game_settings')->exists() || DB::table('rosters')->exists();
        $state = $hasGameData ? [
            'cfg' => $this->readConfiguration([]),
            'R' => $this->readRosters(),
            'J' => $this->readPlayers(),
            'C' => $this->readCaptures(),
            'imp' => $record?->legacy_imported_at !== null,
            'ro' => '',
        ] : null;

        if (is_array($state)) {
            if ($request->user()?->isPlayer()) {
                // Totales por squad del mes en curso (sin kills individuales) para el ranking del jugador.
                $state['LR'] = LiveSquadStats::rows($state['C'], $state['J'], $state['R'], $state['cfg']);
                $playerId = $request->user()->player_id;
                $ownRosterId = collect($state['J'])->firstWhere('id', $playerId)['r'] ?? null;
                $state['LR'] = array_values(array_filter($state['LR'], static fn (array $row): bool => ($row['ri'] ?? null) === $ownRosterId));
                $state['J'] = array_values(array_filter($state['J'], fn (array $p): bool => $p['id'] === $playerId));
                $state['C'] = $this->filterCapturesForPlayer($state['C'], $playerId);
                $state['R'] = array_values(array_filter($state['R'], fn (array $r): bool => collect($state['J'])->contains(fn (array $p): bool => $p['r'] === $r['id'])));
                $state['ro'] = $state['J'][0]['r'] ?? '';
            }
            $state['ro'] = $state['ro'] ?? ($state['R'][0]['id'] ?? '');
        }

        $history = $this->readHistory();
        if ($request->user()?->isPlayer()) {
            $ownPlayerId = $request->user()->player_id;
            $playerName = DB::table('game_players')->where('id', $ownPlayerId)->value('name');
            // Del histórico, el jugador recibe solo sus filas; de las squads, únicamente los totales por semana.
            $history = ['P' => array_values(array_filter($history['P'], function (array $row) use ($ownPlayerId, $playerName): bool {
                if (($row['pi'] ?? null) !== null) {
                    return $row['pi'] === $ownPlayerId;
                }

                return $playerName && mb_strtolower($row['j']) === mb_strtolower($playerName);
            })), 'R' => []];
        }

        return response()->json([
            'state' => $state,
            'history' => $history,
            'monthClosures' => DB::table('month_closures')->orderByDesc('year')->orderByDesc('month')->get(['year', 'month', 'roster_id', 'roster_name', 'is_open'])->map(fn (object $row): array => [
                'year' => (int) $row->year, 'month' => (int) $row->month, 'roster_id' => $row->roster_id,
                'roster_name' => $row->roster_name, 'is_open' => (bool) $row->is_open,
            ])->all(),
            'banners' => $this->readBanners(),
            'legacyImported' => $record?->legacy_imported_at !== null,
            'csrf' => csrf_token(),
            'access' => ['role' => $request->user()?->role, 'playerId' => $request->user()?->player_id, 'name' => $request->user()?->username, 'username' => $request->user()?->username, 'permissions' => $request->user() ? \App\Support\Permissions::forUser($request->user()) : []],
        ]);
    }

    public function setMonthOpen(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isAdmin(), 403, 'Solo un administrador puede abrir meses archivados.');

        $data = $request->validate([
            'year' => ['required', 'integer', 'between:2000,2100'],
            'month' => ['required', 'integer', 'between:1,12'],
            'roster_id' => ['required', 'string', 'max:40', 'exists:rosters,id'],
            'is_open' => ['required', 'boolean'],
        ]);
        $roster = DB::table('rosters')->where('id', $data['roster_id'])->first(['id', 'name']);
        $hasArchivedData = DB::table('archived_roster_stats')
            ->where('year', $data['year'])->where('month', $data['month'])
            ->where(fn ($query) => $query->where('roster_id', $roster->id)->orWhere('roster_name', $roster->name))
            ->exists();
        abort_unless($hasArchivedData, 404, 'No hay capturas archivadas para ese mes y roster.');

        $now = now();
        DB::table('month_closures')->updateOrInsert(
            ['year' => $data['year'], 'month' => $data['month'], 'roster_name' => $roster->name],
            [
                'roster_id' => $roster->id,
                'records_count' => DB::table('archived_player_stats')->where('year', $data['year'])->where('month', $data['month'])->where('roster_id', $roster->id)->count(),
                'closed_by' => $request->user()->id,
                'closed_at' => $now,
                'is_open' => (bool) $data['is_open'],
                'created_at' => $now,
                'updated_at' => $now,
            ],
        );

        return response()->json(['ok' => true, 'is_open' => (bool) $data['is_open'], 'csrf' => csrf_token()]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'state' => ['required', 'array'],
            'state.cfg' => ['required', 'array'],
            'state.cfg.y' => ['required', 'integer', 'between:2000,2100'],
            'state.cfg.m' => ['required', 'integer', 'between:1,12'],
            'state.cfg.vk' => ['required', 'numeric', 'min:0', 'max:1000'],
            'state.cfg.pos' => ['required', 'array', 'size:25'],
            'state.cfg.pos.*' => ['required', 'numeric', 'min:0', 'max:10000'],
            'state.cfg.slotKills' => ['sometimes', 'array', 'size:8'],
            'state.cfg.slotKills.*' => ['required', 'numeric', 'min:0', 'max:1000'],
            'state.cfg.activeHours' => ['sometimes', 'array', 'size:4'],
            'state.cfg.activeHours.*' => ['required', 'boolean'],
            'state.R' => ['required', 'array'],
            'state.R.*.id' => ['required', 'string', 'max:40'],
            'state.R.*.n' => ['required', 'string', 'max:120'],
            'state.R.*.color' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'state.J' => ['required', 'array'],
            'state.J.*.id' => ['required', 'string', 'max:40'],
            'state.J.*.n' => ['required', 'string', 'max:120'],
            'state.J.*.game_name' => ['nullable', 'string', 'max:120'],
            'state.J.*.uid' => ['nullable', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]*$/'],
            'state.J.*.whatsapp_number' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+().\s-]*$/'],
            'state.J.*.socials' => ['nullable', 'array'],
            'state.J.*.socials.*' => ['nullable', 'string', 'max:160'],
            'state.J.*.g' => ['nullable', 'string', 'max:2000'],
            'state.J.*.r' => ['nullable', 'string', 'max:40'],
            'state.J.*.e' => ['required', 'boolean'],
            'state.C' => ['present', 'array'],
            'state.ro' => ['nullable', 'string', 'max:40'],
            'state.imp' => ['present', 'boolean'],
            'history' => ['required', 'array'],
            'historyChanged' => ['sometimes', 'boolean'],
            'markLegacy' => ['sometimes', 'boolean'],
        ]);

        $this->assertUniqueUids($validated['state']['J']);

        if ($validated['historyChanged'] ?? false) {
            abort_unless($request->user()->isAdmin(), 403, 'Solo un administrador puede modificar datos archivados.');
            $currentHistory = $this->readHistory();
            foreach (['P' => 'sk', 'R' => 'sp'] as $collection => $slotsField) {
                $existingByKey = [];
                foreach ($currentHistory[$collection] as $row) {
                    $identity = $collection === 'P'
                        ? implode('|', [$row['f'], $row['ri'] ?? $row['r'], $row['pi'] ?? $row['j'], $row['ap'] ?? 0])
                        : implode('|', [$row['f'], $row['ri'] ?? $row['r']]);
                    $existingByKey[$identity] = $row;
                }
                foreach (($validated['history'][$collection] ?? []) as $row) {
                    $identity = $collection === 'P'
                        ? implode('|', [$row['f'] ?? '', $row['ri'] ?? $row['r'] ?? '', $row['pi'] ?? $row['j'] ?? '', $row['ap'] ?? 0])
                        : implode('|', [$row['f'] ?? '', $row['ri'] ?? $row['r'] ?? '']);
                    $oldSlots = $existingByKey[$identity][$slotsField] ?? null;
                    if (($row[$slotsField] ?? null) === $oldSlots) {
                        continue;
                    }
                    $weekMonth = isset($row['f']) ? (new \DateTimeImmutable((string) $row['f']))->modify('monday this week') : null;
                    $closure = $weekMonth
                        ? DB::table('month_closures')->where('year', (int) $weekMonth->format('Y'))
                            ->where('month', (int) $weekMonth->format('n'))->where('roster_name', (string) ($row['r'] ?? ''))->first(['is_open'])
                        : null;
                    abort_unless((bool) ($closure?->is_open ?? false), 403, 'Abre el mes archivado antes de editar sus capturas.');
                }
            }
        }

        if (! $request->user()->isAdmin()) {
            unset($validated['state']['cfg']);
        }

        DB::transaction(function () use ($validated, $request): void {
            $state = $validated['state'];
            if (! $request->user()->isAdmin()) {
                $state['cfg'] = $this->readConfiguration([]);
            }
            $state['ro'] = $state['ro'] ?? '';
            if ($request->user()->isAdmin()) {
                $this->persistConfiguration($state['cfg']);
            }
            $this->persistCurrentData($state);

            if ($validated['historyChanged'] ?? false) {
                $this->persistHistory($validated['history'], $request->user()->id);
            }

            if ($validated['markLegacy'] ?? false) {
                $record = GameState::query()->whereKey(1)->lockForUpdate()->first() ?? new GameState(['id' => 1]);
                if ($record->legacy_imported_at === null) {
                    $record->legacy_imported_at = now();
                    $record->save();
                }
            }
        });

        return response()->json([
            'ok' => true,
            'csrf' => csrf_token(),
        ]);
    }

    public function updateBanners(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'banners' => ['required', 'array'],
            'banners.rank' => ['nullable', 'string', 'max:7500000'],
            'banners.killers' => ['nullable', 'string', 'max:7500000'],
        ]);

        DB::transaction(function () use ($validated): void {
            foreach (['rank', 'killers'] as $kind) {
                $image = $validated['banners'][$kind] ?? null;
                if ($image === null) {
                    DB::table('banner_templates')->where('kind', $kind)->delete();
                    continue;
                }
                DB::table('banner_templates')->updateOrInsert(
                    ['kind' => $kind],
                    ['image_data' => $image, 'updated_at' => now(), 'created_at' => now()],
                );
            }
        });

        return response()->json([
            'ok' => true,
            'csrf' => csrf_token(),
        ]);
    }

    public function importLegacy(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'state' => ['required', 'array'],
            'state.cfg' => ['required', 'array'],
            'state.cfg.y' => ['required', 'integer', 'between:2000,2100'],
            'state.cfg.m' => ['required', 'integer', 'between:1,12'],
            'state.cfg.vk' => ['required', 'numeric', 'min:0', 'max:1000'],
            'state.cfg.pos' => ['required', 'array', 'size:25'],
            'state.cfg.pos.*' => ['required', 'numeric', 'min:0', 'max:10000'],
            'state.cfg.slotKills' => ['sometimes', 'array', 'size:8'],
            'state.cfg.slotKills.*' => ['required', 'numeric', 'min:0', 'max:1000'],
            'state.cfg.activeHours' => ['sometimes', 'array', 'size:4'],
            'state.cfg.activeHours.*' => ['required', 'boolean'],
            'state.R' => ['required', 'array'],
            'state.R.*.id' => ['required', 'string', 'max:40'],
            'state.R.*.n' => ['required', 'string', 'max:120'],
            'state.R.*.color' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'state.J' => ['required', 'array'],
            'state.J.*.id' => ['required', 'string', 'max:40'],
            'state.J.*.n' => ['required', 'string', 'max:120'],
            'state.J.*.game_name' => ['nullable', 'string', 'max:120'],
            'state.J.*.uid' => ['nullable', 'string', 'max:40', 'regex:/^[A-Za-z0-9_-]*$/'],
            'state.J.*.whatsapp_number' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+().\s-]*$/'],
            'state.J.*.socials' => ['nullable', 'array'],
            'state.J.*.socials.*' => ['nullable', 'string', 'max:160'],
            'state.J.*.g' => ['nullable', 'string', 'max:2000'],
            'state.J.*.r' => ['nullable', 'string', 'max:40'],
            'state.J.*.e' => ['required', 'boolean'],
            'state.C' => ['present', 'array'],
            'state.ro' => ['nullable', 'string', 'max:40'],
            'state.imp' => ['present', 'boolean'],
            'history' => ['required', 'array'],
        ]);

        $imported = DB::transaction(function () use ($validated): bool {
            $record = GameState::query()->whereKey(1)->lockForUpdate()->first();
            $record ??= new GameState(['id' => 1]);
            if ($record->legacy_imported_at !== null) {
                return false;
            }

            $state = $validated['state'];
            $state['ro'] = $state['ro'] ?? '';
            $this->persistConfiguration($state['cfg']);
            $this->persistCurrentData($state);
            $this->persistHistory($validated['history']);

            $record->legacy_imported_at = now();
            $record->save();

            return true;
        });

        return response()->json([
            'ok' => true,
            'imported' => $imported,
            'csrf' => csrf_token(),
        ]);
    }


    private function filterCapturesForPlayer(array $captures, ?string $playerId): array
    {
        if (! $playerId) return [];
        foreach ($captures as $rosterId => $dates) {
            foreach ($dates as $date => $day) {
                $isSupport = in_array($playerId, $day['a'] ?? [], true);
                $ownSlots = [];
                foreach (($day['s'] ?? []) as $slot => $entry) {
                    if (isset($entry['k'][$playerId])) {
                        $entry['k'] = [$playerId => $entry['k'][$playerId]];
                        $ownSlots[$slot] = $entry;
                    }
                }
                if (! $isSupport && $ownSlots === []) {
                    unset($captures[$rosterId][$date]);
                    continue;
                }
                $captures[$rosterId][$date]['a'] = $isSupport ? [$playerId] : [];
                $captures[$rosterId][$date]['s'] = $ownSlots;
            }
            if ($captures[$rosterId] === []) unset($captures[$rosterId]);
        }
        return $captures;
    }

    /** @return array<int, array{id: string, n: string, color: string}> */
    private function readRosters(): array
    {
        return DB::table('rosters')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (object $roster): array => ['id' => $roster->id, 'n' => $roster->name, 'color' => $roster->color])
            ->all();
    }

    /** @param array<string, mixed> $fallback
     *  @return array{y: int, m: int, vk: float, pos: array<int, float>, slotKills: array<int, float>}
     */
    private function readConfiguration(array $fallback): array
    {
        $settings = DB::table('game_settings')->where('id', 1)->first();
        $positions = DB::table('position_scores')->orderBy('placement')->pluck('points')->map(fn ($points): float => (float) $points)->all();
        $slotKills = DB::table('game_slots')->orderBy('hour')->orderBy('room')->pluck('kill_points')->map(fn ($points): float => (float) $points)->all();
        $activeHours = json_decode((string) ($settings->active_hours ?? ''), true);
        $activeHours = is_array($activeHours) && count($activeHours) === 4 ? $activeHours : ($fallback['activeHours'] ?? [true, true, true, true]);

        return [
            'y' => (int) ($settings->capture_year ?? $fallback['y'] ?? 2026),
            'm' => (int) ($settings->capture_month ?? $fallback['m'] ?? 1),
            'vk' => (float) ($settings->kill_points ?? $fallback['vk'] ?? 1),
            'pos' => $positions !== [] ? $positions : array_values($fallback['pos'] ?? array_fill(0, 25, 1)),
            'slotKills' => $slotKills !== [] ? $slotKills : array_values($fallback['slotKills'] ?? array_fill(0, 8, (float) ($fallback['vk'] ?? 1))),
            'activeHours' => array_values(array_map(static fn (mixed $enabled): bool => (bool) $enabled, $activeHours)),
        ];
    }

    /** @param array{y: int, m: int, vk: int|float|string, pos: array<int, int|float|string>, slotKills?: array<int, int|float|string>} $configuration */
    private function persistConfiguration(array $configuration): void
    {
        $now = now();
        DB::table('game_settings')->upsert(
            [[
                'id' => 1,
                'capture_year' => (int) $configuration['y'],
                'capture_month' => (int) $configuration['m'],
                'kill_points' => (float) $configuration['vk'],
                'active_hours' => json_encode(array_values($configuration['activeHours'] ?? [true, true, true, true]), JSON_THROW_ON_ERROR),
                'updated_at' => $now,
                'created_at' => $now,
            ]],
            ['id'],
            ['capture_year', 'capture_month', 'kill_points', 'active_hours', 'updated_at'],
        );

        $positionRows = [];
        foreach ($configuration['pos'] as $index => $points) {
            $positionRows[] = [
                'placement' => $index + 1,
                'points' => (float) $points,
                'updated_at' => $now,
                'created_at' => $now,
            ];
        }
        DB::table('position_scores')->upsert($positionRows, ['placement'], ['points', 'updated_at']);

        $slotRows = [];
        foreach ([7, 8, 9, 10] as $hourIndex => $hour) {
            foreach ([1, 2] as $roomIndex => $room) {
                $slotRows[] = [
                    'hour' => $hour,
                    'room' => $room,
                    'label' => sprintf('%d:00 p. m. - S%d', $hour, $room),
                    'kill_points' => (float) ($configuration['slotKills'][$hourIndex * 2 + $roomIndex] ?? $configuration['vk']),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }
        DB::table('game_slots')->upsert($slotRows, ['hour', 'room'], ['label', 'kill_points', 'updated_at']);
    }

    /** @return array<int, array{id: string, uid: string|null, whatsapp_number: string|null, socials: array<string, string>, n: string, game_name: string, g: string, r: string, e: int}> */
    private function readPlayers(): array
    {
        $gameNamesByRealName = Schema::hasTable('players') && Schema::hasColumn('players', 'game_name') && Schema::hasColumn('players', 'real_name')
            ? DB::table('players')
                ->whereNotNull('game_name')
                ->get(['real_name', 'game_name'])
                ->mapWithKeys(static fn (object $player): array => [mb_strtolower(trim((string) $player->real_name)) => (string) $player->game_name])
            : collect();

        return DB::table('game_players')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(function (object $player) use ($gameNamesByRealName): array {
                $realNameKey = mb_strtolower(trim((string) $player->name));
                $gameName = (string) ($gameNamesByRealName->get($realNameKey) ?? $player->game_name ?? '');
                $aliases = array_values(array_filter(
                    $this->decode($player->aliases),
                    static fn (mixed $alias): bool => trim((string) $alias) !== '' && strcasecmp(trim((string) $alias), $gameName) !== 0,
                ));

                return [
                    'id' => $player->id,
                    'uid' => $player->uid,
                    'whatsapp_number' => $player->whatsapp_number,
                    'socials' => $this->decode($player->socials),
                    'n' => $player->name,
                    'game_name' => $gameName,
                    'g' => implode(',', array_filter(array_merge([$gameName], $aliases))),
                    'r' => $player->roster_id ?? '',
                    'e' => (int) $player->active,
                ];
            })
            ->all();
    }

    /** @return array<string, array<string, array{a: array<int, string>, s: array<string, array<string, mixed>>}>> */
    private function readCaptures(): array
    {
        $capturesByRosterAndDate = [];
        $days = DB::table('game_days')->orderBy('played_on')->get();
        $dayIds = $days->pluck('id')->all();
        if ($dayIds === []) {
            return [];
        }

        foreach ($days as $day) {
            $capturesByRosterAndDate[$day->roster_id][$day->played_on] = ['a' => [], 's' => []];
        }

        DB::table('game_day_support_players')
            ->whereIn('game_day_id', $dayIds)
            ->orderBy('player_id')
            ->get()
            ->each(function (object $support) use (&$capturesByRosterAndDate, $days): void {
                $day = $days->firstWhere('id', $support->game_day_id);
                if ($day) {
                    $capturesByRosterAndDate[$day->roster_id][$day->played_on]['a'][] = $support->player_id;
                }
            });

        $captures = DB::table('game_captures')->whereIn('game_day_id', $dayIds)->orderBy('hour')->orderBy('room')->get();
        $captureIds = $captures->pluck('id')->all();
        $playersByCapture = $captureIds === []
            ? collect()
            : DB::table('game_capture_players')->whereIn('game_capture_id', $captureIds)->get()->groupBy('game_capture_id');

        foreach ($captures as $capture) {
            $day = $days->firstWhere('id', $capture->game_day_id);
            if (! $day) {
                continue;
            }
            $slot = $capture->hour.'S'.$capture->room;
            $entry = [];
            if ($capture->placement !== null) {
                $entry['p'] = (int) $capture->placement;
            }
            $kills = [];
            foreach ($playersByCapture->get($capture->id, collect()) as $player) {
                if ($player->kills !== null) {
                    $kills[$player->player_id] = (int) $player->kills;
                }
            }
            if ($kills !== []) {
                $entry['k'] = $kills;
            }
            $capturesByRosterAndDate[$day->roster_id][$day->played_on]['s'][$slot] = $entry;
        }

        return $capturesByRosterAndDate;
    }

    /** @return array{P: array<int, array<string, mixed>>, R: array<int, array<string, mixed>>} */
    private function readHistory(): array
    {
        $rosters = DB::table('archived_roster_stats')->orderBy('played_on')->orderBy('roster_name')->get()
            ->map(fn (object $row): array => [
                'y' => (int) $row->year,
                'm' => (int) $row->month,
                'w' => (int) $row->week,
                'f' => $row->played_on,
                'r' => $row->roster_name,
                'part' => (int) $row->matches,
                'k' => (int) $row->kills,
                'pk' => (float) $row->kill_points,
                'pp' => (float) $row->placement_points,
                'pts' => (float) $row->points,
                't' => $this->decode($row->top_counts),
                'h' => $this->decode($row->hour_points),
                'ri' => $row->roster_id,
                'sp' => $this->decode($row->slot_positions),
            ])->all();

        $players = DB::table('archived_player_stats')->orderBy('played_on')->orderBy('roster_name')->orderBy('player_name')->get()
            ->map(fn (object $row): array => [
                'y' => (int) $row->year,
                'm' => (int) $row->month,
                'w' => (int) $row->week,
                'f' => $row->played_on,
                'r' => $row->roster_name,
                'j' => $row->player_name,
                'g' => implode(',', $this->decode($row->aliases)),
                'o' => $row->original_roster ?? '',
                'k' => (int) $row->kills,
                'pa' => (int) $row->matches,
                't' => (int) $row->tops,
                'pts' => (float) $row->points,
                'ap' => (int) $row->is_support,
                'pi' => $row->player_id,
                'ri' => $row->roster_id,
                'sk' => $this->decode($row->slot_kills),
                'sp' => $this->decode($row->slot_positions),
            ])->all();

        return ['P' => $players, 'R' => $rosters];
    }

    /** @return array{rank?: string|null, killers?: string|null} */
    private function readBanners(): array
    {
        $templates = DB::table('banner_templates')->get()->keyBy('kind');

        return [
            'rank' => $templates->get('rank')?->image_data,
            'killers' => $templates->get('killers')?->image_data,
        ];
    }

    private function persistCurrentData(array $state): void
    {
        $rosters = $state['R'] ?? [];
        $players = $state['J'] ?? [];
        $rosterIds = array_fill_keys(array_column($rosters, 'id'), true);
        $playerIds = array_fill_keys(array_column($players, 'id'), true);
        $now = now();
        $existingRosterColors = DB::table('rosters')->pluck('color', 'id')->all();

        $rosterRows = [];
        foreach ($rosters as $index => $roster) {
            $rosterRows[] = [
                'id' => $roster['id'],
                'name' => mb_substr((string) $roster['n'], 0, 120),
                'color' => $roster['color'] ?? $existingRosterColors[$roster['id']] ?? '#60a5fa',
                'sort_order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if ($rosterRows !== []) {
            DB::table('rosters')->upsert($rosterRows, ['id'], ['name', 'color', 'sort_order', 'updated_at']);
            DB::table('rosters')->whereNotIn('id', array_keys($rosterIds))->delete();
        } else {
            DB::table('rosters')->delete();
        }

        // Si el envío no trae `uid`/`socials` de un jugador (cliente antiguo), se conservan los guardados.
        $existingProfiles = DB::table('game_players')->get(['id', 'uid', 'socials', 'whatsapp_number'])->keyBy('id');

        $playerRows = [];
        foreach ($players as $index => $player) {
            $aliases = array_values(array_filter(array_map('trim', explode(',', (string) ($player['g'] ?? '')))));
            $gameName = trim((string) (($player['game_name'] ?? '') !== '' ? $player['game_name'] : ($aliases[0] ?? '')));
            $aliases = array_values(array_filter(
                $aliases,
                static fn (string $alias): bool => strcasecmp($alias, $gameName) !== 0,
            ));
            $rosterId = $player['r'] ?? null;
            $playerRows[] = [
                'id' => $player['id'],
                'roster_id' => isset($rosterIds[$rosterId]) ? $rosterId : null,
                'name' => mb_substr((string) $player['n'], 0, 120),
                'game_name' => $gameName === '' ? null : mb_substr($gameName, 0, 120),
                'uid' => array_key_exists('uid', $player) ? $this->normalizeUid($player['uid']) : $existingProfiles->get($player['id'])?->uid,
                'whatsapp_number' => array_key_exists('whatsapp_number', $player)
                    ? mb_substr(trim((string) $player['whatsapp_number']), 0, 30) ?: null
                    : $existingProfiles->get($player['id'])?->whatsapp_number,
                'socials' => $existingProfiles->get($player['id'])?->socials ?? json_encode((object) []),
                'aliases' => json_encode($aliases, JSON_THROW_ON_ERROR),
                'active' => (bool) ($player['e'] ?? false),
                'sort_order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        if ($playerRows !== []) {
            DB::table('game_players')->upsert($playerRows, ['id'], ['roster_id', 'name', 'game_name', 'uid', 'whatsapp_number', 'socials', 'aliases', 'active', 'sort_order', 'updated_at']);
            DB::table('game_players')->whereNotIn('id', array_keys($playerIds))->whereNull('user_id')->delete();
        } else {
            DB::table('game_players')->delete();
        }

        DB::table('game_days')->delete();
        foreach (($state['C'] ?? []) as $rosterId => $dates) {
            if (! isset($rosterIds[$rosterId]) || ! is_array($dates)) {
                continue;
            }
            foreach ($dates as $date => $day) {
                if (! is_array($day) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date)) {
                    continue;
                }
                $dayId = DB::table('game_days')->insertGetId([
                    'roster_id' => $rosterId,
                    'played_on' => $date,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                foreach (($day['a'] ?? []) as $playerId) {
                    if (isset($playerIds[$playerId])) {
                        DB::table('game_day_support_players')->insertOrIgnore([
                            'game_day_id' => $dayId,
                            'player_id' => $playerId,
                        ]);
                    }
                }
                foreach (($day['s'] ?? []) as $slot => $capture) {
                    if (! is_array($capture) || ! preg_match('/^(\d{1,2})S([12])$/', (string) $slot, $match)) {
                        continue;
                    }
                    $kills = $capture['k'] ?? [];
                    $placement = is_numeric($capture['p'] ?? null) ? (int) $capture['p'] : null;
                    if ($placement === null && ! count($kills)) {
                        continue;
                    }
                    $captureId = DB::table('game_captures')->insertGetId([
                        'game_day_id' => $dayId,
                        'hour' => (int) $match[1],
                        'room' => (int) $match[2],
                        'placement' => $placement,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    foreach ($kills as $playerId => $value) {
                        if (isset($playerIds[$playerId])) {
                            DB::table('game_capture_players')->insertOrIgnore([
                                'game_capture_id' => $captureId,
                                'player_id' => $playerId,
                                'kills' => is_numeric($value) ? (int) $value : null,
                            ]);
                        }
                    }
                }
            }
        }
    }

    private function persistHistory(array $history, ?int $userId = null): void
    {
        DB::table('archived_roster_stats')->delete();
        DB::table('archived_player_stats')->delete();
        $now = now();
        $rosterIdsByName = DB::table('rosters')->pluck('id', 'name')->all();
        $knownRosters = array_flip(array_values($rosterIdsByName));
        $knownPlayers = array_flip(DB::table('game_players')->pluck('id')->all());
        $closures = [];

        $rosterOf = static function (array $row, string $name) use ($rosterIdsByName, $knownRosters): ?string {
            $candidate = $row['ri'] ?? null;

            return is_string($candidate) && isset($knownRosters[$candidate]) ? $candidate : ($rosterIdsByName[$name] ?? null);
        };
        $slots = static fn (mixed $value): ?string => is_array($value)
            ? json_encode(array_slice(array_values($value), 0, 8), JSON_THROW_ON_ERROR)
            : null;
        $touch = static function (array &$closures, array $row, string $name, ?string $rosterId, int $count) {
            $key = ((int) ($row['y'] ?? 0)).'|'.((int) ($row['m'] ?? 1)).'|'.$name;
            $closures[$key] ??= ['year' => (int) ($row['y'] ?? 0), 'month' => (int) ($row['m'] ?? 1), 'roster_name' => $name, 'roster_id' => $rosterId, 'records_count' => 0];
            $closures[$key]['records_count'] += $count;
        };

        $rosterRows = [];
        foreach (($history['R'] ?? []) as $row) {
            if (! isset($row['f'], $row['r']) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $row['f'])) {
                continue;
            }
            $name = mb_substr((string) $row['r'], 0, 120);
            $rosterId = $rosterOf($row, $name);
            $touch($closures, $row, $name, $rosterId, 0);
            $rosterRows[] = [
                'year' => (int) ($row['y'] ?? 0), 'month' => (int) ($row['m'] ?? 1),
                'week' => (int) ($row['w'] ?? 0), 'played_on' => $row['f'],
                'roster_name' => $name,
                'roster_id' => $rosterId,
                'matches' => (int) ($row['part'] ?? 0), 'kills' => (int) ($row['k'] ?? 0),
                'kill_points' => (float) ($row['pk'] ?? 0), 'placement_points' => (float) ($row['pp'] ?? 0),
                'points' => (float) ($row['pts'] ?? 0),
                'top_counts' => json_encode($row['t'] ?? [0, 0, 0, 0], JSON_THROW_ON_ERROR),
                'hour_points' => json_encode($row['h'] ?? [], JSON_THROW_ON_ERROR),
                'slot_positions' => $slots($row['sp'] ?? null),
                'created_at' => $now, 'updated_at' => $now,
            ];
        }
        foreach (array_chunk($rosterRows, 250) as $chunk) {
            DB::table('archived_roster_stats')->insertOrIgnore($chunk);
        }

        $playerRows = [];
        foreach (($history['P'] ?? []) as $row) {
            if (! isset($row['f'], $row['r'], $row['j']) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $row['f'])) {
                continue;
            }
            $name = mb_substr((string) $row['r'], 0, 120);
            $rosterId = $rosterOf($row, $name);
            $touch($closures, $row, $name, $rosterId, 1);
            $aliases = array_values(array_filter(array_map('trim', explode(',', (string) ($row['g'] ?? '')))));
            $playerId = $row['pi'] ?? null;
            $playerRows[] = [
                'year' => (int) ($row['y'] ?? 0), 'month' => (int) ($row['m'] ?? 1),
                'week' => (int) ($row['w'] ?? 0), 'played_on' => $row['f'],
                'roster_name' => $name,
                'roster_id' => $rosterId,
                'player_name' => mb_substr((string) $row['j'], 0, 120),
                'player_id' => is_string($playerId) && isset($knownPlayers[$playerId]) ? $playerId : null,
                'aliases' => json_encode($aliases, JSON_THROW_ON_ERROR),
                'original_roster' => isset($row['o']) ? mb_substr((string) $row['o'], 0, 120) : null,
                'kills' => (int) ($row['k'] ?? 0),
                'slot_kills' => $slots($row['sk'] ?? null),
                'slot_positions' => $slots($row['sp'] ?? null),
                'matches' => (int) ($row['pa'] ?? 0),
                'tops' => (int) ($row['t'] ?? 0), 'points' => (float) ($row['pts'] ?? 0),
                'is_support' => (bool) ($row['ap'] ?? false),
                'support_matches' => ! empty($row['ap']) ? (int) ($row['pa'] ?? 0) : 0,
                'created_at' => $now, 'updated_at' => $now,
            ];
        }
        foreach (array_chunk($playerRows, 250) as $chunk) {
            DB::table('archived_player_stats')->insertOrIgnore($chunk);
        }

        // CIERRE: un registro por squad y mes archivado.
        foreach ($closures as $closure) {
            DB::table('month_closures')->upsert(
                [$closure + ['closed_by' => $userId, 'closed_at' => $now, 'created_at' => $now, 'updated_at' => $now]],
                ['year', 'month', 'roster_name'],
                ['roster_id', 'records_count', 'updated_at'],
            );
        }
        foreach (DB::table('month_closures')->get(['id', 'year', 'month', 'roster_name']) as $existing) {
            if (! isset($closures[$existing->year.'|'.$existing->month.'|'.$existing->roster_name])) {
                DB::table('month_closures')->where('id', $existing->id)->delete();
            }
        }
    }

    /** El UID vacío se guarda como null (la columna es única). */
    private function normalizeUid(mixed $uid): ?string
    {
        $uid = trim((string) $uid);

        return $uid === '' ? null : mb_substr($uid, 0, 40);
    }

    /**
     * Deja solo redes conocidas con valor, sin espacios ni "@" inicial.
     *
     * @return array<string, string>
     */
    private function cleanSocials(mixed $socials): array
    {
        if (! is_array($socials)) {
            return [];
        }

        $clean = [];
        foreach (Player::SOCIAL_NETWORKS as $network) {
            $value = trim((string) ($socials[$network] ?? ''));
            if ($value !== '') {
                $clean[$network] = mb_substr(ltrim($value, '@'), 0, 160);
            }
        }

        return $clean;
    }

    /**
     * Dos jugadores no pueden compartir UID. Se revisa antes de guardar para responder 422 en vez de un error de base de datos.
     *
     * @param  array<int, array<string, mixed>>  $players
     */
    private function assertUniqueUids(array $players): void
    {
        $seen = [];
        foreach ($players as $player) {
            $uid = $this->normalizeUid($player['uid'] ?? null);
            if ($uid === null) {
                continue;
            }
            if (isset($seen[$uid])) {
                throw ValidationException::withMessages(['state.J' => "El UID {$uid} está repetido en dos jugadores."]);
            }
            $seen[$uid] = $player['id'];
        }

        // Jugadores con cuenta que no vienen en el envío conservan su UID.
        $kept = DB::table('game_players')
            ->whereNotNull('uid')
            ->whereNotIn('id', array_column($players, 'id'))
            ->pluck('uid');
        foreach ($kept as $uid) {
            if (isset($seen[$uid])) {
                throw ValidationException::withMessages(['state.J' => "El UID {$uid} ya pertenece a otro jugador."]);
            }
        }
    }

    private function decode(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }

        $decoded = json_decode((string) $value, true);

        return is_array($decoded) ? $decoded : [];
    }
}
