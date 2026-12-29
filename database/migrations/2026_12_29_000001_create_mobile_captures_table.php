<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('mobile_capture_settings', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('enabled')->default(false);
            $table->unsignedSmallInteger('interval_seconds')->default(3600);
            $table->timestamps();
        });

        Schema::create('mobile_captures', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('path');
            $table->string('mime_type', 80)->default('image/jpeg');
            $table->unsignedInteger('size_bytes');
            $table->timestamp('captured_at');
            $table->string('sha256', 64);
            $table->timestamps();
            $table->index(['user_id', 'captured_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mobile_captures');
        Schema::dropIfExists('mobile_capture_settings');
    }
};
