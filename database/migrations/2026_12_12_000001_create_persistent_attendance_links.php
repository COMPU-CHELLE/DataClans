<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('persistent_attendance_links', function (Blueprint $table): void {
            $table->id();
            $table->string('token', 64)->unique();
            $table->string('roster_id', 40)->nullable();
            $table->string('scope_key', 40)->unique();
            $table->foreign('roster_id')->references('id')->on('rosters')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('persistent_attendance_links');
    }
};
