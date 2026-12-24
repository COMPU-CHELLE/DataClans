import type { ReactNode } from 'react';

/**
 * Fondo compartido de login y registro.
 *
 * Usa `public/images/auth-bg.jpg`: desenfocada de fondo y nítida como emblema.
 */
const BASE = [
    'radial-gradient(ellipse at 15% 10%, rgba(124,58,237,0.55), transparent 55%)',
    'radial-gradient(ellipse at 85% 90%, rgba(37,99,235,0.45), transparent 55%)',
    '#07040f',
].join(', ');

export const authLabel = 'text-sm font-semibold text-white/90';

export const authInput =
    'h-10 border-violet-400/30 bg-black/40 text-white placeholder:text-white/35 focus-visible:border-violet-400 focus-visible:ring-violet-500/40 disabled:opacity-100';

export const authButton =
    'w-full bg-violet-600 font-bold text-white shadow-lg shadow-violet-900/40 hover:bg-violet-500';

export const authError = 'text-red-400 dark:text-red-400';

export const authPanel =
    'rounded-2xl border border-violet-400/25 bg-black/55 p-6 shadow-2xl shadow-violet-950/60 backdrop-blur-md sm:p-8';

export default function AuthBackdrop({
    children,
    logoSize = 128,
}: {
    children: ReactNode;
    logoSize?: number;
}) {
    return (
        <div className="relative min-h-svh overflow-hidden text-white">
            {/* Degradado base + la imagen desenfocada y oscurecida para llenar
                toda la pantalla sin que se vea pixelada ni recortada. */}
            <div
                aria-hidden
                className="absolute inset-0"
                style={{ background: BASE }}
            />
            <div
                aria-hidden
                className="absolute -inset-10 bg-cover bg-center opacity-70"
                style={{
                    backgroundImage: "url('/images/auth-bg.jpg')",
                    filter: 'blur(28px) brightness(0.75) saturate(1.2)',
                }}
            />
            <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/60"
            />
            <div className="relative z-10 flex min-h-svh flex-col items-center justify-center gap-5 p-4 sm:p-8">
                <img
                    src="/images/auth-bg.jpg"
                    alt="Mythic Shadows"
                    width={logoSize}
                    height={logoSize}
                    style={{ width: logoSize, height: logoSize }}
                    className="rounded-2xl object-cover shadow-2xl shadow-violet-900/60 ring-1 ring-violet-400/40"
                    onError={(e) => {
                        e.currentTarget.style.display = 'none';
                    }}
                />
                {children}
            </div>
        </div>
    );
}
