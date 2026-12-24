<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $this->ensureRecentSchema();
        $this->normalizeAccountNames();
        $this->normalizePlayerIds();
        $this->removeLegacyCopies();
    }

    public function down(): void
    {
        // Data consolidation and ID remapping are intentionally irreversible.
        // Restore the pre-migration SQL backup to roll back this migration.
    }

    private function ensureRecentSchema(): void
    {
        if (! Schema::hasColumn('users', 'two_factor_secret')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->text('two_factor_secret')->nullable();
                $table->text('two_factor_recovery_codes')->nullable();
                $table->timestamp('two_factor_confirmed_at')->nullable();
            });
        }
        if (! Schema::hasColumn('users', 'role')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->string('role', 20)->default('player');
            });
        }
        if (! Schema::hasColumn('users', 'is_active')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->boolean('is_active')->default(true);
            });
        }
        Schema::table('users', function (Blueprint $table): void {
            $table->string('email')->nullable()->change();
        });

        if (Schema::hasTable('rosters') && ! Schema::hasColumn('rosters', 'color')) {
            Schema::table('rosters', function (Blueprint $table): void {
                $table->string('color', 7)->default('#60a5fa');
            });
        }
        if (Schema::hasTable('rosters')) {
            $colors = ['beta' => '#2f6bff', 'sigma' => '#ff2d3d', 'xi' => '#ff4fa0', 'alpha' => '#19d3da', 'delta' => '#22d36b', 'kappa' => '#ff9f1c', 'princess' => '#ff4fd8', 'whiskey' => '#ffd84a', 'tango' => '#7dd3fc', 'charlie' => '#c084fc', 'queens' => '#f472b6'];
            foreach (DB::table('rosters')->orderBy('sort_order')->get(['id', 'name']) as $index => $roster) {
                DB::table('rosters')->where('id', $roster->id)->update(['color' => $colors[mb_strtolower($roster->name)] ?? array_values($colors)[$index % count($colors)]]);
            }
        }

        if (Schema::hasTable('game_players') && ! Schema::hasColumn('game_players', 'whatsapp_number')) {
            Schema::table('game_players', function (Blueprint $table): void {
                $table->string('whatsapp_number', 30)->nullable();
            });
        }
        if (Schema::hasTable('game_players') && ! Schema::hasColumn('game_players', 'uid')) {
            Schema::table('game_players', function (Blueprint $table): void {
                $table->string('uid', 40)->nullable()->unique();
            });
        }
        if (Schema::hasTable('game_players') && ! Schema::hasColumn('game_players', 'game_name')) {
            Schema::table('game_players', function (Blueprint $table): void {
                $table->string('game_name', 120)->nullable();
            });
            foreach (DB::table('game_players')->get(['id', 'aliases']) as $player) {
                $aliases = is_array($player->aliases) ? $player->aliases : json_decode((string) $player->aliases, true);
                $gameName = is_array($aliases) ? collect($aliases)->map(static fn (mixed $alias): string => trim((string) $alias))->first(static fn (string $alias): bool => $alias !== '') : null;
                if ($gameName !== null) {
                    DB::table('game_players')->where('id', $player->id)->update(['game_name' => mb_substr($gameName, 0, 120)]);
                }
            }
        }
        if (Schema::hasTable('game_players') && ! Schema::hasColumn('game_players', 'user_id')) {
            Schema::table('game_players', function (Blueprint $table): void {
                $table->foreignId('user_id')->nullable()->unique()->constrained('users')->nullOnDelete();
            });
        }
        if (Schema::hasTable('game_players') && ! Schema::hasColumn('game_players', 'socials')) {
            Schema::table('game_players', function (Blueprint $table): void {
                $table->json('socials')->nullable();
            });
        }
        if (Schema::hasTable('game_players') && ! Schema::hasColumn('game_players', 'share_socials')) {
            Schema::table('game_players', function (Blueprint $table): void {
                $table->boolean('share_socials')->default(false);
            });
        }

        if (! Schema::hasTable('clan_settings')) {
            Schema::create('clan_settings', function (Blueprint $table): void {
                $table->id();
                $table->string('clan_name', 120)->default('Mythic Shadows');
                $table->string('tag', 40)->nullable();
                $table->longText('logo_data')->nullable();
                $table->string('logo_mime', 40)->nullable();
                $table->string('primary_color', 7)->default('#7c3aed');
                $table->string('accent_color', 7)->default('#06b6d4');
                $table->string('slogan', 180)->nullable();
                $table->boolean('manual_colors')->default(false);
                $table->timestamps();
            });
        } else {
            foreach ([
                'tag' => static fn (Blueprint $table) => $table->string('tag', 40)->nullable(),
                'slogan' => static fn (Blueprint $table) => $table->string('slogan', 180)->nullable(),
                'manual_colors' => static fn (Blueprint $table) => $table->boolean('manual_colors')->default(false),
            ] as $column => $definition) {
                if (! Schema::hasColumn('clan_settings', $column)) {
                    Schema::table('clan_settings', fn (Blueprint $table) => $definition($table));
                }
            }
        }

        if (! Schema::hasTable('invitation_links')) {
            Schema::create('invitation_links', function (Blueprint $table): void {
                $table->id();
                $table->string('token_hash', 64)->unique();
                $table->string('role', 20)->default('player');
                $table->string('roster_id', 40)->nullable();
                $table->unsignedInteger('max_uses')->default(1);
                $table->unsignedInteger('used_count')->default(0);
                $table->timestamp('expires_at')->nullable();
                $table->timestamp('revoked_at')->nullable();
                $table->foreignId('created_by')->constrained('users')->cascadeOnDelete();
                $table->timestamps();
                $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
            });
        }

        if (Schema::hasTable('game_settings') && ! Schema::hasColumn('game_settings', 'active_hours')) {
            Schema::table('game_settings', function (Blueprint $table): void {
                $table->json('active_hours')->nullable();
            });
        }

        if (! Schema::hasTable('player_availabilities')) {
            Schema::create('player_availabilities', function (Blueprint $table): void {
                $table->id();
                $table->string('player_id', 40);
                $table->unsignedTinyInteger('hour');
                $table->timestamps();
                $table->foreign('player_id')->references('id')->on('game_players')->cascadeOnDelete();
                $table->unique(['player_id', 'hour']);
            });
        }

        if (! Schema::hasTable('player_kill_reports')) {
            Schema::create('player_kill_reports', function (Blueprint $table): void {
                $table->id();
                $table->string('player_id', 40);
                $table->date('played_on');
                $table->unsignedTinyInteger('hour');
                $table->unsignedTinyInteger('room');
                $table->unsignedSmallInteger('kills');
                $table->string('status', 20)->default('pending');
                $table->unsignedSmallInteger('official_kills')->nullable();
                $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('confirmed_at')->nullable();
                $table->timestamps();
                $table->foreign('player_id')->references('id')->on('game_players')->cascadeOnDelete();
                $table->unique(['player_id', 'played_on', 'hour', 'room'], 'player_kill_report_slot_unique');
                $table->index(['played_on', 'hour', 'room', 'status'], 'player_kill_report_review_idx');
            });
        }

        if (! Schema::hasTable('attendance_links')) {
            Schema::create('attendance_links', function (Blueprint $table): void {
                $table->id();
                $table->string('token', 64)->unique();
                $table->date('played_on');
                $table->string('roster_id', 40)->nullable();
                $table->string('scope_key', 40);
                $table->json('available_hours');
                $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
                $table->timestamp('opens_at');
                $table->timestamp('closes_at');
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
                $table->unique(['played_on', 'scope_key'], 'attendance_link_day_scope_unique');
            });
        }

        if (! Schema::hasTable('daily_attendance_votes')) {
            Schema::create('daily_attendance_votes', function (Blueprint $table): void {
                $table->id();
                $table->string('player_id', 40);
                $table->string('roster_id', 40);
                $table->date('played_on');
                $table->json('hours');
                $table->json('attendance_statuses')->nullable();
                $table->foreignId('attendance_link_id')->constrained('attendance_links')->cascadeOnDelete();
                $table->timestamp('submitted_at');
                $table->timestamps();
                $table->foreign('player_id')->references('id')->on('game_players')->cascadeOnDelete();
                $table->foreign('roster_id')->references('id')->on('rosters')->cascadeOnDelete();
                $table->unique(['player_id', 'played_on'], 'daily_attendance_player_day_unique');
                $table->index(['played_on', 'roster_id']);
            });
        }

        if (Schema::hasTable('daily_attendance_votes') && ! Schema::hasColumn('daily_attendance_votes', 'attendance_statuses')) {
            Schema::table('daily_attendance_votes', function (Blueprint $table): void {
                $table->json('attendance_statuses')->nullable();
            });
        }

        if (Schema::hasTable('month_closures') && ! Schema::hasColumn('month_closures', 'is_open')) {
            Schema::table('month_closures', function (Blueprint $table): void {
                $table->boolean('is_open')->default(false);
            });
        }
    }

    private function normalizeAccountNames(): void
    {
        if (! Schema::hasColumn('users', 'username')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->string('username', 40)->nullable()->unique();
            });
        }

        if (Schema::hasColumn('users', 'name')) {
            foreach (DB::table('users')->orderBy('id')->get(['id', 'name', 'username']) as $user) {
                $username = trim((string) $user->username);
                if ($username === '') {
                    $base = strtolower(trim((string) $user->name));
                    $base = preg_replace('/[^a-z0-9_.-]+/', '.', $base) ?: 'user';
                    $base = trim(substr($base, 0, 25), '.-_') ?: 'user';
                    $username = $base;
                    $suffix = 1;
                    while (DB::table('users')->where('username', $username)->where('id', '<>', $user->id)->exists()) {
                        $username = substr($base, 0, 25).'.'.$suffix++;
                    }
                    DB::table('users')->where('id', $user->id)->update(['username' => $username]);
                }
            }

            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('name');
            });
        }
    }

    private function normalizePlayerIds(): void
    {
        $players = DB::table('game_players')->orderBy('id')->get(['id']);
        $max = $players->map(static function (object $row): int {
            return preg_match('/^J(\d+)$/i', (string) $row->id, $match) ? (int) $match[1] : 0;
        })->max() ?? 0;

        $mapping = [];
        foreach ($players as $player) {
            if (preg_match('/^J\d+$/', (string) $player->id)) {
                continue;
            }
            $mapping[(string) $player->id] = 'J'.str_pad((string) ++$max, 3, '0', STR_PAD_LEFT);
        }

        if ($mapping === []) {
            return;
        }

        $driver = DB::connection()->getDriverName();
        if ($driver === 'mysql') {
            DB::statement('SET FOREIGN_KEY_CHECKS=0');
        } elseif ($driver === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }

        try {
            $references = $driver === 'mysql'
                ? DB::select("SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'game_players' AND REFERENCED_COLUMN_NAME = 'id'")
                : collect([
                    ['game_day_support_players', 'player_id'],
                    ['game_capture_players', 'player_id'],
                    ['archived_player_stats', 'player_id'],
                    ['player_availabilities', 'player_id'],
                    ['player_kill_reports', 'player_id'],
                    ['daily_attendance_votes', 'player_id'],
                ])->map(static fn (array $reference): object => (object) ['table_name' => $reference[0], 'column_name' => $reference[1]])->all();
            foreach ($references as $reference) {
                $table = (string) $reference->table_name;
                $column = (string) $reference->column_name;
                if (! Schema::hasTable($table) || ! Schema::hasColumn($table, $column)) {
                    continue;
                }
                foreach ($mapping as $oldId => $newId) {
                    DB::table($table)->where($column, $oldId)->update([$column => $newId]);
                }
            }

            foreach ($mapping as $oldId => $newId) {
                DB::table('game_players')->where('id', $oldId)->update(['id' => $newId]);
            }
        } finally {
            if ($driver === 'mysql') {
                DB::statement('SET FOREIGN_KEY_CHECKS=1');
            } elseif ($driver === 'sqlite') {
                DB::statement('PRAGMA foreign_keys = ON');
            }
        }
    }

    private function removeLegacyCopies(): void
    {
        if (! Schema::hasTable('game_states')) {
            return;
        }

        $record = DB::table('game_states')->where('id', 1)->first();
        if ($record && Schema::hasTable('game_settings') && Schema::hasTable('position_scores') && Schema::hasTable('game_slots')) {
            $legacy = json_decode((string) ($record->state ?? ''), true);
            $config = is_array($legacy) ? ($legacy['cfg'] ?? []) : [];
            $settings = DB::table('game_settings')->where('id', 1)->first();
            if ($settings && empty(DB::table('position_scores')->count()) && isset($config['pos']) && is_array($config['pos'])) {
                foreach (array_slice($config['pos'], 0, 25) as $index => $points) {
                    DB::table('position_scores')->insertOrIgnore(['placement' => $index + 1, 'points' => (float) $points, 'created_at' => now(), 'updated_at' => now()]);
                }
            }
            if ($settings && empty(DB::table('game_slots')->count()) && isset($config['slotKills']) && is_array($config['slotKills'])) {
                foreach ([7, 8, 9, 10] as $hourIndex => $hour) {
                    foreach ([1, 2] as $roomIndex => $room) {
                        DB::table('game_slots')->insertOrIgnore([
                            'hour' => $hour, 'room' => $room, 'label' => sprintf('%d:00 p. m. - S%d', $hour, $room),
                            'kill_points' => (float) ($config['slotKills'][$hourIndex * 2 + $roomIndex] ?? $settings->kill_points),
                            'created_at' => now(), 'updated_at' => now(),
                        ]);
                    }
                }
            }
            if ($settings && $config !== []) {
                DB::table('game_settings')->where('id', 1)->update([
                    'capture_year' => (int) ($config['y'] ?? $settings->capture_year),
                    'capture_month' => (int) ($config['m'] ?? $settings->capture_month),
                    'kill_points' => (float) ($config['vk'] ?? $settings->kill_points),
                    'active_hours' => isset($config['activeHours']) ? json_encode(array_values($config['activeHours'])) : ($settings->active_hours ?? null),
                    'updated_at' => now(),
                ]);
            }
        }

        $legacyColumns = array_values(array_filter(['state', 'history', 'banners'], fn (string $column): bool => Schema::hasColumn('game_states', $column)));
        if ($legacyColumns !== []) {
            Schema::table('game_states', function (Blueprint $table) use ($legacyColumns): void {
                $table->dropColumn($legacyColumns);
            });
        }
    }
};
