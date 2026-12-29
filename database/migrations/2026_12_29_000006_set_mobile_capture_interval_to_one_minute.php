<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        DB::table('mobile_capture_settings')->whereIn('interval_seconds', [60, 3600])->update(['interval_seconds' => 60]);
    }

    public function down(): void
    {
        DB::table('mobile_capture_settings')->where('interval_seconds', 60)->update(['interval_seconds' => 3600]);
    }
};
