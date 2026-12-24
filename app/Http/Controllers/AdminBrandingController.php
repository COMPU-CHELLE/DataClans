<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class AdminBrandingController extends Controller
{
    public function edit(): Response
    {
        return Inertia::render('admin/branding', ['branding' => $this->branding()]);
    }

    public function logo(): \Illuminate\Http\Response
    {
        $settings = DB::table('clan_settings')->where('id', 1)->first();
        abort_if(! $settings?->logo_data, 404);
        preg_match('/^data:(image\/(?:png|jpeg|webp));base64,/', $settings->logo_data, $matches);
        abort_if(! isset($matches[1]), 404);

        return response(base64_decode(substr($settings->logo_data, strpos($settings->logo_data, ',') + 1), true), 200, [
            'Content-Type' => $matches[1], 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'clan_name' => ['required', 'string', 'max:120'],
            'slogan' => ['nullable', 'string', 'max:180'],
            'tag' => ['nullable', 'string', 'max:40'],
            'logo_data' => ['nullable', 'string', 'max:2000000', 'regex:/^data:image\/(png|jpeg|webp);base64,/'],
            'primary_color' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'accent_color' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'manual_colors' => ['required', 'boolean'],
        ]);
        $existing = DB::table('clan_settings')->where('id', 1)->first();
        DB::table('clan_settings')->updateOrInsert(['id' => 1], [
            'clan_name' => $data['clan_name'],
            'slogan' => $data['slogan'] ?? null,
            'tag' => trim((string) ($data['tag'] ?? '')) ?: null,
            'logo_data' => $data['logo_data'] ?? $existing?->logo_data,
            'logo_mime' => isset($data['logo_data']) ? (str_starts_with($data['logo_data'], 'data:image/png') ? 'image/png' : (str_starts_with($data['logo_data'], 'data:image/webp') ? 'image/webp' : 'image/jpeg')) : $existing?->logo_mime,
            'primary_color' => $data['primary_color'],
            'accent_color' => $data['accent_color'],
            'manual_colors' => $data['manual_colors'],
            'created_at' => $existing?->created_at ?? now(),
            'updated_at' => now(),
        ]);

        return back()->with('success', 'Identidad del clan actualizada.');
    }

    /** @return array<string, mixed> */
    private function branding(): array
    {
        $settings = DB::table('clan_settings')->where('id', 1)->first();

        return ['clan_name' => $settings?->clan_name ?? 'Mythic Shadows', 'slogan' => $settings?->slogan ?? '', 'tag' => $settings ? (string) ($settings->tag ?? '') : 'мѕ・', 'logo_data' => $settings?->logo_data, 'logo_url' => $settings?->logo_data ? route('clan.logo') : null,
            'primary_color' => $settings?->primary_color ?? '#7c3aed', 'accent_color' => $settings?->accent_color ?? '#06b6d4', 'manual_colors' => (bool) ($settings?->manual_colors ?? false)];
    }
}
