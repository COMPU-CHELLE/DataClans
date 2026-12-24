<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('player_kill_reports', 'placement')) {
            Schema::table('player_kill_reports', function (Blueprint $table): void {
                $table->unsignedTinyInteger('placement')->nullable()->after('room');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('player_kill_reports', 'placement')) {
            Schema::table('player_kill_reports', function (Blueprint $table): void {
                $table->dropColumn('placement');
            });
        }
    }
};
