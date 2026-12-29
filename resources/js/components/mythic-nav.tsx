import { Link, router, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { CircleHelp, LogOut, Moon, Share2, Sun, UserRound } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppearance } from '@/hooks/use-appearance';
import { cn } from '@/lib/utils';
import { logout } from '@/routes';
import { edit } from '@/routes/profile';
import { getHelpSectionsForRole, type HelpRole } from '@/features/mythic/help-content';

export type MythicView = 'dash' | 'ros' | 'data' | 'jug' | 'cie' | 'hist' | 'ban' | 'cfg' | 'asist' | 'help';

// "Hoja de datos" no es una pestaña: se abre al elegir un roster.
const TABS: [MythicView, string][] = [
    ['dash', 'Dashboard'],
    ['ros', 'Rosters'],
    ['jug', 'Jugadores'],
    ['cie', 'Cierre de mes'],
    ['hist', 'Histórico'],
    ['ban', 'Banners'],
    ['asist', 'Asistencia'],
    ['cfg', 'Configuración'],
];

const ROLE_LABELS: Record<string, string> = {
    admin: 'Administrador',
    manager: 'Manager',
    player: 'Jugador',
};

type Props = {
    /** Vista activa del panel (solo en el dashboard). */
    view?: string;
    /** En el dashboard cambia la vista sin recargar; en otras pantallas se navega a /dashboard. */
    onSelect?: (view: MythicView) => void;
    /** Lleva la guía a una sección sin salir del panel. */
    onHelpSection?: (section: string) => void;
};

const tabClass = (on: boolean) =>
    cn(
        'whitespace-nowrap rounded-md border px-3 py-1 text-sm transition-colors',
        on
            ? 'border-violet-600 bg-violet-600 text-white'
            : 'border-border bg-background hover:bg-muted',
    );

export default function MythicNav({ view, onSelect, onHelpSection }: Props) {
    const { auth } = usePage().props;
    const branding = usePage().props.branding as { clan_name: string; slogan?: string; logo_url: string | null; primary_color: string; accent_color: string; manual_colors?: boolean } | undefined;
    const { url } = usePage();
    const { resolvedAppearance, updateAppearance } = useAppearance();

    const user = auth.user;
    const role = user.role ?? 'player';
    const perms = auth.permissions ?? {};
    const helpSections = getHelpSectionsForRole(role as HelpRole, perms, auth.playerLinked);
    const username = typeof user.username === 'string' ? user.username : null;
    const dark = resolvedAppearance === 'dark';

    const readableOn = (hex: string) => {
        const channels = hex.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
        if (!channels) return '#fff';
        const linear = channels.slice(1).map((channel) => {
            const value = parseInt(channel, 16) / 255;
            return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2] > 0.179 ? '#111827' : '#fff';
    };

    useEffect(() => {
        if (!branding) return;
        document.documentElement.style.setProperty('--primary', branding.primary_color);
        document.documentElement.style.setProperty('--primary-foreground', readableOn(branding.primary_color));
        document.documentElement.style.setProperty('--ring', branding.primary_color);
        document.documentElement.style.setProperty('--accent', `${branding.accent_color}22`);
        document.documentElement.style.setProperty('--table-header', `color-mix(in srgb, ${branding.accent_color} 16%, var(--card))`);
    }, [branding?.primary_color, branding?.accent_color]);

    const tabs = TABS.filter(
        ([key]) =>
            role === 'admin' ||
            (role === 'manager' && key !== 'cfg' && perms[`tab.${key}`] !== false) ||
            (role === 'player' && (key === 'dash' || (key === 'asist' && perms['tab.asist'] === true))),
    );
    const active = view === 'data' ? 'ros' : view;
    const isHelp = view === 'help';
    const onUsersPage = url.startsWith('/admin/users');
    const onBrandingPage = url.startsWith('/admin/branding');

    const go = (key: MythicView) => {
        if (onSelect) {
            onSelect(key);
        } else {
            router.visit(`/dashboard?v=${key}`);
        }
    };

    return (
        <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b bg-card px-3 text-card-foreground">
            <span className="mr-2 flex min-w-0 items-center gap-2 text-sm font-bold tracking-wider whitespace-nowrap text-card-foreground uppercase">
                {branding?.logo_url && <img src={branding.logo_url} alt="" className="size-7 rounded object-contain" />}
                <span className="flex min-w-0 flex-col leading-tight">
                    <span className="max-w-40 truncate">{branding?.clan_name ?? 'Mythic Shadows'}</span>
                    {branding?.slogan && <span className="max-w-44 truncate text-[10px] font-normal tracking-normal text-muted-foreground normal-case">{branding.slogan}</span>}
                </span>
            </span>

            <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                {isHelp ? (
                    <>
                        <button type="button" className={tabClass(false)} onClick={() => go('dash')}>
                            ← Aplicación
                        </button>
                        {helpSections.map((section) => (
                            <button key={section.id} type="button" className={tabClass(false)} onClick={() => onHelpSection?.(section.id)}>
                                {section.label}
                            </button>
                        ))}
                    </>
                ) : <>
                {tabs.map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        className={tabClass(!onUsersPage && !onBrandingPage && active === key)}
                        style={!onUsersPage && !onBrandingPage && active === key ? { backgroundColor: branding?.primary_color, borderColor: branding?.primary_color } : undefined}
                        onClick={() => go(key)}
                    >
                        {label}
                    </button>
                ))}
                {(role === 'admin' || (role === 'manager' && perms['users.view'] !== false)) && (
                    <Link href="/admin/users" className={tabClass(onUsersPage)} style={onUsersPage ? { backgroundColor: branding?.primary_color, borderColor: branding?.primary_color } : undefined}>
                        Usuarios
                    </Link>
                )}
                {Boolean(user.can_view_captures) && <Link href="/capturas" className={tabClass(url.startsWith('/capturas'))} style={url.startsWith('/capturas') ? { backgroundColor: branding?.primary_color, borderColor: branding?.primary_color } : undefined}>
                    Capturas
                </Link>}
                {(role === 'admin' || perms['tab.redes'] !== false) && <Link href="/player-networks" className={tabClass(url.startsWith('/player-networks'))} style={url.startsWith('/player-networks') ? { backgroundColor: branding?.primary_color, borderColor: branding?.primary_color } : undefined}>
                    Redes
                </Link>}
                {role === 'admin' && <Link href="/admin/branding" className={tabClass(onBrandingPage)} style={onBrandingPage ? { backgroundColor: branding?.primary_color, borderColor: branding?.primary_color } : undefined}>Clan</Link>}
                </>}
            </nav>

            {!isHelp && <button
                type="button"
                aria-label="Documentación del sistema"
                title="Documentación del sistema"
                className={cn(tabClass(view === 'help'), 'grid size-9 shrink-0 place-items-center px-0')}
                style={view === 'help' ? { backgroundColor: branding?.primary_color, borderColor: branding?.primary_color } : undefined}
                onClick={() => go('help')}
            >
                <CircleHelp className="size-[18px]" aria-hidden="true" />
            </button>}

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        type="button"
                        className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-background px-2 py-1 text-sm hover:bg-muted"
                    >
                        <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-semibold text-white">
                            {username?.trim().slice(0, 1).toUpperCase() ?? '?'}
                        </span>
                        <span className="hidden max-w-40 truncate sm:inline">
                            {username}
                        </span>
                        <span aria-hidden="true">▾</span>
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-60">
                    <DropdownMenuLabel className="p-0 font-normal">
                        <div className="flex items-center justify-between gap-3 px-2 py-2">
                            <div className="min-w-0">
                                <p className="truncate text-xs text-muted-foreground">
                                    {username ? `ROL : ` : ''} {ROLE_LABELS[role] ?? role}
                                    {user.email && <span className="block">{user.email}</span>}
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label={dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
                                title={dark ? 'Tema claro' : 'Tema oscuro'}
                                onClick={() => updateAppearance(dark ? 'light' : 'dark')}
                                className="grid size-8 shrink-0 place-items-center rounded-md border border-border hover:bg-muted"
                            >
                                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
                            </button>
                        </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                        <Link href={edit()} className="block w-full cursor-pointer">
                            <UserRound className="mr-2 inline size-4" />
                            Perfil
                        </Link>
                    </DropdownMenuItem>
                    {(role === 'manager' || role === 'player') && auth.playerLinked && (
                        <DropdownMenuItem asChild>
                            <Link href="/my-networks" className="block w-full cursor-pointer">
                                <Share2 className="mr-2 inline size-4" />
                                Redes
                            </Link>
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                        <Link
                            href={logout()}
                            as="button"
                            onClick={() => router.flushAll()}
                            className="block w-full cursor-pointer text-left"
                            data-test="logout-button"
                        >
                            <LogOut className="mr-2 inline size-4" />
                            Cerrar sesión
                        </Link>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </header>
    );
}
