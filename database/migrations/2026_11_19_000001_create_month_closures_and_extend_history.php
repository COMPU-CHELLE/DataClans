<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * CIERRE (hoja CIERRE_MES del Excel): qué squad ya archivó qué mes.
 * HISTORICO (hoja BD_HISTORICO): se amplía con kills y posición por sala,
 * y se enlaza por id al jugador y al roster (además del nombre como respaldo).
 */
return new class extends Migration {
    public function up(): void
    {
        Schema::create('month_closures', function (Blueprint $table): void {
            $table->id();
            $table->unsignedSmallInteger('year');
            $table->unsignedTinyInteger('month');
            $table->string('roster_id', 40)->nullable();
            $table->string('roster_name', 120);
            $table->unsignedInteger('records_count')->default(0);
            $table->foreignId('closed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('closed_at')->useCurrent();
            $table->timestamps();

            $table->unique(['year', 'month', 'roster_name']);
            $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
        });

        Schema::table('archived_roster_stats', function (Blueprint $table): void {
            $table->string('roster_id', 40)->nullable()->after('roster_name');
            $table->json('slot_positions')->nullable()->after('hour_points');

            $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
        });

        Schema::table('archived_player_stats', function (Blueprint $table): void {
            $table->string('player_id', 40)->nullable()->after('player_name');
            $table->string('roster_id', 40)->nullable()->after('roster_name');
            $table->json('slot_kills')->nullable()->after('kills');
            $table->json('slot_positions')->nullable()->after('slot_kills');
            $table->unsignedSmallInteger('support_matches')->default(0)->after('is_support');

            $table->foreign('player_id')->references('id')->on('game_players')->nullOnDelete();
            $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('archived_player_stats', function (Blueprint $table): void {
            $table->dropForeign(['player_id']);
            $table->dropForeign(['roster_id']);
            $table->dropColumn(['player_id', 'roster_id', 'slot_kills', 'slot_positions', 'support_matches']);
        });

        Schema::table('archived_roster_stats', function (Blueprint $table): void {
            $table->dropForeign(['roster_id']);
            $table->dropColumn(['roster_id', 'slot_positions']);
        });

        Schema::dropIfExists('month_closures');
    }
};
