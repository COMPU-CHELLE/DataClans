import { Head } from '@inertiajs/react';
import { useState } from 'react';
import MythicNav from '@/components/mythic-nav';
import type { MythicView } from '@/components/mythic-nav';
import { MythicStateProvider, useMythicState } from '@/features/mythic/state-context';
import AttendanceView from '@/features/mythic/views/attendance';
import BannersView from '@/features/mythic/views/banners';
import ConfigurationView from '@/features/mythic/views/configuration';
import DashboardView from '@/features/mythic/views/dashboard';
import HelpView from '@/features/mythic/views/help';
import HistoryView from '@/features/mythic/views/history';
import MonthCloseView from '@/features/mythic/views/month-close';
import PlayersView from '@/features/mythic/views/players';
import RosterSheetView from '@/features/mythic/views/roster-sheet';
import RostersView from '@/features/mythic/views/rosters';

function MythicWorkspace() {
    const [view, setView] = useState<string>(() => new URLSearchParams(window.location.search).get('v') || 'dash');
    const [sheetRosterId, setSheetRosterId] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        if (params.get('ro')) return params.get('ro')!;
        try { return localStorage.getItem('ms_ro') ?? ''; } catch { return ''; }
    });
    const { access, state, loading, error } = useMythicState();
    // Los jugadores solo tienen acceso al Dashboard en esta app; evita abrir
    // Asistencia también mediante una URL directa con ?v=asist.
    const playerCanView = view === 'dash' || (view === 'asist' && access?.permissions['tab.asist'] === true);
    const visibleView = access?.role === 'player' && !playerCanView ? 'dash' : view;

    const updateView = (nextView: string, rosterId?: string) => {
        setView(nextView);
        const url = new URL(window.location.href);
        url.searchParams.set('v', nextView);
        if (nextView === 'data') {
            const selectedRosterId = rosterId ?? sheetRosterId;
            if (selectedRosterId) url.searchParams.set('ro', selectedRosterId);
        } else {
            url.searchParams.delete('ro');
        }
        const pageState = window.history.state;
        const nextPageState = pageState?.page ? { ...pageState, page: { ...pageState.page, url: `${url.pathname}${url.search}${url.hash}` } } : pageState;
        window.history.replaceState(nextPageState, '', url);
    };

    const openSheet = (rosterId: string) => {
        try { localStorage.setItem('ms_ro', rosterId); } catch { /* Storage may be disabled. */ }
        setSheetRosterId(rosterId);
        updateView('data', rosterId);
    };
    const select = (next: MythicView) => updateView(next);
    const selectHelpSection = (section: string) => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    return <>
        <Head title="Mythic Shadows" />
        <main className="mythic-app">
            <MythicNav view={visibleView} onSelect={select} onHelpSection={selectHelpSection} />
            <div className="min-h-0 flex-1 overflow-auto">
                {loading ? <p className="p-6 text-sm text-muted-foreground">Cargando Mythic Shadows…</p> : error ? <p className="p-6 text-sm text-destructive">{error}</p> : <>
                    {visibleView === 'dash' && <DashboardView />}
                    {visibleView === 'ros' && <RostersView onOpenSheet={openSheet} />}
                    {visibleView === 'data' && <RosterSheetView rosterId={sheetRosterId || state?.ro || ''} onBack={() => select('ros')} onRosterChange={openSheet} />}
                    {visibleView === 'jug' && <PlayersView />}
                    {visibleView === 'asist' && <AttendanceView />}
                    {visibleView === 'ban' && <BannersView />}
                    {visibleView === 'cie' && <MonthCloseView />}
                    {visibleView === 'hist' && <HistoryView />}
                    {visibleView === 'cfg' && <ConfigurationView />}
                    {visibleView === 'help' && <HelpView />}
                </>}
            </div>
        </main>
    </>;
}

export default function MythicShadows() {
    return <MythicStateProvider><MythicWorkspace /></MythicStateProvider>;
}
