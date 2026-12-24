<?php

namespace App\Http\Controllers\Mythic;

use App\Http\Controllers\Controller;
use App\Models\GameState;
use Database\Seeders\MythicExcelSeeder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InitializeMythicStateController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        abort_unless($request->user()->isAdmin(), 403);
        abort_if(GameState::query()->whereKey(1)->whereNotNull('legacy_imported_at')->exists(), 409, 'El panel ya tiene datos inicializados.');
        abort_if(
            DB::table('rosters')->exists()
                || DB::table('game_players')->exists()
                || DB::table('game_days')->exists()
                || DB::table('game_captures')->exists()
                || DB::table('game_settings')->exists()
                || DB::table('position_scores')->exists()
                || DB::table('game_slots')->exists(),
            409,
            'La base ya contiene datos; no se aplicaron datos iniciales.',
        );

        app(MythicExcelSeeder::class)->run();

        return response()->json(['ok' => true, 'csrf' => csrf_token()]);
    }
}
