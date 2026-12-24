<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('player_kill_reports', 'roster_id')) {
            Schema::table('player_kill_reports', function (Blueprint $table): void {
                $table->string('roster_id', 40)->nullable()->after('player_id');
                $table->foreign('roster_id')->references('id')->on('rosters')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('player_kill_reports', 'roster_id')) {
            Schema::table('player_kill_reports', function (Blueprint $table): void {
                $table->dropForeign(['roster_id']);
                $table->dropColumn('roster_id');
            });
        }
    }
};
