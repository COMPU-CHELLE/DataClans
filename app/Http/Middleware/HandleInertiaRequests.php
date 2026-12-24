<?php

namespace App\Http\Middleware;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'branding' => fn (): array => (function (): array {
                $settings = Schema::hasTable('clan_settings') ? DB::table('clan_settings')->where('id', 1)->first() : null;

                return ['clan_name' => $settings?->clan_name ?? 'Mythic Shadows', 'slogan' => $settings?->slogan ?? '', 'tag' => $settings ? (string) ($settings->tag ?? '') : 'мѕ・', 'logo_url' => $settings?->logo_data ? route('clan.logo') : null,
                    'primary_color' => $settings?->primary_color ?? '#7c3aed', 'accent_color' => $settings?->accent_color ?? '#06b6d4', 'manual_colors' => (bool) ($settings?->manual_colors ?? false)];
            })(),
            'auth' => [
                'user' => $request->user(),
                'permissions' => $request->user() ? \App\Support\Permissions::forUser($request->user()) : [],
                'playerLinked' => $request->user()?->player !== null,
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'status' => fn () => $request->session()->get('status'),
                'invite_url' => fn () => $request->session()->get('invite_url'),
            ],
        ];
    }
}
