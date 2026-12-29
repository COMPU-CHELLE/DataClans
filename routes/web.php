<?php

use App\Http\Controllers\AdminUserController;
use App\Http\Controllers\GameStateController;
use App\Http\Controllers\InvitationRegistrationController;
use App\Http\Controllers\PlayerNetworksController;
use App\Http\Controllers\PlayerScheduleController;
use App\Http\Controllers\MyNetworksController;
use App\Http\Controllers\AdminBrandingController;
use App\Http\Controllers\CaptureLibraryController;
use App\Http\Controllers\Mythic\InitializeMythicStateController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => auth()->check() ? redirect()->route('dashboard') : redirect()->route('login'))->name('home');
Route::get('/invite/{token}', [InvitationRegistrationController::class, 'show'])->name('invitation.show');
Route::post('/invite/{token}', [InvitationRegistrationController::class, 'store'])->middleware('throttle:8,1')->name('invitation.store');
Route::get('/asistencia/{token}', [PlayerScheduleController::class, 'publicVote'])->name('attendance.vote.show');
Route::post('/asistencia/{token}', [PlayerScheduleController::class, 'submitPublicVote'])->middleware('throttle:30,1')->name('attendance.vote.submit');

// Estas rutas sirven tanto a la interfaz web (sesión) como a la app móvil
// (Bearer token de Sanctum). Sin el segundo guard, /api/state atrapaba la
// petición móvil antes de que llegara a routes/api-mobile.php.
Route::middleware(['auth:web,sanctum', 'active'])->group(function (): void {
    Route::get('/dashboard', fn () => Inertia\Inertia::render('mythic-shadows'))->name('dashboard');
    Route::get('/player-networks', [PlayerNetworksController::class, 'index'])->middleware('permission:tab.redes')->name('player-networks');
    Route::get('/my-networks', [MyNetworksController::class, 'edit'])->middleware('role:manager,player')->name('my-networks.edit');
    Route::put('/my-networks', [MyNetworksController::class, 'update'])->middleware('role:manager,player')->name('my-networks.update');
    Route::get('/clan/logo', [AdminBrandingController::class, 'logo'])->name('clan.logo');
    Route::get('/capturas', [CaptureLibraryController::class, 'index'])->name('capture-library.index');
    Route::get('/capturas/descargar.zip', [CaptureLibraryController::class, 'downloadZip'])->name('capture-library.zip');
    Route::delete('/capturas/dia/{date}', [CaptureLibraryController::class, 'destroyDay'])->name('capture-library.destroy-day');
    Route::get('/capturas/{capture}/imagen', [CaptureLibraryController::class, 'image'])->whereNumber('capture')->name('capture-library.image');
    Route::get('/capturas/{capture}/descargar', [CaptureLibraryController::class, 'download'])->whereNumber('capture')->name('capture-library.download');
    Route::delete('/capturas/{capture}', [CaptureLibraryController::class, 'destroy'])->whereNumber('capture')->name('capture-library.destroy');
    Route::get('/admin/branding', [AdminBrandingController::class, 'edit'])->middleware('role:admin')->name('admin.branding');
    Route::put('/admin/branding', [AdminBrandingController::class, 'update'])->middleware('role:admin')->name('admin.branding.update');
    Route::prefix('api')->middleware('throttle:120,1')->group(function (): void {
        Route::post('/state/initialize', InitializeMythicStateController::class)->middleware('role:admin')->name('game-state.initialize');
        Route::get('/player-tools', [PlayerScheduleController::class, 'show'])->name('player-tools.show');
        Route::post('/player-tools/attendance-link', [PlayerScheduleController::class, 'createAttendanceLink'])->middleware('permission:state.edit')->name('player-tools.attendance-link');
        Route::put('/player-tools/attendance-review', [PlayerScheduleController::class, 'reviewAttendance'])->middleware('permission:state.edit')->name('player-tools.attendance-review');
        Route::put('/player-tools/availability', [PlayerScheduleController::class, 'updateAvailability'])->middleware(['role:player', 'permission:tab.asist'])->name('player-tools.availability');
        Route::put('/player-tools/kills', [PlayerScheduleController::class, 'submitKills'])->middleware(['role:player', 'permission:tab.asist'])->name('player-tools.kills');
        Route::put('/player-tools/kills/batch', [PlayerScheduleController::class, 'submitKillBatch'])->middleware(['role:player', 'permission:tab.asist'])->name('player-tools.kills.batch');
        Route::post('/player-tools/confirm-capture', [PlayerScheduleController::class, 'confirmCapture'])->middleware('permission:state.edit')->name('player-tools.confirm-capture');
        Route::post('/player-tools/confirm-report', [PlayerScheduleController::class, 'confirmPlayerReport'])->middleware('permission:state.edit')->name('player-tools.confirm-report');
        Route::get('/state', [GameStateController::class, 'show'])->name('game-state.show');
        Route::put('/state', [GameStateController::class, 'update'])->middleware('permission:state.edit')->name('game-state.update');
        Route::put('/month-closure', [GameStateController::class, 'setMonthOpen'])->name('game-state.month-closure');
        Route::put('/banners', [GameStateController::class, 'updateBanners'])->middleware('permission:banners.edit')->name('game-state.banners');
        Route::post('/state/import-legacy', [GameStateController::class, 'importLegacy'])->middleware('role:admin')->name('game-state.import-legacy');
    });
    Route::prefix('admin')->name('admin.')->group(function (): void {
        Route::get('/users', [AdminUserController::class, 'index'])->middleware('permission:users.view')->name('users');
        Route::post('/users', [AdminUserController::class, 'store'])->middleware('permission:users.manage')->name('users.store');
        Route::patch('/users/{user}', [AdminUserController::class, 'update'])->middleware('permission:users.manage')->name('users.update');
        Route::post('/invitations', [AdminUserController::class, 'invite'])->middleware('permission:invitations.manage')->name('invitations.store');
        Route::delete('/invitations/{invitation}', [AdminUserController::class, 'revoke'])->middleware('permission:invitations.manage')->name('invitations.revoke');
        Route::put('/permissions', [AdminUserController::class, 'updatePermissions'])->middleware('role:admin')->name('permissions.update');
    });
});

require __DIR__.'/settings.php';
