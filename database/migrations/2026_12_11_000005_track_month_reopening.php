<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('month_closures', 'is_open')) {
            Schema::table('month_closures', function (Blueprint $table): void {
                $table->boolean('is_open')->default(false);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('month_closures', 'is_open')) {
            Schema::table('month_closures', function (Blueprint $table): void {
                $table->dropColumn('is_open');
            });
        }
    }
};
