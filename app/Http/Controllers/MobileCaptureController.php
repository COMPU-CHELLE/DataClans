<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class MobileCaptureController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        abort_unless((bool) $request->user()->can_view_captures, 403, 'No tienes permiso para ver capturas.');
        return response()->json(['data' => DB::table('mobile_captures')->join('users', 'users.id', '=', 'mobile_captures.user_id')->latest('mobile_captures.captured_at')->limit(200)->get(['mobile_captures.id', 'mobile_captures.user_id', 'users.username', 'mobile_captures.roster_id', 'mobile_captures.played_on', 'mobile_captures.hour', 'mobile_captures.room', 'mobile_captures.position', 'mobile_captures.mime_type', 'mobile_captures.size_bytes', 'mobile_captures.captured_at', 'mobile_captures.created_at'])]);
    }

    public function show(Request $request, int $capture): mixed
    {
        abort_unless((bool) $request->user()->can_view_captures, 403, 'No tienes permiso para ver capturas.');
        $row = DB::table('mobile_captures')->where('id', $capture)->firstOrFail();
        abort_unless(Storage::disk('private')->exists($row->path), 404);
        return response()->file(Storage::disk('private')->path($row->path), ['Content-Type' => $row->mime_type, 'Content-Disposition' => 'inline']);
    }
    public function settings(Request $request): JsonResponse
    {
        $settings = DB::table('mobile_capture_settings')->where('user_id', $request->user()->id)->first();

        return response()->json(['data' => [
            'enabled' => (bool) ($settings->enabled ?? false),
            'interval_seconds' => (int) ($settings->interval_seconds ?? 60),
            'last_capture_at' => DB::table('mobile_captures')->where('user_id', $request->user()->id)->latest('captured_at')->value('captured_at'),
        ]]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate(['enabled' => ['required', 'boolean'], 'interval_seconds' => ['required', 'integer', 'in:60']]);
        DB::table('mobile_capture_settings')->updateOrInsert(['user_id' => $request->user()->id], [...$validated, 'updated_at' => now(), 'created_at' => now()]);

        return $this->settings($request);
    }

    public function store(Request $request): JsonResponse
    {
        abort_unless((bool) DB::table('mobile_capture_settings')->where('user_id', $request->user()->id)->value('enabled'), 403, 'Las capturas están desactivadas.');
        $request->validate(['image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:12288'], 'captured_at' => ['required', 'date']]);
        $file = $request->file('image');
        $hash = hash_file('sha256', $file->getRealPath());
        $path = $file->store("mobile-captures/{$request->user()->id}", 'private');
        $id = DB::table('mobile_captures')->insertGetId(['user_id' => $request->user()->id, 'path' => $path, 'mime_type' => $file->getMimeType(), 'size_bytes' => $file->getSize(), 'captured_at' => $request->date('captured_at'), 'sha256' => $hash, 'created_at' => now(), 'updated_at' => now()]);

        return response()->json(['data' => ['id' => $id]], 201);
    }

    /** Manual roster-sheet uploads are intentionally separate from the periodic consented service. */
    public function storeManual(Request $request): JsonResponse
    {
        abort_unless($request->user()->isManager() || $request->user()->isAdmin(), 403);
        $request->validate(['image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:12288'], 'captured_at' => ['required', 'date'], 'roster_id' => ['required', 'string', 'exists:rosters,id'], 'played_on' => ['required', 'date_format:Y-m-d'], 'hour' => ['required', 'integer', 'between:7,10'], 'room' => ['required', 'integer', 'in:1,2'], 'position' => ['nullable', 'integer', 'between:1,99']]);
        $file = $request->file('image');
        $path = $file->store("manual-captures/{$request->user()->id}", 'private');
        $id = DB::table('mobile_captures')->insertGetId([
            'user_id' => $request->user()->id,
            'path' => $path,
            'mime_type' => $file->getMimeType(),
            'size_bytes' => $file->getSize(),
            'captured_at' => $request->date('captured_at'),
            'sha256' => hash_file('sha256', $file->getRealPath()),
            'roster_id' => $request->string('roster_id')->toString(),
            'played_on' => $request->date('played_on')->toDateString(),
            'hour' => (int) $request->input('hour'),
            'room' => (int) $request->input('room'),
            'position' => $request->input('position') === null || $request->input('position') === '' ? null : (int) $request->input('position'),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['data' => ['id' => $id]], 201);
    }
}
