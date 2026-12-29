<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('mobile_captures', function (Blueprint $table): void {
            $table->string('roster_id')->nullable()->after('user_id');
            $table->date('played_on')->nullable()->after('captured_at');
            $table->unsignedTinyInteger('hour')->nullable()->after('played_on');
            $table->unsignedTinyInteger('room')->nullable()->after('hour');
            $table->unsignedTinyInteger('position')->nullable()->after('room');
            $table->index(['roster_id', 'played_on']);
        });
    }

    public function down(): void
    {
        Schema::table('mobile_captures', function (Blueprint $table): void {
            $table->dropIndex('mobile_captures_roster_id_played_on_index');
            $table->dropColumn(['roster_id', 'played_on', 'hour', 'room', 'position']);
        });
    }
};
