<?php

use App\Http\Controllers\MobileCaptureController;
use App\Http\Controllers\MobileAuthController;
use App\Http\Controllers\MobileNetworksController;
use App\Http\Controllers\GameStateController;
use App\Http\Controllers\PlayerScheduleController;
use App\Http\Controllers\MobileManagerController;
use App\Http\Controllers\MyNetworksController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'active', 'throttle:120,1'])->prefix('mobile/captures')->group(function (): void {
    Route::get('/settings', [MobileCaptureController::class, 'settings']);
    Route::put('/settings', [MobileCaptureController::class, 'updateSettings']);
    Route::post('/', [MobileCaptureController::class, 'store'])->middleware('throttle:10,1');
});
Route::middleware(['auth:sanctum', 'active'])->group(function (): void {
    Route::get('/manager/captures', [MobileCaptureController::class, 'index'])->middleware('role:manager,admin');
    Route::get('/manager/captures/{capture}', [MobileCaptureController::class, 'show'])->middleware('role:manager,admin');
    Route::post('/manager/captures/manual', [MobileCaptureController::class, 'storeManual'])->middleware('role:manager,admin');
});

Route::post('/auth/login', [MobileAuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/auth/logout', [MobileAuthController::class, 'logout'])->middleware('auth:sanctum');
Route::get('/me', [MobileAuthController::class, 'me'])->middleware('auth:sanctum');
Route::get('/profile', [MobileAuthController::class, 'profile'])->middleware(['auth:sanctum', 'active']);
Route::patch('/profile', [MobileAuthController::class, 'updateProfile'])->middleware(['auth:sanctum', 'active']);

Route::middleware(['auth:sanctum', 'active', 'throttle:120,1'])->group(function (): void {
    Route::get('/state', [GameStateController::class, 'show']);
    Route::get('/player-tools', [PlayerScheduleController::class, 'show']);
    Route::post('/player-tools/attendance-link', [PlayerScheduleController::class, 'createAttendanceLink'])->middleware('role:manager,admin');
    Route::get('/networks', [MobileNetworksController::class, 'index']);
    Route::get('/my-networks', [MyNetworksController::class, 'mobileEdit'])->middleware('role:manager,player');
    Route::put('/my-networks', [MyNetworksController::class, 'mobileUpdate'])->middleware('role:manager,player');
    Route::put('/player-tools/availability', [PlayerScheduleController::class, 'updateAvailability'])->middleware('role:player');
    Route::put('/player-tools/kills', [PlayerScheduleController::class, 'submitKills'])->middleware('role:player');
    Route::put('/player-tools/kills/batch', [PlayerScheduleController::class, 'submitKillBatch'])->middleware('role:player');
    Route::put('/player-tools/attendance-review', [PlayerScheduleController::class, 'reviewAttendance'])->middleware('role:manager,admin');
    Route::post('/player-tools/confirm-report', [PlayerScheduleController::class, 'confirmPlayerReport'])->middleware('role:manager,admin');
    Route::put('/state', [GameStateController::class, 'update'])->middleware('permission:state.edit');
    Route::post('/manager/rosters', [MobileManagerController::class, 'createRoster'])->middleware('role:manager,admin');
    Route::patch('/manager/rosters/{roster}', [MobileManagerController::class, 'updateRoster'])->middleware('role:manager,admin');
    Route::post('/manager/players', [MobileManagerController::class, 'createPlayer'])->middleware('role:manager,admin');
    Route::patch('/manager/players/{player}', [MobileManagerController::class, 'updatePlayer'])->middleware('role:manager,admin');
    Route::put('/manager/captures/sheet', [MobileManagerController::class, 'updateSheet'])->middleware('role:manager,admin');
});
