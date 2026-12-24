<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_links', function (Blueprint $table): void {
            $table->id();
            $table->string('token', 64)->unique();
            $table->date('played_on');
            $table->string('roster_id', 40)->nullable();
            $table->string('scope_key', 40);
            $table->json('available_hours');
            $table->foreign('roster_id')->references('id')->on('rosters')->cascadeOnDelete();
            $table->timestamp('opens_at');
            $table->timestamp('closes_at');
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['played_on', 'scope_key'], 'attendance_link_day_scope_unique');
        });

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

    public function down(): void
    {
        Schema::dropIfExists('daily_attendance_votes');
        Schema::dropIfExists('attendance_links');
    }
};
