<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;

class MobileManagerController extends Controller
{
    public function createRoster(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:120']]);
        $id = Str::lower(Str::random(12));
        DB::table('rosters')->insert(['id' => $id, 'name' => trim($data['name']), 'sort_order' => (int) DB::table('rosters')->max('sort_order') + 1, 'created_at' => now(), 'updated_at' => now()]);
        return response()->json(['roster' => DB::table('rosters')->where('id', $id)->first()]);
    }

    public function updateRoster(Request $request, string $roster): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:120']]);
        abort_unless(DB::table('rosters')->where('id', $roster)->exists(), 404, 'Roster no encontrado.');
        DB::table('rosters')->where('id', $roster)->update(['name' => trim($data['name']), 'updated_at' => now()]);
        return response()->json(['roster' => DB::table('rosters')->where('id', $roster)->first()]);
    }

    public function createPlayer(Request $request): JsonResponse
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:120'], 'game_name' => ['nullable', 'string', 'max:120'], 'roster_id' => ['nullable', 'string', 'exists:rosters,id'], 'uid' => ['nullable', 'string', 'max:40'], 'whatsapp_number' => ['nullable', 'string', 'max:30']]);
        $id = Str::lower(Str::random(12));
        DB::table('game_players')->insert(['id' => $id, 'name' => trim($data['name']), 'game_name' => $data['game_name'] ?? null, 'roster_id' => $data['roster_id'] ?? null, 'uid' => $data['uid'] ?? null, 'whatsapp_number' => $data['whatsapp_number'] ?? null, 'active' => true, 'sort_order' => 0, 'created_at' => now(), 'updated_at' => now()]);
        return response()->json(['player' => DB::table('game_players')->where('id', $id)->first()]);
    }

    public function updatePlayer(Request $request, string $player): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'game_name' => ['nullable', 'string', 'max:120'],
            'roster_id' => ['nullable', 'string', 'exists:rosters,id'],
            'uid' => ['nullable', 'string', 'max:40'],
            'whatsapp_number' => ['nullable', 'string', 'max:30'],
            'active' => ['sometimes', 'boolean'],
        ]);
        abort_unless(DB::table('game_players')->where('id', $player)->exists(), 404, 'Jugador no encontrado.');
        DB::table('game_players')->where('id', $player)->update([
            'name' => trim($data['name']),
            'game_name' => $data['game_name'] ?? null,
            'roster_id' => $data['roster_id'] ?? null,
            'uid' => $data['uid'] ?? null,
            'whatsapp_number' => $data['whatsapp_number'] ?? null,
            'active' => array_key_exists('active', $data) ? (bool) $data['active'] : DB::table('game_players')->where('id', $player)->value('active'),
            'updated_at' => now(),
        ]);
        return response()->json(['player' => DB::table('game_players')->where('id', $player)->first()]);
    }

    public function updateSheet(Request $request): JsonResponse
    {
        $data = $request->validate([
            'roster_id' => ['required', 'string', 'exists:rosters,id'],
            'played_on' => ['required', 'date_format:Y-m-d'],
            'slots' => ['required', 'array'],
            'slots.*.position' => ['nullable', 'integer', 'between:1,99'],
            'slots.*.kills' => ['sometimes', 'array'],
            'slots.*.kills.*' => ['nullable', 'integer', 'between:0,200'],
        ]);
        $rosterId = $data['roster_id'];
        $date = $data['played_on'];
        $allowed = array_fill_keys(DB::table('game_players')->where('active', true)->pluck('id')->all(), true);

        DB::transaction(function () use ($data, $rosterId, $date, $allowed): void {
            DB::table('game_days')->insertOrIgnore(['roster_id' => $rosterId, 'played_on' => $date, 'created_at' => now(), 'updated_at' => now()]);
            $dayId = DB::table('game_days')->where('roster_id', $rosterId)->where('played_on', $date)->value('id');
            foreach ($data['slots'] as $slot => $entry) {
                if (! preg_match('/^(7|8|9|10)S([12])$/', (string) $slot, $matches)) abort(422, 'Sala inválida.');
                $hour = (int) $matches[1]; $room = (int) $matches[2]; $kills = [];
                foreach (($entry['kills'] ?? []) as $playerId => $value) {
                    if (isset($allowed[$playerId]) && $value !== null && $value !== '') $kills[$playerId] = (int) $value;
                }
                $position = $entry['position'] ?? null;
                $capture = DB::table('game_captures')->where('game_day_id', $dayId)->where('hour', $hour)->where('room', $room)->first();
                if ($position === null && $kills === []) {
                    if ($capture) DB::table('game_captures')->where('id', $capture->id)->delete();
                    continue;
                }
                if ($capture) { DB::table('game_captures')->where('id', $capture->id)->update(['placement' => $position, 'updated_at' => now()]); $captureId = $capture->id; }
                else { $captureId = DB::table('game_captures')->insertGetId(['game_day_id' => $dayId, 'hour' => $hour, 'room' => $room, 'placement' => $position, 'created_at' => now(), 'updated_at' => now()]); }
                DB::table('game_capture_players')->where('game_capture_id', $captureId)->delete();
                foreach ($kills as $playerId => $value) DB::table('game_capture_players')->insert(['game_capture_id' => $captureId, 'player_id' => $playerId, 'kills' => $value]);
            }
            DB::table('game_days')->where('id', $dayId)->update(['updated_at' => now()]);
        });

        return response()->json(['ok' => true]);
    }
}
