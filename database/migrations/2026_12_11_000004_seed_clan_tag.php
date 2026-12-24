<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('clan_settings') && Schema::hasColumn('clan_settings', 'tag')) {
            DB::table('clan_settings')->where('id', 1)->whereNull('tag')->update(['tag' => 'мѕ・']);
        }
    }

    public function down(): void
    {
        DB::table('clan_settings')->where('id', 1)->where('tag', 'мѕ・')->update(['tag' => null]);
    }
};
