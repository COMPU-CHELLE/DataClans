<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('rosters')) {
            Schema::create('rosters', function (Blueprint $table): void {
            $table->string('id', 40)->primary();
            $table->string('name', 120)->unique();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            });
        }

        Schema::create('game_players', function (Blueprint $table): void {
            $table->string('id', 40)->primary();
            $table->string('roster_id', 40)->nullable();
            $table->string('name', 120);
            $table->json('aliases')->nullable();
            $table->boolean('active')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
            $table->index(['roster_id', 'active']);
        });

        Schema::create('game_days', function (Blueprint $table): void {
            $table->id();
            $table->string('roster_id', 40);
            $table->date('played_on');
            $table->timestamps();

            $table->foreign('roster_id')->references('id')->on('rosters')->cascadeOnDelete();
            $table->unique(['roster_id', 'played_on']);
        });

        Schema::create('game_day_support_players', function (Blueprint $table): void {
            $table->foreignId('game_day_id')->constrained()->cascadeOnDelete();
            $table->string('player_id', 40);
            $table->foreign('player_id')->references('id')->on('game_players')->cascadeOnDelete();
            $table->primary(['game_day_id', 'player_id']);
        });

        Schema::create('game_captures', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_day_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('hour');
            $table->unsignedTinyInteger('room');
            $table->unsignedSmallInteger('placement')->nullable();
            $table->timestamps();

            $table->unique(['game_day_id', 'hour', 'room']);
        });

        Schema::create('game_capture_players', function (Blueprint $table): void {
            $table->foreignId('game_capture_id')->constrained()->cascadeOnDelete();
            $table->string('player_id', 40);
            $table->unsignedSmallInteger('kills')->nullable();
            $table->foreign('player_id')->references('id')->on('game_players')->cascadeOnDelete();
            $table->primary(['game_capture_id', 'player_id']);
        });

        Schema::create('archived_roster_stats', function (Blueprint $table): void {
            $table->id();
            $table->unsignedSmallInteger('year');
            $table->unsignedTinyInteger('month');
            $table->unsignedTinyInteger('week');
            $table->date('played_on');
            $table->string('roster_name', 120);
            $table->unsignedSmallInteger('matches')->default(0);
            $table->unsignedInteger('kills')->default(0);
            $table->decimal('kill_points', 10, 2)->default(0);
            $table->decimal('placement_points', 10, 2)->default(0);
            $table->decimal('points', 10, 2)->default(0);
            $table->json('top_counts');
            $table->json('hour_points');
            $table->timestamps();

            $table->unique(['played_on', 'roster_name']);
            $table->index(['year', 'month', 'roster_name']);
        });

        Schema::create('archived_player_stats', function (Blueprint $table): void {
            $table->id();
            $table->unsignedSmallInteger('year');
            $table->unsignedTinyInteger('month');
            $table->unsignedTinyInteger('week');
            $table->date('played_on');
            $table->string('roster_name', 120);
            $table->string('player_name', 120);
            $table->json('aliases')->nullable();
            $table->string('original_roster', 120)->nullable();
            $table->unsignedSmallInteger('kills')->default(0);
            $table->unsignedSmallInteger('matches')->default(0);
            $table->unsignedSmallInteger('tops')->default(0);
            $table->decimal('points', 10, 2)->default(0);
            $table->boolean('is_support')->default(false);
            $table->timestamps();

            $table->unique(['played_on', 'roster_name', 'player_name'], 'archived_player_day_unique');
            $table->index(['year', 'month', 'roster_name']);
            $table->index(['year', 'month', 'player_name']);
        });

        Schema::create('banner_templates', function (Blueprint $table): void {
            $table->string('kind', 20)->primary();
            $table->longText('image_data')->nullable();
            $table->timestamps();
        });

        $this->backfillLegacyRows();
    }

    public function down(): void
    {
        Schema::dropIfExists('banner_templates');
        Schema::dropIfExists('archived_player_stats');
        Schema::dropIfExists('archived_roster_stats');
        Schema::dropIfExists('game_capture_players');
        Schema::dropIfExists('game_captures');
        Schema::dropIfExists('game_day_support_players');
        Schema::dropIfExists('game_days');
        Schema::dropIfExists('game_players');
        Schema::dropIfExists('rosters');
    }

    private function backfillLegacyRows(): void
    {
        foreach (DB::table('game_states')->orderBy('id')->get() as $record) {
            $state = $this->decode($record->state);
            $history = $this->decode($record->history);
            $banners = $this->decode($record->banners);
            $rosterIds = [];

            foreach (($state['R'] ?? []) as $index => $roster) {
                if (empty($roster['id'])) {
                    continue;
                }
                $rosterIds[$roster['id']] = true;
                DB::table('rosters')->insertOrIgnore([
                    'id' => $roster['id'],
                    'name' => mb_substr((string) ($roster['n'] ?? 'Roster'), 0, 120),
                    'sort_order' => $index,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $playerIds = [];
            foreach (($state['J'] ?? []) as $index => $player) {
                if (empty($player['id'])) {
                    continue;
                }
                $playerIds[$player['id']] = true;
                $aliases = array_values(array_filter(array_map('trim', explode(',', (string) ($player['g'] ?? '')))));
                DB::table('game_players')->insertOrIgnore([
                    'id' => $player['id'],
                    'roster_id' => isset($rosterIds[$player['r'] ?? '']) ? $player['r'] : null,
                    'name' => mb_substr((string) ($player['n'] ?? 'Jugador'), 0, 120),
                    'aliases' => json_encode($aliases, JSON_THROW_ON_ERROR),
                    'active' => (bool) ($player['e'] ?? true),
                    'sort_order' => $index,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            foreach (($state['C'] ?? []) as $rosterId => $dates) {
                if (! isset($rosterIds[$rosterId]) || ! is_array($dates)) {
                    continue;
                }
                foreach ($dates as $date => $day) {
                    if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $date) || ! is_array($day)) {
                        continue;
                    }
                    $dayId = DB::table('game_days')->insertGetId([
                        'roster_id' => $rosterId,
                        'played_on' => $date,
                        'created_at' => now(),
                        'updated_at' => now(),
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
                        if (! preg_match('/^(\d{1,2})S([12])$/', (string) $slot, $match) || ! is_array($capture)) {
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
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                        foreach ($kills as $playerId => $value) {
                            if (! isset($playerIds[$playerId])) {
                                continue;
                            }
                            DB::table('game_capture_players')->insertOrIgnore([
                                'game_capture_id' => $captureId,
                                'player_id' => $playerId,
                                'kills' => is_numeric($value) ? (int) $value : null,
                            ]);
                        }
                    }
                }
            }

            foreach (($history['R'] ?? []) as $row) {
                $this->insertArchivedRoster($row);
            }
            foreach (($history['P'] ?? []) as $row) {
                $this->insertArchivedPlayer($row);
            }
            foreach (['rank', 'killers'] as $kind) {
                if (! empty($banners[$kind])) {
                    DB::table('banner_templates')->insertOrIgnore([
                        'kind' => $kind,
                        'image_data' => $banners[$kind],
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }
        }
    }

    private function insertArchivedRoster(array $row): void
    {
        if (! isset($row['f'], $row['r'])) {
            return;
        }
        DB::table('archived_roster_stats')->insertOrIgnore([
            'year' => (int) ($row['y'] ?? 0),
            'month' => (int) ($row['m'] ?? 1),
            'week' => (int) ($row['w'] ?? 0),
            'played_on' => $row['f'],
            'roster_name' => mb_substr((string) $row['r'], 0, 120),
            'matches' => (int) ($row['part'] ?? 0),
            'kills' => (int) ($row['k'] ?? 0),
            'kill_points' => (float) ($row['pk'] ?? 0),
            'placement_points' => (float) ($row['pp'] ?? 0),
            'points' => (float) ($row['pts'] ?? 0),
            'top_counts' => json_encode($row['t'] ?? [0, 0, 0, 0], JSON_THROW_ON_ERROR),
            'hour_points' => json_encode($row['h'] ?? [], JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function insertArchivedPlayer(array $row): void
    {
        if (! isset($row['f'], $row['r'], $row['j'])) {
            return;
        }
        $aliases = array_values(array_filter(array_map('trim', explode(',', (string) ($row['g'] ?? '')))));
        DB::table('archived_player_stats')->insertOrIgnore([
            'year' => (int) ($row['y'] ?? 0),
            'month' => (int) ($row['m'] ?? 1),
            'week' => (int) ($row['w'] ?? 0),
            'played_on' => $row['f'],
            'roster_name' => mb_substr((string) $row['r'], 0, 120),
            'player_name' => mb_substr((string) $row['j'], 0, 120),
            'aliases' => json_encode($aliases, JSON_THROW_ON_ERROR),
            'original_roster' => isset($row['o']) ? mb_substr((string) $row['o'], 0, 120) : null,
            'kills' => (int) ($row['k'] ?? 0),
            'matches' => (int) ($row['pa'] ?? 0),
            'tops' => (int) ($row['t'] ?? 0),
            'points' => (float) ($row['pts'] ?? 0),
            'is_support' => (bool) ($row['ap'] ?? false),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function decode(mixed $value): array
    {
        if (is_array($value)) {
            return $value;
        }

        $decoded = json_decode((string) $value, true);

        return is_array($decoded) ? $decoded : [];
    }
};
