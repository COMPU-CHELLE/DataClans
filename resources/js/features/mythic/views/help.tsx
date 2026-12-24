import { Head, usePage } from '@inertiajs/react';
import { getHelpSectionsForRole, type HelpRole } from '../help-content';
import GuideScreenshot from '../guide-screenshot';

type HelpPageProps = {
    auth: {
        user?: { role?: string };
        permissions?: Record<string, boolean | undefined>;
        playerLinked?: boolean;
    };
};

export default function HelpView() {
    const { auth } = usePage().props as unknown as HelpPageProps;
    const role: HelpRole = auth.user?.role === 'admin' || auth.user?.role === 'manager' ? auth.user.role : 'player';
    const roleName = role === 'admin' ? 'Administrador' : role === 'manager' ? 'Manager' : 'Jugador';
    const sections = getHelpSectionsForRole(role, auth.permissions, auth.playerLinked);

    return <>
        <Head title="Guía del sistema" />
        <main className="w-full space-y-6 px-4 py-5 xl:px-8">
            <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-200 bg-gradient-to-r from-white via-violet-50 to-indigo-50 p-6 shadow-sm dark:border-violet-950 dark:from-card dark:via-violet-950/30 dark:to-indigo-950/30">
                <div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-600 dark:text-violet-300">Manual visual</p><h1 className="mt-1 text-3xl font-bold">Mythic Shadows</h1><p className="mt-2 text-sm text-muted-foreground">Guía de uso para tus pantallas y permisos.</p></div>
                <span className="rounded-full border border-violet-200 bg-white px-4 py-2 text-sm font-semibold text-violet-950 shadow-sm dark:border-violet-900 dark:bg-[#1d1d39] dark:text-violet-100">Sesión: {roleName}</span>
            </header>
            {sections.map((section) => <section id={section.id} key={section.id} className="scroll-mt-16 grid w-full gap-5 rounded-2xl border bg-card p-4 shadow-sm lg:p-6 xl:grid-cols-[minmax(17rem,.72fr)_minmax(0,1.6fr)] xl:items-center">
                <div className="space-y-3"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-violet-600 dark:text-violet-300">Manual · {section.label}</p><h2 className="mt-1 text-xl font-bold">{section.title}</h2></div>
                    <p className="text-sm leading-6 text-muted-foreground">{section.summary}</p>
                    <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
                        {(section.details[role] ?? []).map((detail, index) => <li key={index}>{detail}</li>)}
                    </ul>
                </div>
                <GuideScreenshot section={section} role={role} />
            </section>)}
        </main>
    </>;
}
