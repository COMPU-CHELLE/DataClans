<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('game_settings', function (Blueprint $table): void {
            $table->unsignedTinyInteger('id')->primary();
            $table->unsignedSmallInteger('capture_year');
            $table->unsignedTinyInteger('capture_month');
            $table->decimal('kill_points', 8, 2)->default(1);
            $table->timestamps();
        });

        Schema::create('position_scores', function (Blueprint $table): void {
            $table->unsignedTinyInteger('placement')->primary();
            $table->decimal('points', 8, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('game_slots', function (Blueprint $table): void {
            $table->unsignedTinyInteger('hour');
            $table->unsignedTinyInteger('room');
            $table->string('label', 40);
            $table->decimal('kill_points', 8, 2)->default(1);
            $table->timestamps();

            $table->primary(['hour', 'room']);
        });

        $configuration = $this->legacyConfiguration();
        $now = now();
        DB::table('game_settings')->insert([
            'id' => 1,
            'capture_year' => $configuration['y'],
            'capture_month' => $configuration['m'],
            'kill_points' => $configuration['vk'],
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        foreach ($configuration['pos'] as $index => $points) {
            DB::table('position_scores')->insert([
                'placement' => $index + 1,
                'points' => $points,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        foreach ([7, 8, 9, 10] as $hour) {
            foreach ([1, 2] as $room) {
                DB::table('game_slots')->insert([
                    'hour' => $hour,
                    'room' => $room,
                    'label' => sprintf('%d:00 p. m. - S%d', $hour, $room),
                    'kill_points' => (float) ($configuration['slotKills'][($hour - 7) * 2 + $room - 1] ?? $configuration['vk']),
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('game_slots');
        Schema::dropIfExists('position_scores');
        Schema::dropIfExists('game_settings');
    }

    /** @return array{y: int, m: int, vk: float, pos: array<int, float>, slotKills: array<int, float>} */
    private function legacyConfiguration(): array
    {
        $record = DB::table('game_states')->where('id', 1)->value('state');
        $state = is_string($record) ? json_decode($record, true) : [];
        $configuration = is_array($state) && is_array($state['cfg'] ?? null) ? $state['cfg'] : [];
        $positions = array_slice($configuration['pos'] ?? [], 0, 25);
        $slotKills = array_slice($configuration['slotKills'] ?? [], 0, 8);
        $killPoints = max(0, (float) ($configuration['vk'] ?? 1));

        return [
            'y' => max(2000, min(2100, (int) ($configuration['y'] ?? 2026))),
            'm' => max(1, min(12, (int) ($configuration['m'] ?? 1))),
            'vk' => $killPoints,
            'pos' => array_map(static fn (int $index): float => max(0, (float) ($positions[$index] ?? ($index < 4 ? [10, 7, 4, 2][$index] : 1))), range(0, 24)),
            'slotKills' => array_map(static fn (int $index): float => max(0, (float) ($slotKills[$index] ?? $killPoints)), range(0, 7)),
        ];
    }
};
