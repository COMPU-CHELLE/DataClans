<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Contracts\View\View;
use Illuminate\Validation\Rule;

class PlayerScheduleController extends Controller
{
    private const HOURS = [7, 8, 9, 10];

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = DB::table('daily_attendance_votes as votes')
            ->join('game_players as players', 'players.id', '=', 'votes.player_id')
            ->join('rosters', 'rosters.id', '=', 'players.roster_id')
            ->leftJoin('users as accounts', 'accounts.id', '=', 'players.user_id')
            ->select('votes.player_id', 'votes.played_on', 'votes.hours', 'votes.attendance_statuses', 'players.name', 'players.game_name', 'players.whatsapp_number', 'players.roster_id', 'rosters.name as roster_name', 'accounts.username as account_name')
            ->where('players.active', true)
            ->where('votes.played_on', now('America/Mexico_City')->toDateString())
            ->orderBy('players.roster_id')
            ->orderBy('players.sort_order');

        if ($user->isPlayer()) {
            $query->where('players.id', $user->player_id);
        }

        $reports = DB::table('player_kill_reports as reports')
            ->join('game_players as players', 'players.id', '=', 'reports.player_id')
            ->join('rosters', 'rosters.id', '=', 'players.roster_id')
            ->leftJoin('rosters as target_rosters', 'target_rosters.id', '=', 'reports.roster_id')
            ->leftJoin('users as accounts', 'accounts.id', '=', 'players.user_id')
            ->select('reports.id', 'reports.player_id', 'reports.played_on', 'reports.hour', 'reports.room', 'reports.kills', 'reports.placement', 'reports.status', 'reports.official_kills', 'players.name', 'players.game_name', 'players.roster_id as home_roster_id', DB::raw('COALESCE(reports.roster_id, players.roster_id) as target_roster_id'), DB::raw('COALESCE(target_rosters.name, rosters.name) as roster_name'), 'accounts.username as account_name')
            ->orderByDesc('reports.played_on')
            ->orderBy('reports.hour')
            ->orderBy('reports.room');

        if ($user->isPlayer()) {
            $reports->where('reports.player_id', $user->player_id);
        }

        $slotPositions = collect();
        if ($user->isPlayer() && $user->player_id) {
            $playerRosterId = DB::table('game_players')->where('id', $user->player_id)->value('roster_id');
            $slotPositions = DB::table('game_captures as captures')
                ->join('game_days as days', 'days.id', '=', 'captures.game_day_id')
                ->where(function ($query) use ($playerRosterId, $user): void {
                    if ($playerRosterId) $query->where('days.roster_id', $playerRosterId);
                    $query->orWhereExists(fn ($support) => $support->selectRaw('1')->from('game_day_support_players as support_players')
                        ->whereColumn('support_players.game_day_id', 'days.id')->where('support_players.player_id', $user->player_id));
                })
                ->get(['days.played_on', 'days.roster_id', 'captures.hour', 'captures.room', 'captures.placement']);
            if ($playerRosterId) {
                $reportedPositions = DB::table('player_kill_reports as reports')
                    ->join('game_players as reporters', 'reporters.id', '=', 'reports.player_id')
                    ->whereNotNull('reports.placement')
                    ->where(fn ($query) => $query->where('reports.roster_id', $playerRosterId)
                        ->orWhere(fn ($query) => $query->whereNull('reports.roster_id')->where('reporters.roster_id', $playerRosterId)))
                    ->get(['reports.played_on', DB::raw('COALESCE(reports.roster_id, reporters.roster_id) as roster_id'), 'reports.hour', 'reports.room', 'reports.placement']);
                foreach ($reportedPositions as $reportedPosition) {
                    $key = implode('|', [$reportedPosition->played_on, $reportedPosition->roster_id, $reportedPosition->hour, $reportedPosition->room]);
                    $existingIndex = $slotPositions->search(static fn (object $position): bool => implode('|', [$position->played_on, $position->roster_id, $position->hour, $position->room]) === $key);
                    if ($existingIndex === false) $slotPositions->push($reportedPosition);
                    elseif ($slotPositions[$existingIndex]->placement === null) $slotPositions[$existingIndex]->placement = $reportedPosition->placement;
                }
            }
        }

        $availability = $query->get()->flatMap(static function (object $vote): array {
            $hours = json_decode((string) $vote->hours, true) ?: [];

            return array_map(static fn (int $hour): array => [
                'player_id' => $vote->player_id,
                'hour' => $hour,
                'name' => $vote->name,
                'game_name' => $vote->game_name,
                'whatsapp_number' => $vote->whatsapp_number,
                'roster_id' => $vote->roster_id,
                'roster_name' => $vote->roster_name,
                'username' => $vote->account_name,
                'played_on' => $vote->played_on,
                'attendance_status' => (json_decode((string) $vote->attendance_statuses, true) ?: [])[(string) $hour] ?? null,
            ], $hours);
        })->values();

        $supportPlayers = $user->isPlayer()
            ? collect()
            : DB::table('game_players as players')
                ->join('rosters', 'rosters.id', '=', 'players.roster_id')
                ->join('users as accounts', 'accounts.id', '=', 'players.user_id')
                ->where('players.active', true)
                ->whereIn('accounts.role', ['admin', 'manager'])
                ->orderBy('players.roster_id')
                ->orderBy('players.sort_order')
                ->get([
                    'players.id as player_id',
                    'players.name',
                    'players.game_name',
                    'players.roster_id',
                    'rosters.name as roster_name',
                    'accounts.role as account_role',
                ]);

        $rosters = DB::table('rosters')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'name'])
            ->map(static fn (object $roster): array => ['id' => $roster->id, 'n' => $roster->name]);

        $attendanceStats = null;
        if ($user->isPlayer() && $user->player_id) {
            $votes = DB::table('daily_attendance_votes')->where('player_id', $user->player_id)->get(['hours', 'attendance_statuses']);
            $attendanceStats = ['voted_slots' => 0, 'no_show' => 0, 'permission' => 0];
            foreach ($votes as $vote) {
                $hours = json_decode((string) $vote->hours, true) ?: [];
                $statuses = json_decode((string) $vote->attendance_statuses, true) ?: [];
                $attendanceStats['voted_slots'] += count($hours);
                foreach ($hours as $hour) {
                    $status = $statuses[(string) $hour] ?? null;
                    if ($status === 'no_show') $attendanceStats['no_show']++;
                    elseif ($status === 'permission') $attendanceStats['permission']++;
                }
            }
            $attendanceStats['attended'] = max(0, $attendanceStats['voted_slots'] - $attendanceStats['no_show'] - $attendanceStats['permission']);
            $attendanceStats['rate'] = $attendanceStats['voted_slots'] > $attendanceStats['permission']
                ? (int) round($attendanceStats['attended'] / ($attendanceStats['voted_slots'] - $attendanceStats['permission']) * 100)
                : null;
        }

        return response()->json([
            'availability' => $availability,
            'slotPositions' => $slotPositions,
            'supportPlayers' => $supportPlayers,
            'rosters' => $rosters,
            'reports' => $reports->limit($user->isPlayer() ? 40 : 500)->get(),
            'playerId' => $user->player_id,
            'attendanceStats' => $attendanceStats,
            'csrf' => csrf_token(),
        ]);
    }

    public function reviewAttendance(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'player_id' => ['required', 'string', 'exists:game_players,id'],
            'played_on' => ['required', 'date_format:Y-m-d'],
            'hour' => ['required', 'integer', Rule::in(self::HOURS)],
            'status' => ['nullable', Rule::in(['no_show', 'permission'])],
        ]);

        DB::transaction(function () use ($validated): void {
            $vote = DB::table('daily_attendance_votes')->where('player_id', $validated['player_id'])
                ->where('played_on', $validated['played_on'])->lockForUpdate()->first();
            abort_unless($vote, 404, 'No existe un voto del jugador para esa fecha.');
            $hours = json_decode((string) $vote->hours, true) ?: [];
            abort_unless(in_array((int) $validated['hour'], array_map('intval', $hours), true), 422, 'El jugador no votó por ese horario.');
            $statuses = json_decode((string) $vote->attendance_statuses, true) ?: [];
            $hourKey = (string) $validated['hour'];
            if ($validated['status'] === null) unset($statuses[$hourKey]);
            else $statuses[$hourKey] = $validated['status'];
            DB::table('daily_attendance_votes')->where('id', $vote->id)->update([
                'attendance_statuses' => $statuses === [] ? null : json_encode($statuses, JSON_THROW_ON_ERROR),
                'updated_at' => now(),
            ]);
        });

        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }

    public function createAttendanceLink(Request $request): JsonResponse
    {
        // One permanent attendance URL is shared by all rosters.
        $rosterId = null;
        $scopeKey = '*';
        $existing = DB::table('persistent_attendance_links')->where('scope_key', $scopeKey)->first();
        $token = $existing?->token ?? Str::random(64);
        if (! $existing) {
            DB::table('persistent_attendance_links')->insertOrIgnore([
                'token' => $token,
                'roster_id' => $rosterId,
                'scope_key' => $scopeKey,
                'created_by' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $token = DB::table('persistent_attendance_links')->where('scope_key', $scopeKey)->value('token');
        }

        return response()->json([
            'url' => route('attendance.vote.show', ['token' => $token]),
            'timezone' => 'America/Mexico_City',
            'csrf' => csrf_token(),
        ]);
    }

    public function publicVote(string $token): View
    {
        $persistent = DB::table('persistent_attendance_links')->where('token', $token)->first();
        $link = $persistent
            ? $this->dailyLinkFor($persistent)
            : DB::table('attendance_links')->where('token', $token)->firstOrFail();
        $timezone = 'America/Mexico_City';
        $current = now($timezone);
        $opensAt = Carbon::parse($link->opens_at, $timezone);
        $closesAt = Carbon::parse($link->closes_at, $timezone);
        $isToday = $link->played_on === $current->toDateString();
        $canVote = $isToday && $current->greaterThanOrEqualTo($opensAt) && $current->lessThan($closesAt);
        $players = $canVote
            ? DB::table('game_players as players')
                ->leftJoin('users as accounts', 'accounts.id', '=', 'players.user_id')
                ->join('rosters', 'rosters.id', '=', 'players.roster_id')
                ->where('players.active', true)
                ->when($link->roster_id !== null, static fn ($query) => $query->where('players.roster_id', $link->roster_id))
                ->orderBy('players.roster_id')
                ->orderBy('players.sort_order')
                ->get(['players.id', 'players.name', 'players.game_name', 'players.roster_id', 'rosters.name as roster_name', 'accounts.username'])
            : collect();
        $existingVotes = $isToday
            ? DB::table('daily_attendance_votes')->where('played_on', $link->played_on)->get()
            : collect();
        $branding = DB::table('clan_settings')->where('id', 1)->first(['clan_name', 'logo_data']);

        return view('attendance-vote', [
            'link' => $link,
            'formToken' => $token,
            'players' => $players,
            'existingVotes' => $existingVotes->keyBy('player_id')->map(static fn (object $vote): array => json_decode((string) $vote->hours, true) ?: []),
            'canVote' => $canVote,
            'isToday' => $isToday,
            'dateLabel' => Carbon::parse($link->played_on, $timezone)->locale('es')->isoFormat('dddd D [de] MMMM [de] YYYY'),
            'opensLabel' => $opensAt->format('g:i A'),
            'closesLabel' => $closesAt->format('g:i A'),
            'availableHours' => json_decode((string) $link->available_hours, true) ?: self::HOURS,
            'clanName' => $branding?->clan_name ?? 'Mythic Shadows',
            'clanLogo' => $branding?->logo_data,
            'rosterName' => $link->roster_id === null
                ? 'Todos los rosters'
                : DB::table('rosters')->where('id', $link->roster_id)->value('name'),
        ]);
    }

    public function submitPublicVote(Request $request, string $token): RedirectResponse
    {
        $persistent = DB::table('persistent_attendance_links')->where('token', $token)->first();
        $link = $persistent
            ? $this->dailyLinkFor($persistent)
            : DB::table('attendance_links')->where('token', $token)->firstOrFail();
        $timezone = 'America/Mexico_City';
        $current = now($timezone);
        abort_unless($link->played_on === $current->toDateString(), 410, 'Este enlace corresponde a otro día.');
        abort_unless(
            $current->greaterThanOrEqualTo(Carbon::parse($link->opens_at, $timezone))
                && $current->lessThan(Carbon::parse($link->closes_at, $timezone)),
            403,
            'La votación está cerrada.',
        );

        if (! $request->has('hours')) {
            $request->merge(['hours' => []]);
        }
        $validated = $request->validate([
            'player_id' => ['required', 'string', 'max:40', Rule::exists('game_players', 'id')->where('active', true)],
            'hours' => ['present', 'array', 'max:4'],
            'hours.*' => ['required', 'integer', Rule::in(self::HOURS)],
        ]);
        $player = DB::table('game_players')->where('id', $validated['player_id'])->where('active', true)->first();
        abort_unless($player && ($link->roster_id === null || $player->roster_id === $link->roster_id), 422, 'Selecciona un jugador de este roster.');
        $existingVote = DB::table('daily_attendance_votes')->where('player_id', $player->id)->where('played_on', $link->played_on)->first();
        $hours = array_values(array_unique(array_map('intval', $validated['hours'])));
        $allowedHours = json_decode((string) $link->available_hours, true) ?: self::HOURS;
        abort_unless(array_diff($hours, $allowedHours) === [], 422, 'Elige solo horarios disponibles en este enlace.');
        $attendanceStatuses = json_decode((string) ($existingVote?->attendance_statuses ?? ''), true) ?: [];
        $attendanceStatuses = array_intersect_key($attendanceStatuses, array_flip(array_map('strval', $hours)));

        DB::table('daily_attendance_votes')->updateOrInsert(
            ['player_id' => $player->id, 'played_on' => $link->played_on],
            [
                'roster_id' => $player->roster_id,
                'hours' => json_encode($hours, JSON_THROW_ON_ERROR),
                'attendance_statuses' => $attendanceStatuses === [] ? null : json_encode($attendanceStatuses, JSON_THROW_ON_ERROR),
                'attendance_link_id' => $link->id,
                'submitted_at' => now(),
                'updated_at' => now(),
                'created_at' => $existingVote?->created_at ?? now(),
            ],
        );

        return back()->with('attendance_success', 'Tu asistencia quedó registrada.');
    }

    /** Resolve a permanent URL to today's dated record, preserving the daily vote history. */
    private function dailyLinkFor(object $persistent): object
    {
        $timezone = 'America/Mexico_City';
        $today = now($timezone)->toDateString();
        $activeHours = json_decode((string) DB::table('game_settings')->where('id', 1)->value('active_hours'), true);
        $activeHours = is_array($activeHours) ? $activeHours : [true, true, true, true];
        $activeHours = array_slice(array_pad($activeHours, 4, false), 0, 4);
        $enabledIndexes = collect($activeHours)->filter(static fn (mixed $enabled): bool => (bool) $enabled)->keys();
        $firstHourIndex = $enabledIndexes->first() ?? 0;
        $availableHours = $enabledIndexes->map(static fn (int $index): int => $index + 7)->values()->all();
        if ($availableHours === []) $availableHours = self::HOURS;

        $opensAt = Carbon::parse($today.' 06:00:00', $timezone);
        $closesAt = Carbon::parse($today.' '.(18 + (int) $firstHourIndex).':00:00', $timezone);
        $daily = DB::table('attendance_links')->where('played_on', $today)->where('scope_key', $persistent->scope_key)->first();
        $values = [
            'token' => $daily?->token ?? Str::random(64),
            'roster_id' => $persistent->roster_id,
            'available_hours' => json_encode($availableHours, JSON_THROW_ON_ERROR),
            'opens_at' => $opensAt,
            'closes_at' => $closesAt,
            'created_by' => $daily?->created_by ?? $persistent->created_by,
            'updated_at' => now(),
        ];
        if ($daily) {
            DB::table('attendance_links')->where('id', $daily->id)->update($values);
        } else {
            DB::table('attendance_links')->insertOrIgnore([
                'played_on' => $today,
                'scope_key' => $persistent->scope_key,
                'created_at' => now(),
            ] + $values);
        }

        return DB::table('attendance_links')->where('played_on', $today)->where('scope_key', $persistent->scope_key)->firstOrFail();
    }

    public function updateAvailability(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'hours' => ['present', 'array', 'max:4'],
            'hours.*' => ['required', 'integer', Rule::in(self::HOURS)],
        ]);
        $playerId = $request->user()->player_id;
        abort_unless($request->user()->isPlayer() && $playerId, 403, 'Tu cuenta no está vinculada a un jugador.');
        abort_unless(DB::table('game_players')->where('id', $playerId)->where('active', true)->exists(), 403, 'Tu jugador no está activo.');

        DB::transaction(function () use ($validated, $playerId): void {
            DB::table('player_availabilities')->where('player_id', $playerId)->delete();
            $now = now();
            $rows = array_map(
                static fn (int $hour): array => ['player_id' => $playerId, 'hour' => $hour, 'created_at' => $now, 'updated_at' => $now],
                array_values(array_unique($validated['hours'])),
            );
            if ($rows !== []) {
                DB::table('player_availabilities')->insert($rows);
            }
        });

        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }

    public function submitKills(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'roster_id' => ['required', 'string', 'exists:rosters,id'],
            'hour' => ['required', 'integer', Rule::in(self::HOURS)],
            'room' => ['required', 'integer', Rule::in([1, 2])],
            'kills' => ['required', 'integer', 'between:0,100'],
        ]);
        abort_if($validated['date'] > now('America/Bogota')->toDateString(), 422, 'No puedes reportar bajas para una fecha futura.');
        $playerId = $request->user()->player_id;
        abort_unless($request->user()->isPlayer() && $playerId, 403, 'Tu cuenta no está vinculada a un jugador.');
        $player = DB::table('game_players')->where('id', $playerId)->where('active', true)->first(['id', 'roster_id']);
        abort_unless($player, 403, 'Tu jugador no está activo.');

        $rosterName = DB::table('rosters')->where('id', $player->roster_id)->value('name');
        $capturePeriod = Carbon::parse($validated['date'], 'America/Bogota')->startOfWeek(Carbon::MONDAY);
        $closure = DB::table('month_closures')->where('year', $capturePeriod->year)->where('month', $capturePeriod->month)
            ->where(fn ($query) => $query->where('roster_id', $player->roster_id)->orWhere('roster_name', $rosterName))
            ->first(['is_open']);
        abort_if($closure && ! $closure->is_open, 422, 'El mes de esa partida está cerrado; solicita una corrección a tu manager.');

        $captureExists = DB::table('game_captures')
            ->join('game_days', 'game_days.id', '=', 'game_captures.game_day_id')
            ->where('game_days.played_on', $validated['date'])
            ->where('game_days.roster_id', DB::table('game_players')->where('id', $playerId)->value('roster_id'))
            ->where('game_captures.hour', $validated['hour'])
            ->where('game_captures.room', $validated['room'])
            ->exists();
        $slotIsSaved = DB::table('player_kill_reports')->where([
            'player_id' => $playerId,
            'played_on' => $validated['date'],
            'hour' => $validated['hour'],
            'room' => $validated['room'],
        ])->exists();
        abort_if($captureExists && ! $slotIsSaved, 422, 'La captura de esa sala ya fue cerrada; solicita una corrección a tu manager.');

        $report = DB::table('player_kill_reports')->where([
            'player_id' => $playerId,
            'played_on' => $validated['date'],
            'hour' => $validated['hour'],
            'room' => $validated['room'],
        ])->first();
        if ($report && $report->status !== 'pending') {
            abort(422, 'Ese reporte ya fue confirmado; solicita una corrección a tu manager.');
        }
        DB::table('player_kill_reports')->updateOrInsert(
            ['player_id' => $playerId, 'played_on' => $validated['date'], 'hour' => $validated['hour'], 'room' => $validated['room']],
            ['kills' => $validated['kills'], 'status' => 'pending', 'official_kills' => null, 'confirmed_by' => null, 'confirmed_at' => null, 'updated_at' => now(), 'created_at' => now()],
        );

        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }

    public function submitKillBatch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'kills' => ['required', 'array'],
            'kills.*' => ['required', 'array'],
            'kills.*.1' => ['required', 'integer', 'between:0,100'],
            'kills.*.2' => ['required', 'integer', 'between:0,100'],
            'positions' => ['sometimes', 'array'],
            'positions.*' => ['required', 'array'],
            'positions.*.1' => ['nullable', 'integer', 'between:1,25'],
            'positions.*.2' => ['nullable', 'integer', 'between:1,25'],
            'support_rosters' => ['sometimes', 'array'],
            'support_rosters.*' => ['required', 'array'],
            'support_rosters.*.*' => ['required', 'string', 'exists:rosters,id'],
        ]);
        abort_if($validated['date'] > now('America/Bogota')->toDateString(), 422, 'No puedes reportar kills para una fecha futura.');
        $playerId = $request->user()->player_id;
        abort_unless($request->user()->isPlayer() && $playerId, 403, 'Tu cuenta no está vinculada a un jugador.');
        $player = DB::table('game_players')->where('id', $playerId)->where('active', true)->first(['id', 'roster_id']);
        abort_unless($player && $player->roster_id, 403, 'Tu jugador no está activo o no tiene roster.');

        $settings = DB::table('game_settings')->where('id', 1)->first(['active_hours']);
        $activeHours = json_decode((string) ($settings->active_hours ?? ''), true);
        $activeHours = is_array($activeHours) && count($activeHours) === 4 ? array_values($activeHours) : [true, true, true, true];
        $hours = array_values(array_filter(self::HOURS, static fn (int $hour, int $index): bool => (bool) $activeHours[$index], ARRAY_FILTER_USE_BOTH));
        foreach ($validated['kills'] as $hour => $_rooms) {
            abort_unless(in_array((int) $hour, $hours, true), 422, 'El formulario incluye un horario desactivado.');
        }
        foreach ($hours as $hour) {
            abort_unless(isset($validated['kills'][$hour][1], $validated['kills'][$hour][2]), 422, 'Completa todas las salas del día; las vacías deben enviarse como 0.');
        }

        $period = Carbon::parse($validated['date'], 'America/Bogota')->startOfWeek(Carbon::MONDAY);
        $targetRosters = [];
        foreach ($validated['support_rosters'] ?? [] as $hour => $rooms) {
            abort_unless(in_array((int) $hour, $hours, true), 422, 'El formulario incluye un horario de apoyo desactivado.');
            foreach ($rooms as $room => $targetRosterId) {
                abort_unless(in_array((int) $room, [1, 2], true), 422, 'La sala de apoyo no es válida.');
                abort_if($targetRosterId === $player->roster_id, 422, 'El roster de apoyo debe ser distinto al roster propio.');
                $targetRosters["{$hour}|{$room}"] = $targetRosterId;
            }
        }

        $created = 0;
        $updated = 0;
        DB::transaction(function () use ($validated, $player, $hours, $targetRosters, $period, &$created, &$updated): void {
            foreach ($hours as $hour) {
                foreach ([1, 2] as $room) {
                    $targetRosterId = $targetRosters["{$hour}|{$room}"] ?? $player->roster_id;
                    $rosterName = DB::table('rosters')->where('id', $targetRosterId)->value('name');
                    $closure = DB::table('month_closures')->where('year', $period->year)->where('month', $period->month)
                        ->where(fn ($query) => $query->where('roster_id', $targetRosterId)->orWhere('roster_name', $rosterName))
                        ->first(['is_open']);
                    abort_if($closure && ! $closure->is_open, 422, 'El mes de esa partida está cerrado para el roster seleccionado.');

                    $keys = ['player_id' => $player->id, 'played_on' => $validated['date'], 'hour' => $hour, 'room' => $room];
                    $existing = DB::table('player_kill_reports')->where($keys)->lockForUpdate()->first();
                    $kills = (int) $validated['kills'][$hour][$room];
                    $placement = data_get($validated, "positions.{$hour}.{$room}");
                    if ($existing) {
                        if ($existing->status === 'pending') {
                            DB::table('player_kill_reports')->where('id', $existing->id)->update(['roster_id' => $targetRosterId, 'kills' => $kills, 'placement' => $placement, 'updated_at' => now()]);
                            $updated++;
                        }
                        continue;
                    }
                    $alreadyCaptured = DB::table('game_days')->join('game_captures', 'game_captures.game_day_id', '=', 'game_days.id')
                        ->where('game_days.roster_id', $targetRosterId)->where('game_days.played_on', $validated['date'])
                        ->where('game_captures.hour', $hour)->where('game_captures.room', $room)->exists();
                    if ($alreadyCaptured) continue;
                    DB::table('player_kill_reports')->insert($keys + [
                        'roster_id' => $targetRosterId, 'kills' => $kills, 'placement' => $placement, 'status' => 'pending', 'official_kills' => null, 'confirmed_by' => null,
                        'confirmed_at' => null, 'created_at' => now(), 'updated_at' => now(),
                    ]);
                    $created++;
                }
            }
        });

        return response()->json(['ok' => true, 'created' => $created, 'updated' => $updated, 'csrf' => csrf_token()]);
    }

    public function confirmCapture(Request $request): JsonResponse
    {
        abort_unless($request->user()->isManager() || $request->user()->isAdmin(), 403);
        $validated = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'hour' => ['required', 'integer', Rule::in(self::HOURS)],
            'room' => ['required', 'integer', Rule::in([1, 2])],
            'kills' => ['required', 'array'],
            'kills.*' => ['required', 'integer', 'between:0,100'],
        ]);

        $updated = 0;
        foreach ($validated['kills'] as $playerId => $officialKills) {
            abort_unless(DB::table('game_players')->where('id', $playerId)->exists(), 422, 'Jugador inválido.');
            $updated += DB::table('player_kill_reports')
                ->where('player_id', $playerId)
                ->where('played_on', $validated['date'])
                ->where('hour', $validated['hour'])
                ->where('room', $validated['room'])
                ->where('status', 'pending')
                ->where(function ($query) use ($validated): void {
                    $query->where('roster_id', $validated['roster_id'])
                        ->orWhere(function ($query) use ($validated): void {
                            $query->whereNull('roster_id')->whereExists(function ($subquery) use ($validated): void {
                                $subquery->selectRaw('1')->from('game_players')
                                    ->whereColumn('game_players.id', 'player_kill_reports.player_id')
                                    ->where('game_players.roster_id', $validated['roster_id']);
                            });
                        });
                })
                ->update([
                    'status' => DB::raw('CASE WHEN kills = '.(int) $officialKills.' THEN \'confirmed\' ELSE \'adjusted\' END'),
                    'official_kills' => $officialKills,
                    'confirmed_by' => $request->user()->id,
                    'confirmed_at' => now(),
                    'updated_at' => now(),
                ]);
        }

        return response()->json(['ok' => true, 'updated' => $updated, 'csrf' => csrf_token()]);
    }

    public function confirmPlayerReport(Request $request): JsonResponse
    {
        abort_unless($request->user()->isManager() || $request->user()->isAdmin(), 403);
        $validated = $request->validate([
            'report_id' => ['required', 'integer', 'exists:player_kill_reports,id'],
            'kills' => ['required', 'integer', 'between:0,100'],
        ]);

        DB::transaction(function () use ($request, $validated): void {
            $report = DB::table('player_kill_reports')->where('id', $validated['report_id'])->lockForUpdate()->first();
            abort_unless($report && $report->status === 'pending', 422, 'El reporte ya fue revisado o no está disponible.');
            $player = DB::table('game_players')->where('id', $report->player_id)->where('active', true)->first(['id', 'roster_id']);
            abort_unless($player && $player->roster_id, 422, 'El jugador no tiene un roster activo relacionado.');

            $targetRosterId = $report->roster_id ?: $player->roster_id;
            $rosterName = DB::table('rosters')->where('id', $targetRosterId)->value('name');
            $period = Carbon::parse($report->played_on, 'America/Bogota')->startOfWeek(Carbon::MONDAY);
            $closure = DB::table('month_closures')->where('year', $period->year)->where('month', $period->month)
                ->where(fn ($query) => $query->where('roster_id', $targetRosterId)->orWhere('roster_name', $rosterName))
                ->first(['is_open']);
            abort_if($closure && ! $closure->is_open, 422, 'El mes de esa partida está cerrado; ábrelo antes de aplicar el reporte.');

            $now = now();
            DB::table('game_days')->insertOrIgnore(['roster_id' => $targetRosterId, 'played_on' => $report->played_on, 'created_at' => $now, 'updated_at' => $now]);
            $dayId = DB::table('game_days')->where('roster_id', $targetRosterId)->where('played_on', $report->played_on)->value('id');
            if ($targetRosterId !== $player->roster_id) {
                DB::table('game_day_support_players')->insertOrIgnore(['game_day_id' => $dayId, 'player_id' => $player->id]);
            }
            DB::table('game_captures')->insertOrIgnore(['game_day_id' => $dayId, 'hour' => $report->hour, 'room' => $report->room, 'placement' => $report->placement, 'created_at' => $now, 'updated_at' => $now]);
            $captureId = DB::table('game_captures')->where('game_day_id', $dayId)->where('hour', $report->hour)->where('room', $report->room)->value('id');
            if ($report->placement !== null) DB::table('game_captures')->where('id', $captureId)->update(['placement' => $report->placement, 'updated_at' => $now]);
            DB::table('game_capture_players')->updateOrInsert(
                ['game_capture_id' => $captureId, 'player_id' => $player->id],
                ['kills' => $validated['kills']],
            );
            DB::table('player_kill_reports')->where('id', $report->id)->update([
                'status' => (int) $report->kills === (int) $validated['kills'] ? 'confirmed' : 'adjusted',
                'official_kills' => $validated['kills'],
                'confirmed_by' => $request->user()->id,
                'confirmed_at' => $now,
                'updated_at' => $now,
            ]);
        });

        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }
}
