<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('player_availabilities', function (Blueprint $table): void {
            $table->id();
            $table->string('player_id', 40);
            $table->unsignedTinyInteger('hour');
            $table->timestamps();
            $table->foreign('player_id')->references('id')->on('game_players')->cascadeOnDelete();
            $table->unique(['player_id', 'hour']);
        });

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

    public function down(): void
    {
        Schema::dropIfExists('player_kill_reports');
        Schema::dropIfExists('player_availabilities');
    }
};
