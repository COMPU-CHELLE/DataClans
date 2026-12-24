<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('clan_settings', 'tag')) {
            Schema::table('clan_settings', function (Blueprint $table): void {
                $table->string('tag', 40)->nullable()->after('clan_name');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('clan_settings', 'tag')) {
            Schema::table('clan_settings', function (Blueprint $table): void {
                $table->dropColumn('tag');
            });
        }
    }
};
