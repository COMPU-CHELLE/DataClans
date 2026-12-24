<?php

namespace Database\Seeders;

use App\Models\GameState;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Carga en la base los datos del Excel Mythic_Shadows_Control.xlsm:
 * CONFIG (puntos), ROSTER, BD_JUGADORES y las capturas pendientes de CIERRE_MES.
 *
 *   php artisan db:seed --class=MythicExcelSeeder
 *
 * Es seguro repetirlo: actualiza por id y reemplaza las capturas de cada roster y fecha.
 */
class MythicExcelSeeder extends Seeder
{
    public function run(): void
    {
        $data = json_decode(file_get_contents(database_path('seeders/data/mythic_excel.json')), true, 512, JSON_THROW_ON_ERROR);

        DB::transaction(function () use ($data): void {
            $now = now();
            $s = $data['settings'];

            // CONFIGURACION
            DB::table('game_settings')->upsert(
                [['id' => 1, 'capture_year' => $s['year'], 'capture_month' => $s['month'], 'kill_points' => $s['kill_points'], 'created_at' => $now, 'updated_at' => $now]],
                ['id'],
                ['capture_year', 'capture_month', 'kill_points', 'updated_at'],
            );
            DB::table('position_scores')->upsert(
                collect($s['positions'])->map(fn ($points, $i): array => ['placement' => $i + 1, 'points' => $points ?? 0, 'created_at' => $now, 'updated_at' => $now])->all(),
                ['placement'],
                ['points', 'updated_at'],
            );
            $slotRows = [];
            foreach ([7, 8, 9, 10] as $h => $hour) {
                foreach ([1, 2] as $r => $room) {
                    $slotRows[] = ['hour' => $hour, 'room' => $room, 'label' => sprintf('%d:00 p. m. - S%d', $hour, $room), 'kill_points' => $s['slot_kills'][$h * 2 + $r], 'created_at' => $now, 'updated_at' => $now];
                }
            }
            DB::table('game_slots')->upsert($slotRows, ['hour', 'room'], ['label', 'kill_points', 'updated_at']);

            // ROSTER
            $rosterColors = [
                'Beta' => '#2f6bff', 'Sigma' => '#ff2d3d', 'Xi' => '#ff4fa0', 'Alpha' => '#19d3da',
                'Delta' => '#22d36b', 'Kappa' => '#ff9f1c', 'Princess' => '#ff4fd8', 'Whiskey' => '#ffd84a',
                'Tango' => '#7dd3fc', 'Charlie' => '#c084fc', 'Queens' => '#f472b6',
            ];
            $rosterPalette = array_values($rosterColors);
            DB::table('rosters')->upsert(
                collect($data['rosters'])->map(fn (array $r): array => [
                    'id' => $r['id'], 'name' => $r['name'], 'color' => $rosterColors[$r['name']] ?? $rosterPalette[$r['sort'] % count($rosterPalette)],
                    'sort_order' => $r['sort'], 'created_at' => $now, 'updated_at' => $now,
                ])->all(),
                ['id'],
                ['name', 'sort_order', 'updated_at'],
            );

            // JUGADORES (el uid y la cuenta se completan al registrarse con el enlace de invitación)
            DB::table('game_players')->upsert(
                collect($data['players'])->map(fn (array $p): array => [
                    'id' => $p['id'], 'roster_id' => $p['roster_id'], 'name' => $p['name'], 'game_name' => $p['game_name'],
                    'aliases' => '[]', 'active' => $p['active'], 'sort_order' => $p['sort'], 'created_at' => $now, 'updated_at' => $now,
                ])->all(),
                ['id'],
                ['roster_id', 'name', 'game_name', 'active', 'sort_order', 'updated_at'],
            );

            // DATOS POR ROSTER (capturas del mes pendientes de cerrar)
            foreach ($data['days'] as $day) {
                DB::table('game_days')->where('roster_id', $day['roster_id'])->where('played_on', $day['date'])->delete();
                $dayId = DB::table('game_days')->insertGetId(['roster_id' => $day['roster_id'], 'played_on' => $day['date'], 'created_at' => $now, 'updated_at' => $now]);

                foreach ($day['support'] as $playerId) {
                    DB::table('game_day_support_players')->insertOrIgnore(['game_day_id' => $dayId, 'player_id' => $playerId]);
                }

                foreach ($day['slots'] as $slot => $capture) {
                    preg_match('/^(\d{1,2})S([12])$/', $slot, $m);
                    $captureId = DB::table('game_captures')->insertGetId([
                        'game_day_id' => $dayId, 'hour' => (int) $m[1], 'room' => (int) $m[2],
                        'placement' => $capture['p'], 'created_at' => $now, 'updated_at' => $now,
                    ]);
                    foreach ($capture['k'] as $playerId => $kills) {
                        DB::table('game_capture_players')->insertOrIgnore(['game_capture_id' => $captureId, 'player_id' => $playerId, 'kills' => $kills]);
                    }
                }
            }

            // El panel no vuelve a ofrecer la importación desde el navegador.
            GameState::query()->updateOrCreate(['id' => 1], ['legacy_imported_at' => now()]);
        });

        $this->command?->info('Excel cargado: '.count($data['rosters']).' rosters, '.count($data['players']).' jugadores, '.count($data['days']).' días de captura.');
    }
}
