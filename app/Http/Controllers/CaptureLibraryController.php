<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use ZipArchive;

class CaptureLibraryController extends Controller
{
    public function index(Request $request)
    {
        $this->authorizeViewer($request);
        $date = $this->optionalDate($request->query('date'));
        $userId = $this->optionalUserId($request->query('user_id'));

        $captures = $this->queryCaptures($date, $userId)
            ->get([
                'mobile_captures.id',
                'mobile_captures.user_id',
                'users.username',
                'mobile_captures.mime_type',
                'mobile_captures.size_bytes',
                'mobile_captures.captured_at',
            ])
            ->map(fn (object $capture): array => $this->presentCapture($capture))
            ->values();

        $users = DB::table('mobile_captures')
            ->join('users', 'users.id', '=', 'mobile_captures.user_id')
            ->select('users.id', 'users.username')
            ->distinct()
            ->orderBy('users.username')
            ->get()
            ->map(fn (object $user): array => ['id' => (int) $user->id, 'username' => $user->username])
            ->values();

        return Inertia::render('captures', [
            'captures' => $captures,
            'users' => $users,
            'filters' => ['date' => $date, 'user_id' => $userId],
        ]);
    }

    public function image(Request $request, int $capture): mixed
    {
        $this->authorizeViewer($request);
        $row = $this->capture($capture);
        abort_unless(Storage::disk('private')->exists($row->path), 404);

        return response()->file(Storage::disk('private')->path($row->path), [
            'Content-Type' => $row->mime_type,
            'Content-Disposition' => 'inline; filename="captura-'.$row->id.'.'.$this->extension($row->mime_type).'"',
        ]);
    }

    public function download(Request $request, int $capture): mixed
    {
        $this->authorizeViewer($request);
        $row = $this->capture($capture);
        abort_unless(Storage::disk('private')->exists($row->path), 404);

        return Storage::disk('private')->download(
            $row->path,
            'captura-'.$row->id.'.'.$this->extension($row->mime_type),
            ['Content-Type' => $row->mime_type],
        );
    }

    public function downloadZip(Request $request): mixed
    {
        $this->authorizeViewer($request);
        $date = $this->optionalDate($request->query('date'));
        $userId = $this->optionalUserId($request->query('user_id'));
        $rows = $this->queryCaptures($date, $userId)
            ->orderBy('mobile_captures.captured_at')
            ->get([
                'mobile_captures.id',
                'mobile_captures.user_id',
                'users.username',
                'mobile_captures.path',
                'mobile_captures.mime_type',
                'mobile_captures.captured_at',
            ]);

        $zipPath = tempnam(sys_get_temp_dir(), 'mythic-captures-');
        abort_if($zipPath === false, 500, 'No se pudo preparar el archivo ZIP.');

        $zip = new ZipArchive();
        abort_if($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true, 500, 'No se pudo crear el archivo ZIP.');
        $added = 0;
        foreach ($rows as $row) {
            if (! Storage::disk('private')->exists($row->path)) {
                continue;
            }
            $day = $this->captureDay($row->captured_at);
            $username = Str::slug((string) $row->username) ?: 'usuario';
            $zip->addFile(Storage::disk('private')->path($row->path), "{$day}/{$username}_{$row->id}.{$this->extension($row->mime_type)}");
            $added++;
        }
        $zip->close();

        if ($added === 0) {
            @unlink($zipPath);
            abort(404, 'No hay imágenes disponibles para descargar.');
        }

        $suffix = $date ?? 'todas';
        return response()->download($zipPath, "capturas-{$suffix}.zip", ['Content-Type' => 'application/zip'])->deleteFileAfterSend(true);
    }

    public function destroy(Request $request, int $capture)
    {
        $this->authorizeViewer($request);
        $row = $this->capture($capture);
        Storage::disk('private')->delete($row->path);
        DB::table('mobile_captures')->where('id', $row->id)->delete();

        return back()->with('success', 'Captura eliminada.');
    }

    public function destroyDay(Request $request, string $date)
    {
        $this->authorizeViewer($request);
        $date = $this->requiredDate($date);
        $userId = $this->optionalUserId($request->query('user_id'));
        $query = DB::table('mobile_captures')->whereDate('captured_at', $date);
        if ($userId !== null) {
            $query->where('user_id', $userId);
        }
        $rows = $query->get(['id', 'path']);
        Storage::disk('private')->delete($rows->pluck('path')->all());
        if ($rows->isNotEmpty()) {
            DB::table('mobile_captures')->whereIn('id', $rows->pluck('id'))->delete();
        }

        return back()->with('success', $rows->count().' capturas eliminadas.');
    }

    private function authorizeViewer(Request $request): void
    {
        abort_unless((bool) $request->user()?->can_view_captures, 403, 'No tienes permiso para ver capturas.');
    }

    private function capture(int $id): object
    {
        return DB::table('mobile_captures')->where('id', $id)->firstOrFail();
    }

    private function queryCaptures(?string $date, ?int $userId): \Illuminate\Database\Query\Builder
    {
        $query = DB::table('mobile_captures')
            ->join('users', 'users.id', '=', 'mobile_captures.user_id')
            ->orderByDesc('mobile_captures.captured_at');
        if ($date !== null) {
            $query->whereDate('mobile_captures.captured_at', $date);
        }
        if ($userId !== null) {
            $query->where('mobile_captures.user_id', $userId);
        }

        return $query;
    }

    private function presentCapture(object $capture): array
    {
        return [
            'id' => (int) $capture->id,
            'user_id' => (int) $capture->user_id,
            'username' => (string) $capture->username,
            'mime_type' => (string) $capture->mime_type,
            'size_bytes' => (int) $capture->size_bytes,
            'captured_at' => Carbon::parse($capture->captured_at)->toIso8601String(),
            'day' => $this->captureDay($capture->captured_at),
            'image_url' => route('capture-library.image', ['capture' => $capture->id]),
            'download_url' => route('capture-library.download', ['capture' => $capture->id]),
        ];
    }

    private function captureDay(mixed $value): string
    {
        return Carbon::parse($value)->timezone(config('app.timezone'))->toDateString();
    }

    private function extension(string $mime): string
    {
        return match (strtolower($mime)) {
            'image/png' => 'png',
            'image/webp' => 'webp',
            default => 'jpg',
        };
    }

    private function optionalDate(mixed $value): ?string
    {
        if ($value === null || trim((string) $value) === '') {
            return null;
        }

        return $this->requiredDate((string) $value);
    }

    private function requiredDate(string $value): string
    {
        try {
            return Carbon::createFromFormat('Y-m-d', $value)->format('Y-m-d');
        } catch (\Throwable) {
            abort(422, 'La fecha no es válida.');
        }
    }

    private function optionalUserId(mixed $value): ?int
    {
        if ($value === null || trim((string) $value) === '') {
            return null;
        }
        abort_unless(ctype_digit((string) $value), 422, 'El usuario no es válido.');

        return (int) $value;
    }
}
