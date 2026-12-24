import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { mythicRequest, useMythicState } from '../state-context';
import type { GamePlayer, MythicHistory, MythicState } from '../types';
import { summarize } from './month-close';
import CaptureIntake from './capture-intake';
import { playerDisplayName } from '../player-name';

type Capture = { p?: number | null; k?: Record<string, number | null> };
type CaptureDay = { a: string[]; s: Record<string, Capture> };
const HOURS = [7, 8, 9, 10];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const inputClass = 'w-20 rounded border border-input bg-background px-2 py-1 text-right text-sm';
const dateKey = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const localToday = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const displayDate = (date: string) => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const slotLabel = (hour: number, room: number) => `${hour}S${room}`;
const asSlots = (value: unknown): (number | null)[] => Array.from({ length: 8 }, (_, index) => {
    const item = Array.isArray(value) ? value[index] : null;
    return item == null || item === '' ? null : Number(item);
});
const playerRowKey = (row: Record<string, unknown>) => `${String(row.f)}|${String(row.pi ?? row.j)}|${String(row.ap ?? 0)}`;

function datesForMonth(year: number, month: number) {
    const dates: string[] = [];
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= lastDay; day++) {
        const date = new Date(Date.UTC(year, month - 1, day));
        if (date.getUTCDay() !== 1) continue;
        for (let offset = 0; offset < 4; offset++) {
            const session = new Date(date);
            session.setUTCDate(date.getUTCDate() + offset);
            dates.push(dateKey(session.getUTCFullYear(), session.getUTCMonth() + 1, session.getUTCDate()));
        }
    }
    return dates;
}

function defaultDay(day?: CaptureDay): CaptureDay {
    return { a: [...(day?.a ?? [])], s: { ...(day?.s ?? {}) } };
}

function weekStart(dateValue: string) {
    const date = new Date(`${dateValue}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return dateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function weekLabel(start: string, index: number) {
    const end = new Date(`${start}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 3);
    const short = (value: Date) => `${value.getUTCDate()}/${value.getUTCMonth() + 1}`;
    return `Semana ${index + 1} · ${short(new Date(`${start}T00:00:00Z`))}–${short(end)}`;
}

export default function RosterSheetView({ rosterId, onBack, onRosterChange }: { rosterId: string; onBack: () => void; onRosterChange: (rosterId: string) => void }) {
    const { state, history, monthClosures, loading, error, saveState, access } = useMythicState();
    const [draft, setDraft] = useState<MythicState | null>(state);
    const [historyDraft, setHistoryDraft] = useState<MythicHistory>(history);
    const [saving, setSaving] = useState(false);
    const [closureSaving, setClosureSaving] = useState(false);
    const [supportByDate, setSupportByDate] = useState<Record<string, string>>({});
    const [selectedWeek, setSelectedWeek] = useState('auto');
    const [periodYear, setPeriodYear] = useState<number | null>(null);
    const [periodMonth, setPeriodMonth] = useState<number | null>(null);
    const [closureRows, setClosureRows] = useState(monthClosures);
    const [pendingReports, setPendingReports] = useState<{ roster_id: string; date: string; hour: number; room: number; kills: Record<string, number> }[]>([]);
    const canEdit = access?.role === 'admin' || access?.permissions?.['state.edit'] === true;
    useEffect(() => { if (!saving) setDraft(state); }, [state, saving]);
    useEffect(() => { setHistoryDraft(history); }, [history]);
    useEffect(() => { setClosureRows(monthClosures); }, [monthClosures]);

    const roster = state?.R.find((item) => item.id === rosterId);
    const config = (draft?.cfg ?? {}) as { y?: number; m?: number; pos?: number[]; slotKills?: number[]; vk?: number; activeHours?: boolean[] };
    const selectedYear = periodYear ?? Number(config.y ?? 2026);
    const selectedMonth = periodMonth ?? Number(config.m ?? 1);
    const dates = useMemo(() => datesForMonth(selectedYear, selectedMonth), [selectedMonth, selectedYear]);
    const activeHours = HOURS.filter((_, index) => !((periodYear ?? Number(config.y ?? 2026)) === Number(config.y) && (periodMonth ?? Number(config.m ?? 1)) === Number(config.m)) || config.activeHours?.[index] !== false);

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando hoja de datos…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    if (!state || !draft || !roster) return <main className="space-y-4 p-5"><button className="rounded border px-3 py-2 text-sm" onClick={onBack}>← Rosters</button><p className="text-sm text-muted-foreground">Elige un roster válido para abrir su hoja.</p></main>;

    const isCurrentPeriod = selectedYear === Number(config.y) && selectedMonth === Number(config.m);
    const inSelectedMonth = (row: Record<string, unknown>) => typeof row.f === 'string' && weekStart(row.f).startsWith(`${selectedYear}-${String(selectedMonth).padStart(2, '0')}-`);
    const monthRosterRows = historyDraft.R.filter((row) => inSelectedMonth(row) && (row.ri === rosterId || row.r === roster.n));
    const monthPlayerRows = historyDraft.P.filter((row) => inSelectedMonth(row) && (row.ri === rosterId || row.r === roster.n));
    const isArchivedMonth = !isCurrentPeriod && monthRosterRows.length > 0;
    const closure = closureRows.find((row) => row.year === selectedYear && row.month === selectedMonth && (row.roster_id === rosterId || row.roster_name === roster.n));
    const isMonthOpen = Boolean(closure?.is_open);
    const canEditArchived = access?.role === 'admin' && isArchivedMonth && isMonthOpen;
    const archivedRowsByDate = new Map(monthRosterRows.map((row) => [String(row.f), row]));
    const availableYears = [...new Set([Number(config.y), ...historyDraft.R.filter((row) => row.ri === rosterId || row.r === roster.n).map((row) => Number(row.y)).filter(Number.isFinite)])].sort((a, b) => b - a);

    const updateDay = (date: string, update: (day: CaptureDay) => CaptureDay) => {
        setDraft((current) => {
            if (!current) return current;
            const day = defaultDay(current.C[rosterId]?.[date] as CaptureDay | undefined);
            return { ...current, C: { ...current.C, [rosterId]: { ...current.C[rosterId], [date]: update(day) } } };
        });
    };
    const updateCapture = (date: string, slot: string, field: 'p' | string, playerId: string, raw: string) => {
        updateDay(date, (day) => {
            const capture = { ...(day.s[slot] ?? {}) };
            if (field === 'p') capture.p = raw === '' ? null : Number(raw);
            else {
                capture.k = { ...(capture.k ?? {}) };
                if (raw === '') delete capture.k[playerId];
                else if (Number.isFinite(Number(raw))) capture.k[playerId] = Number(raw);
            }
            const s = { ...day.s };
            if (capture.p == null && !Object.values(capture.k ?? {}).some((value) => value != null)) delete s[slot];
            else s[slot] = capture;
            return { ...day, s };
        });
    };
    const addSupport = (date: string) => {
        const playerId = supportByDate[date];
        if (!playerId) return;
        updateDay(date, (day) => ({ ...day, a: day.a.includes(playerId) ? day.a : [...day.a, playerId] }));
        setSupportByDate((current) => ({ ...current, [date]: '' }));
    };
    const removeSupport = (date: string, playerId: string) => updateDay(date, (day) => {
        const s = Object.fromEntries(Object.entries(day.s).map(([slot, capture]) => {
            const kills = { ...(capture.k ?? {}) }; delete kills[playerId]; return [slot, { ...capture, k: kills }];
        }));
        return { ...day, a: day.a.filter((id) => id !== playerId), s };
    });
    const save = async () => {
        if (!draft) return;
        setSaving(true);
        try {
            await saveState(draft);
            pendingReports.forEach((report) => { void mythicRequest('/api/player-tools/confirm-capture', 'POST', report).catch(() => undefined); });
            setPendingReports([]);
            toast.success('Hoja de datos guardada');
        }
        catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudieron guardar las capturas'); }
        finally { setSaving(false); }
    };

    const toggleArchive = async () => {
        if (access?.role !== 'admin' || !isArchivedMonth) return;
        setClosureSaving(true);
        const nextOpen = !isMonthOpen;
        try {
            await mythicRequest('/api/month-closure', 'PUT', { year: selectedYear, month: selectedMonth, roster_id: rosterId, is_open: nextOpen });
            setClosureRows((current) => {
                const existing = current.findIndex((row) => row.year === selectedYear && row.month === selectedMonth && (row.roster_id === rosterId || row.roster_name === roster.n));
                const updated = { year: selectedYear, month: selectedMonth, roster_id: rosterId, roster_name: roster.n, is_open: nextOpen };
                return existing >= 0 ? current.map((row, index) => index === existing ? updated : row) : [...current, updated];
            });
            toast.success(nextOpen ? 'Mes abierto para edición' : 'Mes cerrado; quedó en modo lectura');
        } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo cambiar el estado del mes'); }
        finally { setClosureSaving(false); }
    };

    const editArchivedPosition = (date: string, slotIndex: number, value: string) => {
        const rowIndex = historyDraft.R.findIndex((row) => row.f === date && (row.ri === rosterId || row.r === roster.n));
        if (rowIndex < 0) return;
        setHistoryDraft((current) => ({
            ...current,
            R: current.R.map((row, index) => {
                if (index !== rowIndex) return row;
                const positions = asSlots(row.sp);
                positions[slotIndex] = value === '' ? null : Number(value);
                return { ...row, sp: positions };
            }),
        }));
    };

    const editArchivedKills = (date: string, target: Record<string, unknown>, slotIndex: number, value: string) => {
        const key = playerRowKey(target);
        setHistoryDraft((current) => ({
            ...current,
            P: current.P.map((row) => {
                if (row.f !== date || playerRowKey(row) !== key) return row;
                const kills = asSlots(row.sk);
                kills[slotIndex] = value === '' ? null : Number(value);
                return { ...row, sk: kills };
            }),
        }));
    };

    const saveArchived = async () => {
        const editedDates = new Set<string>();
        history.R.forEach((row, index) => {
            if (JSON.stringify(row.sp ?? null) !== JSON.stringify(historyDraft.R[index]?.sp ?? null)) editedDates.add(String(row.f));
        });
        history.P.forEach((row, index) => {
            if (JSON.stringify(row.sk ?? null) !== JSON.stringify(historyDraft.P[index]?.sk ?? null)) editedDates.add(String(row.f));
        });
        if (editedDates.size === 0) { toast.info('No hay cambios históricos para guardar.'); return; }
        const nextHistory: MythicHistory = {
            R: historyDraft.R.map((row) => ({ ...row, ...(Array.isArray(row.sp) ? { sp: [...row.sp] } : {}) })),
            P: historyDraft.P.map((row) => ({ ...row, ...(Array.isArray(row.sk) ? { sk: [...row.sk] } : {}), ...(Array.isArray(row.sp) ? { sp: [...row.sp] } : {}) })),
        };
        const positionsPoints = Array.isArray(config.pos) ? config.pos : [];
        const slotPoints = Array.isArray(config.slotKills) ? config.slotKills : [];
        nextHistory.R = nextHistory.R.map((rosterRow) => {
            if (!editedDates.has(String(rosterRow.f)) || !inSelectedMonth(rosterRow) || (rosterRow.ri !== rosterId && rosterRow.r !== roster.n)) return rosterRow;
            const playerRows = nextHistory.P.filter((row) => row.f === rosterRow.f && (row.ri === rosterId || row.r === roster.n));
            if (!Array.isArray(rosterRow.sp) || rosterRow.sp.length < 8 || playerRows.length === 0 || playerRows.some((row) => !Array.isArray(row.sk) || row.sk.length < 8)) return rosterRow;
            const positions = asSlots(rosterRow.sp);
            const killsBySlot = Array(8).fill(0) as number[];
            const hasKillsBySlot = Array(8).fill(false) as boolean[];
            const tops = [0, 0, 0, 0];
            const hourPoints = [0, 0, 0, 0];
            let matches = 0; let killsTotal = 0; let killPointsTotal = 0; let placementPointsTotal = 0;
            playerRows.forEach((playerRow) => {
                const kills = asSlots(playerRow.sk);
                let playerKills = 0; let playerMatches = 0; let playerTops = 0; let playerPoints = 0;
                kills.forEach((count, slotIndex) => {
                    if (count === null) return;
                    playerMatches++; playerKills += count; hasKillsBySlot[slotIndex] = true; killsBySlot[slotIndex] += count;
                    const placement = Number(positions[slotIndex] ?? 0);
                    const placementPoints = placement > 0 ? Number(positionsPoints[placement - 1] ?? 0) : 0;
                    playerPoints += count * Number(slotPoints[slotIndex] ?? config.vk ?? 1) + placementPoints;
                    if (placement === 1) playerTops++;
                });
                nextHistory.P = nextHistory.P.map((row) => playerRowKey(row) === playerRowKey(playerRow) && row.f === playerRow.f ? { ...row, k: playerKills, pa: playerMatches, t: playerTops, pts: playerPoints, sp: positions } : row);
            });
            for (let slotIndex = 0; slotIndex < 8; slotIndex++) {
                const placement = Number(positions[slotIndex] ?? 0);
                const placementPoints = placement > 0 ? Number(positionsPoints[placement - 1] ?? 0) : 0;
                const slotKillPoints = killsBySlot[slotIndex] * Number(slotPoints[slotIndex] ?? config.vk ?? 1);
                if (placement > 0 || hasKillsBySlot[slotIndex]) matches++;
                killsTotal += killsBySlot[slotIndex]; killPointsTotal += slotKillPoints; placementPointsTotal += placementPoints;
                if (placement > 0) tops[placement === 1 ? 0 : placement === 2 ? 1 : placement === 3 ? 2 : 3]++;
                hourPoints[Math.floor(slotIndex / 2)] += slotKillPoints + placementPoints;
            }
            return { ...rosterRow, part: matches, k: killsTotal, pk: killPointsTotal, pp: placementPointsTotal, pts: killPointsTotal + placementPointsTotal, t: tops, h: hourPoints, sp: positions };
        });
        setSaving(true);
        try {
            await saveState(state, nextHistory, true);
            setHistoryDraft(nextHistory);
            toast.success('Capturas históricas actualizadas');
        } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudieron guardar los cambios históricos'); }
        finally { setSaving(false); }
    };

    const ownPlayers = state.J.filter((player) => player.e && player.r === rosterId);
    const otherPlayers = state.J.filter((player) => player.e && player.r !== rosterId);
    const weeks = new Map<string, string[]>();
    dates.forEach((date) => {
        const key = weekStart(date);
        weeks.set(key, [...(weeks.get(key) ?? []), date]);
    });
    const weekEntries = [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b));
    const today = localToday();
    const currentDate = [...dates].filter((date) => date <= today).pop() ?? dates[0];
    const automaticWeek = currentDate ? weekStart(currentDate) : '';
    const visibleWeek = selectedWeek === 'auto' ? automaticWeek : selectedWeek;
    const visibleDates = weeks.get(visibleWeek) ?? weekEntries[0]?.[1] ?? [];
    const archivedDates = visibleDates.filter((date) => archivedRowsByDate.has(date));
    const currentSummary = isCurrentPeriod ? summarize(draft) : null;
    const monthSummaryPlayerRows = isCurrentPeriod
        ? currentSummary!.players.filter((row) => row.ri === rosterId && inSelectedMonth(row))
        : monthPlayerRows;
    const selectedWeekDates = new Set(visibleDates);
    const visibleRosterRows = isCurrentPeriod
        ? currentSummary!.rosterDays.filter((row) => row.ri === rosterId && selectedWeekDates.has(row.f))
        : monthRosterRows.filter((row) => archivedDates.includes(String(row.f)));
    const visiblePlayerRows = isCurrentPeriod
        ? currentSummary!.players.filter((row) => row.ri === rosterId && selectedWeekDates.has(row.f))
        : monthPlayerRows.filter((row) => archivedDates.includes(String(row.f)));
    const periodHasSlotDetails = archivedDates.some((date) => {
        const rosterRow = archivedRowsByDate.get(date);
        const players = monthPlayerRows.filter((row) => row.f === date);
        return Array.isArray(rosterRow?.sp) && players.length > 0 && players.every((row) => Array.isArray(row.sk) && row.sk.length >= 8);
    });
    const closedMonth = !isCurrentPeriod && isArchivedMonth && !isMonthOpen;
    const summaryPlayers = new Map<string, { name: string; gameName: string; kills: number; matches: number; points: number }>();
    monthSummaryPlayerRows.forEach((row) => {
        const name = String(row.j ?? 'Jugador');
        const playerId = String(row.pi ?? '');
        const player = state.J.find((item) => item.id === playerId);
        const gameName = String(player?.game_name || (typeof row.g === 'string' ? row.g.split(',')[0] : '')).trim();
        const key = playerId || name;
        const total = summaryPlayers.get(key) ?? { name, gameName, kills: 0, matches: 0, points: 0 };
        total.kills += Number(row.k ?? 0); total.matches += Number(row.pa ?? 0); total.points += Number(row.pts ?? 0);
        summaryPlayers.set(key, total);
    });
    const monthPlayerSummary = [...summaryPlayers.entries()].sort((a, b) => b[1].kills - a[1].kills);
    const weekPlayerSummary = new Map<string, { name: string; gameName: string; kills: number; matches: number; points: number }>();
    visiblePlayerRows.forEach((row) => {
        const name = String(row.j ?? 'Jugador');
        const playerId = String(row.pi ?? '');
        const player = state.J.find((item) => item.id === playerId);
        const gameName = String(player?.game_name || (typeof row.g === 'string' ? row.g.split(',')[0] : '')).trim();
        const key = playerId || name;
        const total = weekPlayerSummary.get(key) ?? { name, gameName, kills: 0, matches: 0, points: 0 };
        total.kills += Number(row.k ?? 0); total.matches += Number(row.pa ?? 0); total.points += Number(row.pts ?? 0);
        weekPlayerSummary.set(key, total);
    });
    const hourlySummary = HOURS.map((hour, hourIndex) => {
        const kills = visiblePlayerRows.reduce((sum, row) => sum + Number((Array.isArray(row.sk) ? row.sk[hourIndex * 2] : 0) ?? 0) + Number((Array.isArray(row.sk) ? row.sk[hourIndex * 2 + 1] : 0) ?? 0), 0);
        const points = visibleRosterRows.reduce((sum, row) => sum + Number((Array.isArray(row.h) ? row.h[hourIndex] : 0) ?? 0), 0);
        return { hour, kills, points };
    });
    const applyCapture = (date: string, hour: number, room: number, position: number | null, rows: { name: string; kills: number | null; playerId: string }[]) => {
        const slot = slotLabel(hour, room);
        const existing = draft.C[rosterId]?.[date]?.s[slot];
        if (existing && (existing.p != null || Object.keys(existing.k ?? {}).length > 0) && !window.confirm(`${displayDate(date)} · ${hour}:00 p. m. · S${room} ya tiene datos. ¿Reemplazarlos?`)) return;
        const kills = Object.fromEntries(rows.map((row) => [row.playerId, Number(row.kills)]));
        updateDay(date, (day) => {
            const capture = { ...(day.s[slot] ?? {}), k: kills };
            if (position == null) delete capture.p;
            else capture.p = position;
            return {
                ...day,
                a: [...new Set([...day.a, ...rows.map((row) => row.playerId).filter((id) => state.J.find((player) => player.id === id)?.r !== rosterId)])],
                s: { ...day.s, [slot]: capture },
            };
        });
        setPendingReports((current) => [...current.filter((item) => !(item.roster_id === rosterId && item.date === date && item.hour === hour && item.room === room)), { roster_id: rosterId, date, hour, room, kills }]);
        toast.success('Captura agregada a la hoja. Guarda para conservarla.');
    };

    return <main className="mythic-sheet w-full space-y-4 p-4">
        <section className="sheet-toolbar flex flex-wrap items-end justify-between gap-3 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-end gap-3"><header><h1 className="text-xl font-bold">Hoja de datos · {roster.n}</h1><p className="text-sm text-muted-foreground">{MONTHS[selectedMonth - 1]} {selectedYear} · {ownPlayers.length} jugadores</p></header>
                <label className="grid gap-1 text-sm">Roster<select className="rounded-md border bg-background px-3 py-2" value={rosterId} onChange={(event) => onRosterChange(event.target.value)} aria-label="Cambiar roster">{state.R.map((item) => <option key={item.id} value={item.id}>{item.n}</option>)}</select></label>
                <label className="grid gap-1 text-sm">Año<select className="rounded-md border bg-background px-3 py-2" value={selectedYear} onChange={(event) => { setPeriodYear(Number(event.target.value)); setSelectedWeek('auto'); }} aria-label="Seleccionar año">{availableYears.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
                <label className="grid gap-1 text-sm">Mes<select className="rounded-md border bg-background px-3 py-2" value={selectedMonth} onChange={(event) => { setPeriodMonth(Number(event.target.value)); setSelectedWeek('auto'); }} aria-label="Seleccionar mes">{MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></label>
                <label className="grid gap-1 text-sm">Semana<select className="rounded-md border bg-background px-3 py-2" value={selectedWeek} onChange={(event) => setSelectedWeek(event.target.value)}><option value="auto">Automática</option>{weekEntries.map(([key], index) => <option key={key} value={key}>{weekLabel(key, index)}</option>)}</select></label>
            </div>
            <div className="flex gap-2"><button className="rounded border px-3 py-2 text-sm" onClick={onBack}>← Rosters</button>{isCurrentPeriod && canEdit && <button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={saving} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar capturas'}</button>}{canEditArchived && <button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={saving} onClick={() => void saveArchived()}>{saving ? 'Guardando…' : 'Guardar cambios históricos'}</button>}</div>
        </section>
        {!isCurrentPeriod && isArchivedMonth && <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 text-sm"><div><strong>{isMonthOpen ? 'Mes abierto para edición' : 'Mes cerrado · solo lectura'}</strong><p className="text-muted-foreground">{periodHasSlotDetails ? 'Las capturas históricas incluyen kills por sala.' : 'El archivo no contiene el desglose completo por sala en todas las fechas.'}</p></div>{access?.role === 'admin' && <button className="rounded border px-3 py-2 disabled:opacity-50" disabled={closureSaving} onClick={() => void toggleArchive()}>{closureSaving ? 'Actualizando…' : isMonthOpen ? 'Cerrar mes' : 'Abrir mes para editar'}</button>}</section>}
        {!isCurrentPeriod && !isArchivedMonth && <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">No hay datos archivados para {MONTHS[selectedMonth - 1]} de {selectedYear} en este roster.</p>}
        {(isCurrentPeriod || isArchivedMonth) && <section className="grid items-start gap-3 xl:grid-cols-3">
            <article className="overflow-x-auto rounded-xl border bg-card p-3"><h2 className="mb-2 font-semibold">Resumen del mes consultado</h2><table className="w-full text-sm"><thead className="bg-muted"><tr><th className="p-2 text-left">Jugador</th><th className="p-2">Kills</th><th className="p-2">Partidas</th><th className="p-2">Puntos</th></tr></thead><tbody>{monthPlayerSummary.map(([key, values]) => <tr key={key} className="border-t"><td className="p-2">{playerDisplayName(values.name, values.gameName)}</td><td className="p-2 text-center">{values.kills}</td><td className="p-2 text-center">{values.matches}</td><td className="p-2 text-center">{values.points.toFixed(1)}</td></tr>)}{monthPlayerSummary.length === 0 && <tr><td colSpan={4} className="p-3 text-muted-foreground">Sin datos</td></tr>}</tbody></table><p className="mt-2 text-xs text-muted-foreground">Jugador con más kills: {monthPlayerSummary[0] ? playerDisplayName(monthPlayerSummary[0][1].name, monthPlayerSummary[0][1].gameName) : '—'}</p></article>
            <article className="overflow-x-auto rounded-xl border bg-card p-3"><h2 className="mb-2 font-semibold">Estadísticas de jugador · {weekEntries.findIndex(([key]) => key === visibleWeek) >= 0 ? weekLabel(visibleWeek, weekEntries.findIndex(([key]) => key === visibleWeek)) : 'semana'}</h2><table className="w-full text-sm"><thead className="bg-muted"><tr><th className="p-2 text-left">Jugador</th><th className="p-2">Kills</th><th className="p-2">Partidas</th><th className="p-2">Puntos</th></tr></thead><tbody>{[...weekPlayerSummary.entries()].sort((a, b) => b[1].kills - a[1].kills).map(([key, values]) => <tr key={key} className="border-t"><td className="p-2">{playerDisplayName(values.name, values.gameName)}</td><td className="p-2 text-center">{values.kills}</td><td className="p-2 text-center">{values.matches}</td><td className="p-2 text-center">{values.points.toFixed(1)}</td></tr>)}{weekPlayerSummary.size === 0 && <tr><td colSpan={4} className="p-3 text-muted-foreground">Sin datos</td></tr>}</tbody></table></article>
            <article className="overflow-x-auto rounded-xl border bg-card p-3"><h2 className="mb-2 font-semibold">Estadísticas de horarios</h2><table className="w-full text-sm"><thead className="bg-muted"><tr><th className="p-2 text-left">Horario</th><th className="p-2">Kills</th><th className="p-2">Puntos</th></tr></thead><tbody>{hourlySummary.map((row) => <tr key={row.hour} className="border-t"><td className="p-2">{row.hour}:00 p. m.</td><td className="p-2 text-center">{row.kills}</td><td className="p-2 text-center">{row.points.toFixed(1)}</td></tr>)}<tr className="border-t bg-muted font-semibold"><td className="p-2">Total semana</td><td className="p-2 text-center">{hourlySummary.reduce((sum, row) => sum + row.kills, 0)}</td><td className="p-2 text-center">{hourlySummary.reduce((sum, row) => sum + row.points, 0).toFixed(1)}</td></tr></tbody></table></article>
        </section>}
        {isCurrentPeriod && canEdit && <CaptureIntake rosterName={roster.n} players={state.J} dates={dates} hours={activeHours} onApply={applyCapture} />}
        {!isCurrentPeriod && isArchivedMonth && <section className="space-y-3"><h2 className="font-semibold">Capturas históricas · {weekEntries.findIndex(([key]) => key === visibleWeek) >= 0 ? weekLabel(visibleWeek, weekEntries.findIndex(([key]) => key === visibleWeek)) : 'Sin semanas'}</h2>{archivedDates.map((date) => {
            const rosterRow = archivedRowsByDate.get(date)!;
            const positions = asSlots(rosterRow.sp);
            const players = monthPlayerRows.filter((row) => row.f === date);
            const editable = canEditArchived && Array.isArray(rosterRow.sp) && players.length > 0 && players.every((row) => Array.isArray(row.sk) && row.sk.length >= 8);
            return <article key={date} className="overflow-x-auto rounded-xl border bg-card p-3"><h3 className="mb-2 font-semibold capitalize">{displayDate(date)}</h3><table className="w-full min-w-[1050px] text-sm"><thead><tr className="bg-muted"><th className="p-2 text-left">Jugador / puesto</th>{HOURS.flatMap((hour) => [1, 2].map((room) => <th key={`${hour}-${room}`} className="p-2 text-center">{hour}:00 S{room}</th>))}<th className="p-2">Total</th></tr></thead><tbody>
                <tr className="border-t"><th className="p-2 text-left">Puesto</th>{positions.map((value, index) => <td key={index} className="p-1 text-center">{editable ? <input className={inputClass} type="number" min="1" max="25" value={value ?? ''} onChange={(event) => editArchivedPosition(date, index, event.target.value)} /> : value ?? '—'}</td>)}<td /></tr>
                {players.map((player, index) => { const kills = asSlots(player.sk); return <tr key={`${player.pi ?? player.j}-${index}`} className="border-t"><th className="p-2 text-left">{String(player.j ?? 'Jugador')}</th>{kills.map((value, slotIndex) => <td key={slotIndex} className="p-1 text-center">{editable ? <input className={inputClass} type="number" min="0" max="100" value={value ?? ''} onChange={(event) => editArchivedKills(date, player, slotIndex, event.target.value)} /> : value ?? '—'}</td>)}<td className="p-2 text-right">{kills.reduce<number>((sum, value) => sum + (value ?? 0), 0)}</td></tr>; })}
            </tbody></table>{canEditArchived && !editable && <p className="mt-2 text-xs text-muted-foreground">Esta fecha no tiene detalle por sala suficiente para editarse sin afectar la exactitud de los totales.</p>}</article>;
        })}{archivedDates.length === 0 && <p className="text-sm text-muted-foreground">No hay capturas archivadas para esta semana.</p>}</section>}
        {isCurrentPeriod && <section className="space-y-3"><h2 className="font-semibold">{weekEntries.findIndex(([key]) => key === visibleWeek) >= 0 ? weekLabel(visibleWeek, weekEntries.findIndex(([key]) => key === visibleWeek)) : 'Sin semanas'} <span className="text-sm font-normal text-muted-foreground">· selecciona un día para abrir su hoja</span></h2>{visibleDates.map((date, dateIndex) => {
            const day = defaultDay(draft.C[rosterId]?.[date] as CaptureDay | undefined);
            const players = [...ownPlayers, ...day.a.map((id) => state.J.find((player) => player.id === id)).filter((player): player is GamePlayer => Boolean(player))];
            const totalsBySlot = activeHours.flatMap((hour) => [1, 2].map((room) => {
                const slot = slotLabel(hour, room); const capture = day.s[slot] ?? {};
                const slotIndex = (hour - 7) * 2 + room - 1;
                const kills = Object.values(capture.k ?? {}).reduce<number>((sum, value) => sum + (value == null ? 0 : Number(value) || 0), 0);
                const killPoints = kills * Number(config.slotKills?.[slotIndex] ?? config.vk ?? 1);
                const position = Number(capture.p ?? 0);
                const positionPoints = position > 0 ? Number(config.pos?.[position - 1] ?? 0) : 0;
                return { slot, capture, kills, killPoints, positionPoints, total: killPoints + positionPoints };
            }));
            const dayKills = totalsBySlot.reduce((sum, slot) => sum + slot.kills, 0);
            const dayPoints = totalsBySlot.reduce((sum, slot) => sum + slot.total, 0);
            const initialOpenDate = visibleDates.includes(currentDate) ? currentDate : visibleDates[0];
            return <details key={date} open={date === initialOpenDate} className="rounded-xl border bg-card"><summary className="cursor-pointer list-none px-4 py-3"><span className="font-semibold capitalize">{displayDate(date)}</span><span className="ml-3 text-sm text-muted-foreground">{dayKills} kills · {dayPoints.toFixed(1)} pts</span></summary><article className="space-y-3 border-t p-3"><div className="overflow-x-auto"><table className="w-full min-w-[930px] text-sm"><thead><tr className="bg-muted"><th className="p-2 text-left">Jugador</th>{totalsBySlot.map((slot) => <th key={slot.slot} className="p-2 text-center">{slot.slot}</th>)}<th className="p-2 text-right">Kills</th></tr></thead><tbody>
                <tr className="border-t"><th className="p-2 text-left">Puesto</th>{totalsBySlot.map(({ slot, capture }) => <td key={slot} className="p-1 text-center"><input className={`${inputClass} w-16`} type="number" min="1" max="25" disabled={!canEdit} value={capture.p ?? ''} aria-label={`Puesto ${slot}`} onChange={(event) => updateCapture(date, slot, 'p', '', event.target.value)} /></td>)}<td className="p-2 text-right">{dayPoints.toFixed(1)} pts</td></tr>
                {players.map((player) => { const displayName = playerDisplayName(player.n, player.game_name); return <tr key={player.id} className="border-t"><th className="p-2 text-left">{displayName}{player.r !== rosterId && <span className="ml-2 rounded-full border px-2 py-0.5 text-xs">Apoyo</span>}{canEdit && player.r !== rosterId && <button className="ml-1 text-destructive" aria-label={`Quitar apoyo ${displayName}`} onClick={() => removeSupport(date, player.id)}>×</button>}</th>{totalsBySlot.map(({ slot, capture }) => <td key={slot} className="p-1 text-center"><input className={inputClass} type="number" min="0" max="100" disabled={!canEdit} value={capture.k?.[player.id] ?? ''} aria-label={`Kills ${displayName} ${slot}`} onChange={(event) => updateCapture(date, slot, 'k', player.id, event.target.value)} /></td>)}<td className="p-2 text-right">{totalsBySlot.reduce((sum, item) => sum + (Number(item.capture.k?.[player.id]) || 0), 0)}</td></tr>; })}
                <tr className="border-t bg-muted/40"><th className="p-2 text-left">Kills squad</th>{totalsBySlot.map((slot) => <td key={slot.slot} className="p-2 text-center">{slot.kills} · {slot.total.toFixed(1)} pts</td>)}<td className="p-2 text-right">{dayKills} · {dayPoints.toFixed(1)} pts</td></tr>
            </tbody></table></div>
            {canEdit && <div className="flex flex-wrap gap-2"><select className="rounded-md border bg-background px-3 py-2 text-sm" value={supportByDate[date] ?? ''} onChange={(event) => setSupportByDate((current) => ({ ...current, [date]: event.target.value }))}><option value="">Agregar jugador de apoyo</option>{otherPlayers.filter((player) => !day.a.includes(player.id)).map((player) => <option key={player.id} value={player.id}>{playerDisplayName(player.n, player.game_name)} · {state.R.find((item) => item.id === player.r)?.n ?? 'Sin roster'}</option>)}</select><button className="rounded border px-3 py-2 text-sm" disabled={!supportByDate[date]} onClick={() => addSupport(date)}>Agregar apoyo</button></div>}
        </article></details>;
        })}</section>}
    </main>;
}
