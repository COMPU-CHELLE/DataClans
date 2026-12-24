import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { mythicRequest, useMythicState } from '../state-context';
import type { GamePlayer, MythicState } from '../types';
import { playerDisplayName } from '../player-name';

type Availability = { player_id: string; hour: number; name: string; game_name: string | null; roster_id: string; roster_name: string; username?: string | null; played_on?: string; attendance_status?: 'no_show' | 'permission' | null };
type KillReport = { id: number; player_id: string; played_on: string; hour: number; room: number; kills: number; placement: number | null; status: string; official_kills: number | null; target_roster_id: string; home_roster_id?: string; name: string; game_name: string | null; roster_name: string; username?: string | null };
type SlotPosition = { played_on: string; roster_id: string; hour: number; room: number; placement: number | null };
type SupportPlayer = { player_id: string; name: string; game_name: string | null; roster_id: string; roster_name: string; account_role: 'admin' | 'manager' };
type PlayerTools = { availability: Availability[]; slotPositions: SlotPosition[]; supportPlayers: SupportPlayer[]; reports: KillReport[]; rosters: { id: string; n: string }[]; playerId: string | null; attendanceStats: { voted_slots: number; no_show: number; permission: number; attended: number; rate: number | null } | null; csrf: string };
type TournamentPlayer = { id: string; country: string; tiktok: string };

const HOURS = [7, 8, 9, 10];
const COUNTRIES = [
    ['VE', '🇻🇪 Venezuela'], ['CO', '🇨🇴 Colombia'], ['MX', '🇲🇽 México'], ['US', '🇺🇸 Estados Unidos'],
    ['PE', '🇵🇪 Perú'], ['AR', '🇦🇷 Argentina'], ['CL', '🇨🇱 Chile'], ['EC', '🇪🇨 Ecuador'],
    ['BR', '🇧🇷 Brasil'], ['BO', '🇧🇴 Bolivia'], ['GT', '🇬🇹 Guatemala'], ['HN', '🇭🇳 Honduras'],
    ['SV', '🇸🇻 El Salvador'], ['NI', '🇳🇮 Nicaragua'], ['CR', '🇨🇷 Costa Rica'], ['PA', '🇵🇦 Panamá'],
    ['DO', '🇩🇴 Rep. Dominicana'], ['PR', '🇵🇷 Puerto Rico'], ['ES', '🇪🇸 España'], ['OTHER', '🌐 Otro'],
] as const;
const flagFor = (country: string) => COUNTRIES.find(([code]) => code === country)?.[1].split(' ')[0] ?? '🌐';
const inputClass = 'rounded-md border border-input bg-background px-3 py-2 text-sm';
const hourLabel = (hour: number) => `${hour}:00 p. m.`;
const todayInBogota = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const attendanceKey = (rosterId: string, hour: number, playerId: string) => `${rosterId}|${hour}|${playerId}`;

function TournamentRegistration({ players }: { players: GamePlayer[] }) {
    const [open, setOpen] = useState(false);
    const [teamName, setTeamName] = useState('Mythic Shadows - Delta');
    const [tag, setTag] = useState('мѕ・');
    const [region, setRegion] = useState('');
    const [manager, setManager] = useState('');
    const [roster, setRoster] = useState<TournamentPlayer[]>(Array.from({ length: 4 }, () => ({ id: '', country: '', tiktok: '' })));
    const [output, setOutput] = useState('');
    const activePlayers = players.filter((player) => player.e);
    const updatePlayer = (index: number, playerId: string) => {
        const player = activePlayers.find((item) => item.id === playerId);
        setRoster((current) => current.map((item, row) => row === index ? { ...item, id: playerId, tiktok: player?.socials?.tiktok ?? '' } : item));
    };
    const updateRow = (index: number, field: 'country' | 'tiktok', value: string) => setRoster((current) => current.map((item, row) => row === index ? { ...item, [field]: value } : item));
    const generate = () => {
        const selected = roster.map((entry, index) => ({ entry, index, player: activePlayers.find((player) => player.id === entry.id) })).filter((row): row is { entry: TournamentPlayer; index: number; player: GamePlayer } => Boolean(row.player));
        if (!selected.length) return toast.error('Selecciona al menos un jugador para el torneo');
        const lines = ['𝔽𝕠𝕣𝕞𝕒𝕥𝕠 𝕕𝕖 𝕀𝕟𝕤𝕔𝕣𝕚𝕡𝕔𝕚𝕠𝕟', '|  𝑇𝑒𝑎𝑚 𝑁𝑎𝑚𝑒: ' + teamName, '| 𝑇𝑎𝑔: ' + tag, '| 𝑅𝑒𝑔𝑖𝑜𝑛: ' + region, '| 𝑀𝑎𝑛𝑎𝑔𝑒𝑟/𝐿𝑖𝑑𝑒𝑟 : ' + manager, '', '𝗣𝗟𝗔𝗬𝗘𝗥𝗦'];
        selected.forEach(({ entry, index, player }, position) => {
            const nick = (player.game_name || player.n).trim();
            const taggedNick = nick.startsWith(tag) ? nick : tag + nick;
            const fancy = String(position + 1).replace(/\d/g, (digit) => '𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵'[Number(digit)]);
            const tiktok = String(entry.tiktok || player.socials?.tiktok || '').replace(/^@/, '');
            lines.push(`𝗣${fancy}. (${flagFor(entry.country)}) ➺ (${taggedNick})`, `> 𝐔𝐢𝐝 : ${player.uid || ''}`, `> 𝐓𝐤: ${tiktok}`);
        });
        setOutput(lines.join('\n'));
    };

    return <section className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Torneo</h2><p className="text-sm text-muted-foreground">Prepara el formato de inscripción con los datos de las fichas de jugador.</p></div><button className="rounded border px-3 py-2 text-sm" onClick={() => setOpen((value) => !value)}>{open ? 'Cerrar' : 'Abrir formato'}</button></div>
        {open && <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <label className="grid gap-1 text-sm">Team Name<input className={inputClass} value={teamName} onChange={(event) => setTeamName(event.target.value)} /></label>
                <label className="grid gap-1 text-sm">Tag<input className={inputClass} value={tag} onChange={(event) => setTag(event.target.value)} /></label>
                <label className="grid gap-1 text-sm">Región<input className={inputClass} value={region} onChange={(event) => setRegion(event.target.value)} placeholder="LATAM" /></label>
                <label className="grid gap-1 text-sm">Manager / Líder<input className={inputClass} value={manager} onChange={(event) => setManager(event.target.value)} /></label>
            </div>
            <div className="space-y-2">{roster.map((entry, index) => <div key={index} className="grid items-end gap-2 sm:grid-cols-[3rem_minmax(12rem,2fr)_minmax(8rem,1fr)_minmax(9rem,1fr)]">
                <strong className="pb-2">P{index + 1}</strong>
                <label className="grid gap-1 text-sm">Jugador<select className={inputClass} value={entry.id} onChange={(event) => updatePlayer(index, event.target.value)}><option value="">Selecciona jugador</option>{activePlayers.map((player) => <option key={player.id} value={player.id}>{playerDisplayName(player.n, player.game_name)}{player.uid ? ` · ${player.uid}` : ''}</option>)}</select></label>
                <label className="grid gap-1 text-sm">País<select className={inputClass} value={entry.country} onChange={(event) => updateRow(index, 'country', event.target.value)}><option value="">Selecciona</option>{COUNTRIES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
                <label className="grid gap-1 text-sm">TikTok<input className={inputClass} value={entry.tiktok || activePlayers.find((player) => player.id === entry.id)?.socials?.tiktok || ''} placeholder="usuario" onChange={(event) => updateRow(index, 'tiktok', event.target.value)} /></label>
            </div>)}</div>
            <div className="flex flex-wrap gap-2"><button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={generate}>Generar inscripción</button><button className="rounded border px-4 py-2 text-sm disabled:opacity-50" disabled={!output} onClick={() => { void navigator.clipboard.writeText(output).then(() => toast.success('Inscripción copiada')).catch(() => toast.error('No se pudo copiar')); }}>Copiar formato</button></div>
            {output && <label className="grid gap-1 text-sm">Vista previa<textarea className={`${inputClass} font-mono`} rows={14} readOnly value={output} /></label>}
        </>}
    </section>;
}

export default function AttendanceView() {
    const { state, access, setState } = useMythicState();
    const [tools, setTools] = useState<PlayerTools | null>(null);
    const [rosterFilter, setRosterFilter] = useState('');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [slots, setSlots] = useState<Record<string, string>>({});
    const [link, setLink] = useState('');
    const [supportQueries, setSupportQueries] = useState<Record<string, string>>({});
    const [supportSelections, setSupportSelections] = useState<Record<string, string>>({});
    const [supportHours, setSupportHours] = useState<Record<string, number[]>>({});
    const [supportRows, setSupportRows] = useState<Availability[]>([]);
    const [reportDate, setReportDate] = useState(todayInBogota);
    const [reportKillsBySlot, setReportKillsBySlot] = useState<Record<string, string>>({});
    const [reportPositionsBySlot, setReportPositionsBySlot] = useState<Record<string, string>>({});
    const [reportSupportBySlot, setReportSupportBySlot] = useState<Record<string, { enabled: boolean; rosterId: string }>>({});
    const [editingReportDate, setEditingReportDate] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [reviewingAttendance, setReviewingAttendance] = useState<string | null>(null);

    const refresh = async () => setTools(await mythicRequest<PlayerTools>('/api/player-tools'));
    useEffect(() => {
        let active = true;
        let firstAttempt = true;
        const load = async () => {
            try {
                const result = await mythicRequest<PlayerTools>('/api/player-tools');
                if (active) setTools(result);
            } catch (cause) {
                if (active && firstAttempt) toast.error(cause instanceof Error ? cause.message : 'No se pudo cargar Asistencia');
            } finally {
                firstAttempt = false;
            }
        };
        void load();
        const timer = window.setInterval(() => { void load(); }, 15000);
        return () => { active = false; window.clearInterval(timer); };
    }, []);
    const allPlayers = state?.J ?? [];
    const playerRosterId = allPlayers.find((player) => player.id === tools?.playerId)?.r ?? '';
    const supportRosterOptions = (tools?.rosters ?? state?.R ?? []).filter((roster) => roster.id !== playerRosterId);
    const configuredHours = Array.isArray(state?.cfg.activeHours) ? state.cfg.activeHours as boolean[] : [true, true, true, true];
    const reportHours = HOURS.filter((_, index) => configuredHours[index] !== false);
    const allAvailability = useMemo(() => [...(tools?.availability ?? []), ...supportRows], [supportRows, tools]);
    const visibleAvailability = useMemo(() => allAvailability.filter((row) => !rosterFilter || row.roster_id === rosterFilter), [allAvailability, rosterFilter]);
    const rosterIds = [...new Set(visibleAvailability.map((row) => row.roster_id))];
    const canCreateLink = access?.role === 'admin' || access?.permissions?.['state.edit'] === true;
    const canEdit = access?.role === 'admin' || access?.permissions?.['state.edit'] === true;

    useEffect(() => {
        if (!canCreateLink) return;
        let current = true;
        void mythicRequest<{ url: string }>('/api/player-tools/attendance-link', 'POST', {})
            .then((result) => { if (current) setLink(result.url); })
            .catch(() => { if (current) setLink(''); });
        return () => { current = false; };
    }, [canCreateLink]);

    const createLink = async () => {
        setBusy(true);
        try {
            const result = await mythicRequest<{ url: string }>('/api/player-tools/attendance-link', 'POST', {});
            setLink(result.url);
            await navigator.clipboard.writeText(result.url);
            toast.success('Enlace copiado al portapapeles');
        } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo crear el enlace'); }
        finally { setBusy(false); }
    };

    const eligibleSupportHours = (playerId: string, rosterId: string) => HOURS.filter((hour) => {
        const alreadyInDestination = allAvailability.some((row) => row.player_id === playerId && row.roster_id === rosterId && row.hour === hour);
        const selectedSomewhere = allAvailability.some((row) => row.player_id === playerId && row.hour === hour && selected.has(attendanceKey(row.roster_id, hour, row.player_id)));
        const votedElsewhere = (tools?.availability ?? []).some((row) => row.player_id === playerId && row.hour === hour && row.roster_id !== rosterId);
        const linkedManagerOrAdmin = (tools?.supportPlayers ?? []).some((row) => row.player_id === playerId);
        return !alreadyInDestination && !selectedSomewhere && (votedElsewhere || linkedManagerOrAdmin);
    });

    const addSupport = (rosterId: string) => {
        const playerId = supportSelections[rosterId];
        const player = allPlayers.find((item) => item.id === playerId && item.e);
        const roster = state?.R.find((item) => item.id === rosterId);
        if (!player || !roster) return toast.error('Selecciona un jugador y roster');
        const hours = (supportHours[rosterId] ?? []).filter((hour) => eligibleSupportHours(player.id, roster.id).includes(hour));
        if (!hours.length) return toast.error('Marca al menos una hora disponible para este jugador');
        const addedRows = hours.map((hour): Availability => ({ player_id: player.id, hour, name: player.n, game_name: player.game_name, roster_id: roster.id, roster_name: roster.n }));
        setSupportRows((current) => [...current, ...addedRows]);
        setSelected((current) => { const next = new Set(current); addedRows.forEach((row) => next.add(attendanceKey(row.roster_id, row.hour, row.player_id))); return next; });
        setSupportSelections((current) => ({ ...current, [rosterId]: '' }));
        setSupportQueries((current) => ({ ...current, [rosterId]: '' }));
        setSupportHours((current) => ({ ...current, [rosterId]: [] }));
    };

    const toggle = (rosterId: string, hour: number, playerId: string) => {
        const key = attendanceKey(rosterId, hour, playerId);
        setSelected((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
    };
    const reviewAttendance = async (row: Availability, status: 'no_show' | 'permission') => {
        if (!canEdit || !row.played_on) return;
        const key = attendanceKey(row.roster_id, row.hour, row.player_id);
        const nextStatus = row.attendance_status === status ? null : status;
        setReviewingAttendance(key);
        try {
            await mythicRequest('/api/player-tools/attendance-review', 'PUT', { player_id: row.player_id, played_on: row.played_on, hour: row.hour, status: nextStatus });
            await refresh();
            toast.success(nextStatus === 'no_show' ? 'Marcado como no asistió' : nextStatus === 'permission' ? 'Permiso registrado' : 'Evaluación quitada');
        } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la evaluación'); }
        finally { setReviewingAttendance(null); }
    };
    const selectedRows = (rosterId: string, hour: number) => visibleAvailability.filter((row) => row.roster_id === rosterId && row.hour === hour && selected.has(attendanceKey(rosterId, hour, row.player_id)));
    const copyGroup = async (rosterId: string, hour: number) => {
        const rows = selectedRows(rosterId, hour);
        if (!rows.length) return toast.error('Marca al menos un jugador');
        const slot = slots[`${rosterId}|${hour}`] || '—';
        const message = [rows[0].roster_name, `${hourLabel(hour)} 🇲🇽 - Slot ${slot}`, ...rows.map((row) => `- @${row.game_name || row.name}`)].join('\n');
        try { await navigator.clipboard.writeText(message); toast.success('Grupo copiado para WhatsApp'); } catch { toast.error('No se pudo copiar el grupo'); }
    };
    const copyRoster = async (rosterId: string) => {
        const rows = visibleAvailability.filter((row) => row.roster_id === rosterId);
        const blocks = HOURS.map((hour) => {
            const players = selectedRows(rosterId, hour);
            return players.length ? [`${hourLabel(hour)} 🇲🇽 - Slot ${slots[`${rosterId}|${hour}`] || '—'}`, ...players.map((player) => `- @${player.game_name || player.name}`)].join('\n') : '';
        }).filter(Boolean);
        if (!blocks.length) return toast.error('Marca jugadores de este roster para generar la lista');
        try { await navigator.clipboard.writeText([rows[0]?.roster_name, ...blocks].join('\n\n')); toast.success('Lista del roster copiada para WhatsApp'); } catch { toast.error('No se pudo copiar la lista'); }
    };
    const submitKills = async () => {
        const existingForDate = (tools?.reports ?? []).filter((report) => report.played_on === reportDate);
        if (existingForDate.length && editingReportDate !== reportDate) return toast.error('Ya registraste kills para esta fecha. Usa “Editar día” en tus reportes para corregirlos.');
        const kills = Object.fromEntries(reportHours.map((hour) => [hour, Object.fromEntries([1, 2].map((room) => [room, Number(reportKillsBySlot[`${hour}|${room}`] || 0)]))]));
        const support_rosters: Record<number, Record<number, string>> = {};
        for (const [slot, selection] of Object.entries(reportSupportBySlot)) {
            if (!selection.enabled) continue;
            if (!selection.rosterId) return toast.error('Selecciona el roster que apoyaste en cada sala marcada.');
            const [hour, room] = slot.split('|').map(Number);
            support_rosters[hour] = { ...(support_rosters[hour] ?? {}), [room]: selection.rosterId };
        }
        const positions = Object.fromEntries(reportHours.map((hour) => [hour, Object.fromEntries([1, 2].map((room) => {
            const slot = `${hour}|${room}`;
            const edited = reportPositionsBySlot[slot];
            const report = (tools?.reports ?? []).find((item) => item.played_on === reportDate && item.hour === hour && item.room === room);
            const targetRosterId = reportSupportBySlot[slot]?.enabled ? reportSupportBySlot[slot].rosterId : report?.target_roster_id || playerRosterId;
            const saved = report?.placement ?? tools?.slotPositions.find((item) => item.played_on === reportDate && item.roster_id === targetRosterId && item.hour === hour && item.room === room)?.placement ?? null;
            return [room, edited === undefined ? saved : edited === '' ? null : Number(edited)];
        }))]));
        setBusy(true);
        try {
            await mythicRequest('/api/player-tools/kills/batch', 'PUT', { date: reportDate, kills, positions, support_rosters });
            setEditingReportDate(null); setReportKillsBySlot({}); setReportPositionsBySlot({}); setReportSupportBySlot({}); await refresh(); toast.success(existingForDate.length ? 'Reporte diario actualizado para revisión' : 'Kills del día reportadas para revisión');
        } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudieron registrar las bajas'); }
        finally { setBusy(false); }
    };
    const editReport = (report: KillReport) => {
        const values: Record<string, string> = {};
        const positions: Record<string, string> = {};
        const support: Record<string, { enabled: boolean; rosterId: string }> = {};
        (tools?.reports ?? []).filter((item) => item.played_on === report.played_on).forEach((item) => {
            const slotKey = `${item.hour}|${item.room}`;
            values[slotKey] = String(item.kills);
            if (item.placement != null) positions[slotKey] = String(item.placement);
            support[slotKey] = { enabled: item.target_roster_id !== playerRosterId, rosterId: item.target_roster_id !== playerRosterId ? item.target_roster_id : '' };
        });
        setReportDate(report.played_on); setReportKillsBySlot(values); setReportPositionsBySlot(positions); setReportSupportBySlot(support); setEditingReportDate(report.played_on);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const cancelReportEdit = () => { setEditingReportDate(null); setReportPositionsBySlot({}); setReportSupportBySlot({}); };
    const confirmReports = async (reports: KillReport[]) => {
        let confirmedCount = 0;
        try {
            for (const report of reports) {
                await mythicRequest('/api/player-tools/confirm-report', 'POST', { report_id: report.id, kills: report.kills });
                confirmedCount += 1;
            }
        } catch (cause) {
            const latest = await mythicRequest<{ state: MythicState | null }>('/api/state');
            if (latest.state) setState(latest.state);
            await refresh();
            if (confirmedCount > 0) {
                throw new Error(`${confirmedCount} reporte(s) se confirmaron antes del error. ${cause instanceof Error ? cause.message : 'No se pudieron confirmar los reportes restantes.'}`);
            }
            throw cause;
        }

        const latest = await mythicRequest<{ state: MythicState | null }>('/api/state');
        if (latest.state) setState(latest.state);
        await refresh();
        toast.success(confirmedCount === 1 ? 'Reporte aplicado a la hoja del roster' : `${confirmedCount} reportes aplicados a la hoja del roster`);
    };

    if (!state || !access) return <main className="p-5 text-sm text-muted-foreground">Asistencia estará disponible cuando termine la inicialización de los datos del clan.</main>;
    // attendanceStats solo se entrega para cuentas de jugador. Sirve como
    // respaldo si el rol del payload quedó momentáneamente desfasado al cargar.
    const isPlayerView = access.role === 'player' || tools?.attendanceStats != null;
    if (isPlayerView) return <main className="mythic-attendance w-full space-y-5 p-4">
        <header><h1 className="text-xl font-bold">Asistencia</h1><p className="text-sm text-muted-foreground">Selecciona la fecha de la partida para reportar las bajas, incluso si las registras después de medianoche.</p></header>
            <section className="space-y-4 rounded-xl border bg-card p-4"><div className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-sm">Fecha de la partida<input className={inputClass} type="date" max={todayInBogota()} value={reportDate} disabled={editingReportDate !== null} onChange={(event) => { setReportDate(event.target.value); setReportKillsBySlot({}); setReportPositionsBySlot({}); setReportSupportBySlot({}); }} /></label><p className="text-sm text-muted-foreground">Completa las kills y la posición de cada sala. Si apoyaste otro roster, márcalo en esa sala y selecciónalo.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="bg-muted"><tr><th className="p-2 text-left">HORA</th>{reportHours.map((hour) => <th key={`${hour}-hour`} colSpan={2} className="p-2 text-center">{hour}</th>)}<th className="p-2 text-right">TOTAL</th></tr><tr><th className="p-2 text-left">SALAS</th>{reportHours.flatMap((hour) => [1, 2].map((room) => <th key={`${hour}-${room}-room`} className="p-2 text-center">S{room}</th>))}<th /></tr></thead><tbody><tr className="border-t"><th className="p-2 text-left">KILLS</th>{reportHours.flatMap((hour) => [1, 2].map((room) => { const slotKey = `${hour}|${room}`; const report = (tools?.reports ?? []).find((item) => item.played_on === reportDate && item.hour === hour && item.room === room); const canEditPending = Boolean(report && report.status === 'pending' && editingReportDate === reportDate); const locked = Boolean(report && !canEditPending) || Boolean((tools?.reports ?? []).some((item) => item.played_on === reportDate) && editingReportDate !== reportDate); const value = canEditPending ? reportKillsBySlot[slotKey] ?? String(report?.kills ?? 0) : report ? String(report.kills) : reportKillsBySlot[slotKey] ?? ''; const support = reportSupportBySlot[slotKey] ?? { enabled: false, rosterId: "" }; const targetRosterId = support.enabled ? support.rosterId : report?.target_roster_id || playerRosterId; const savedPosition = report?.placement ?? tools?.slotPositions.find((item) => item.played_on === reportDate && item.roster_id === targetRosterId && item.hour === hour && item.room === room)?.placement ?? null; const positionValue = reportPositionsBySlot[slotKey] ?? (savedPosition === null ? "" : String(savedPosition)); return <td key={`${hour}-${room}-kills`} className="p-2 text-center"><div className="grid justify-items-center gap-1"><input className={`${inputClass} w-20 text-center`} type="number" min="0" max="100" value={value} disabled={busy || locked} onChange={(event) => setReportKillsBySlot((current) => ({ ...current, [slotKey]: event.target.value }))} aria-label={`Kills ${hour}:00 S${room}`} /><label className="grid justify-items-center gap-0.5 text-xs">Posición<input className={`${inputClass} w-20 text-center`} type="number" min="1" max="25" value={positionValue} disabled={busy || locked} onChange={(event) => setReportPositionsBySlot((current) => ({ ...current, [slotKey]: event.target.value }))} aria-label={`Posición ${hour}:00 S${room}`} /></label><label className="inline-flex items-center gap-1 text-xs"><input type="checkbox" checked={support.enabled} disabled={busy || locked} onChange={(event) => setReportSupportBySlot((current) => ({ ...current, [slotKey]: { enabled: event.target.checked, rosterId: current[slotKey]?.rosterId ?? "" } }))} />Apoyo</label>{support.enabled && <select className="max-w-32 rounded border bg-background px-2 py-1 text-xs" value={support.rosterId} disabled={busy || locked} aria-label={`Roster apoyado ${hour}:00 S${room}`} onChange={(event) => setReportSupportBySlot((current) => ({ ...current, [slotKey]: { enabled: true, rosterId: event.target.value } }))}><option value="">Selecciona roster</option>{supportRosterOptions.map((roster) => <option key={roster.id} value={roster.id}>{roster.n}</option>)}</select>}</div></td>; }))}<td className="p-2 text-right font-semibold">{reportHours.reduce((sum, hour) => sum + [1, 2].reduce((roomSum, room) => { const slotKey = `${hour}|${room}`; const report = (tools?.reports ?? []).find((item) => item.played_on === reportDate && item.hour === hour && item.room === room); const canEditPending = Boolean(report && report.status === 'pending' && editingReportDate === reportDate); return roomSum + Number(canEditPending ? reportKillsBySlot[slotKey] ?? report?.kills ?? 0 : report?.kills ?? reportKillsBySlot[slotKey] ?? 0); }, 0), 0)}</td></tr></tbody></table></div><div className="flex flex-wrap gap-2"><button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={busy || !reportDate || Boolean((tools?.reports ?? []).some((report) => report.played_on === reportDate) && editingReportDate !== reportDate)} onClick={() => void submitKills()}>{busy ? 'Guardando…' : editingReportDate ? 'Guardar edición del día' : 'Registrar kills del día'}</button>{editingReportDate && <button className="rounded border px-4 py-2 text-sm" onClick={cancelReportEdit}>Cancelar edición</button>}</div>{(tools?.reports ?? []).some((report) => report.played_on === reportDate) && editingReportDate !== reportDate && <p className="text-xs text-muted-foreground">Esta fecha ya fue reportada; usa “Editar día” en la lista para corregirla.</p>}</section>
        {tools?.attendanceStats && <section className="space-y-3 rounded-xl border bg-card p-4"><div><h2 className="font-semibold">Mi asistencia</h2><p className="text-sm text-muted-foreground">Resumen de tus horarios votados y evaluaciones de asistencia.</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><AttendanceStat label="Horarios votados" value={tools.attendanceStats.voted_slots} /><AttendanceStat label="Asistencias estimadas" value={tools.attendanceStats.attended} /><AttendanceStat label="No asistió" value={tools.attendanceStats.no_show} /><AttendanceStat label="Con permiso" value={tools.attendanceStats.permission} /><AttendanceStat label="Calificación" value={tools.attendanceStats.rate === null ? '—' : `${tools.attendanceStats.rate}%`} /></div><p className="text-xs text-muted-foreground">La calificación descuenta las marcas “No asistió” y excluye los permisos. Los horarios sin observación cuentan como asistencia.</p></section>}
        <ReportsTable reports={tools?.reports ?? []} onEdit={editReport} hours={reportHours} />
    </main>;

    const reports = (tools?.reports ?? []).filter((report) => report.status === 'pending' && (!rosterFilter || state.J.find((player) => player.id === report.player_id)?.r === rosterFilter));
    return <main className="mythic-attendance w-full space-y-5 p-4">
        <header><h1 className="text-xl font-bold">Asistencia y grupos</h1><p className="text-sm text-muted-foreground">Organiza jugadores disponibles por roster, horario y slot.</p></header>
        <TournamentRegistration players={allPlayers} />
        <section className="space-y-4 rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-end gap-3">{canCreateLink && <button className="rounded bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={busy} onClick={() => void createLink()}>{busy ? 'Cargando enlace…' : 'Copiar enlace permanente'}</button>}{link && <input className={`${inputClass} min-w-64 flex-1`} readOnly value={link} aria-label="Enlace permanente de votación para todos los rosters" />}</div>
            <p className="text-sm text-muted-foreground">Un solo enlace para todos los rosters. La votación se activa cada día a las 6:00 a. m. y cierra una hora antes de la primera sala, hora de Ciudad de México. El roster se toma de la ficha del jugador y cada registro queda guardado con la fecha local del día.</p>
        </section>
        {rosterIds.length === 0 && <section className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Todavía no hay jugadores que hayan votado por un horario.</section>}
        {rosterIds.map((rosterId) => {
            const rows = visibleAvailability.filter((row) => row.roster_id === rosterId);
            const rosterName = rows[0]?.roster_name || state.R.find((item) => item.id === rosterId)?.n || 'Roster';
            const query = supportQueries[rosterId] ?? '';
            const pickedPlayerId = supportSelections[rosterId] ?? '';
            const pickedHours = supportHours[rosterId] ?? [];
            const candidateMap = new Map<string, { player_id: string; name: string; game_name: string | null; roster_name: string; account_role?: 'admin' | 'manager' }>();
            (tools?.availability ?? []).forEach((candidate) => {
                if (allPlayers.some((player) => player.id === candidate.player_id && player.e)) candidateMap.set(candidate.player_id, candidate);
            });
            (tools?.supportPlayers ?? []).forEach((candidate) => candidateMap.set(candidate.player_id, candidate));
            const candidates = [...candidateMap.values()].filter((candidate) => eligibleSupportHours(candidate.player_id, rosterId).length > 0);
            const matches = query.trim() ? candidates.filter((candidate) => [candidate.name, candidate.game_name, candidate.player_id].some((value) => value?.toLocaleLowerCase().includes(query.toLocaleLowerCase()))).slice(0, 10) : [];
            const playerHours = pickedPlayerId ? eligibleSupportHours(pickedPlayerId, rosterId) : [];
            return <section key={rosterId} className="space-y-3 rounded-xl border bg-card p-4"><div className="flex flex-wrap items-end gap-3"><h2 className="mr-auto pb-2 font-semibold">{rosterName}</h2><label className="relative grid min-w-52 flex-1 gap-1 text-xs">Buscar jugador<input className={inputClass} value={query} onChange={(event) => { setSupportQueries((current) => ({ ...current, [rosterId]: event.target.value })); setSupportSelections((current) => ({ ...current, [rosterId]: '' })); setSupportHours((current) => ({ ...current, [rosterId]: [] })); }} placeholder="Nombre, nick o UID" />{matches.length > 0 && <span className="absolute top-full z-20 mt-1 max-h-52 w-full overflow-auto rounded-md border bg-card shadow">{matches.map((player) => <button type="button" key={player.player_id} className="block w-full px-3 py-2 text-left hover:bg-muted" onClick={() => { setSupportSelections((current) => ({ ...current, [rosterId]: player.player_id })); setSupportQueries((current) => ({ ...current, [rosterId]: playerDisplayName(player.name, player.game_name) })); setSupportHours((current) => ({ ...current, [rosterId]: [] })); }}>{playerDisplayName(player.name, player.game_name)} · {player.roster_name}{player.account_role ? ` · ${player.account_role}` : ''}</button>)}</span>}</label><fieldset className="grid gap-1"><legend className="mb-1 text-xs">Horas de apoyo</legend><div className="flex h-10 items-center gap-2">{HOURS.map((hour) => <label key={hour} className="flex items-center gap-1 text-xs"><input type="checkbox" disabled={!pickedPlayerId || !playerHours.includes(hour)} checked={pickedHours.includes(hour)} onChange={(event) => setSupportHours((current) => ({ ...current, [rosterId]: event.target.checked ? [...(current[rosterId] ?? []), hour] : (current[rosterId] ?? []).filter((item) => item !== hour) }))} />{hour}</label>)}</div></fieldset><button className="h-10 rounded border px-3 text-sm disabled:opacity-50" disabled={!pickedPlayerId || pickedHours.length === 0} onClick={() => addSupport(rosterId)}>Agregar apoyo</button><button className="h-10 rounded bg-primary px-3 text-sm text-primary-foreground" onClick={() => void copyRoster(rosterId)}>Generar lista WhatsApp</button></div><div className="grid gap-3 xl:grid-cols-4">{HOURS.map((hour) => {
                const hourRows = rows.filter((row) => row.hour === hour);
                const slotKey = `${rosterId}|${hour}`;
                return <article key={hour} className="space-y-3 rounded-lg border p-3"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{hourLabel(hour)}</h3><label className="flex items-center gap-1 text-xs">Slot<input className={`${inputClass} w-16`} value={slots[slotKey] ?? ''} onChange={(event) => setSlots((current) => ({ ...current, [slotKey]: event.target.value }))} /></label></div><p className="text-xs text-muted-foreground">{hourRows.length} disponibles</p>{hourRows.map((row) => { const key = attendanceKey(rosterId, hour, row.player_id); return <div key={row.player_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 text-sm last:border-0"><label className="flex min-w-40 flex-1 items-center gap-2"><input type="checkbox" checked={selected.has(key)} onChange={() => toggle(rosterId, hour, row.player_id)} /><span>{playerDisplayName(row.name, row.game_name)}</span></label>{canEdit && row.played_on && <div className="flex items-center gap-3 text-xs"><label className="inline-flex items-center gap-1"><input type="checkbox" disabled={reviewingAttendance === key} checked={row.attendance_status === 'no_show'} onChange={() => void reviewAttendance(row, 'no_show')} />No asistió</label><label className="inline-flex items-center gap-1"><input type="checkbox" disabled={reviewingAttendance === key} checked={row.attendance_status === 'permission'} onChange={() => void reviewAttendance(row, 'permission')} />Permiso</label></div>}</div>; })}{hourRows.length === 0 && <p className="text-sm text-muted-foreground">Sin disponibilidad</p>}<button className="rounded bg-primary px-3 py-1.5 text-xs text-primary-foreground" onClick={() => void copyGroup(rosterId, hour)}>Generar lista WhatsApp</button></article>;
            })}</div></section>;
        })}
        {canEdit && <ReportsTable reports={reports} onConfirm={confirmReports} />}
    </main>;
}

function AttendanceStat({ label, value }: { label: string; value: number | string }) {
    return <div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></div>;
}

function ReportsTable({ reports, onEdit, onConfirm, hours = HOURS }: { reports: KillReport[]; onEdit?: (report: KillReport) => void; onConfirm?: (reports: KillReport[]) => Promise<void>; hours?: number[] }) {
    const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
    const applyReports = async (groupId: string, groupedReports: KillReport[]) => {
        if (!onConfirm) return;
        setBusyGroupId(groupId);
        try { await onConfirm(groupedReports); }
        catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo aplicar el reporte'); }
        finally { setBusyGroupId(null); }
    };
    if (onEdit) {
        const byDate = new Map<string, KillReport[]>();
        reports.forEach((report) => byDate.set(report.played_on, [...(byDate.get(report.played_on) ?? []), report]));
        const orderedDays = [...byDate.entries()].sort(([left], [right]) => right.localeCompare(left));
        const dateLabel = (value: string) => new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
        return <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Mis reportes de bajas</h2><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead className="bg-muted"><tr><th rowSpan={2} className="p-2 text-left">FECHA</th>{hours.map((hour) => <th key={hour} colSpan={3} className="p-2 text-center">{hour}</th>)}<th rowSpan={2} className="p-2 text-right">TOTAL</th><th rowSpan={2} className="p-2">ESTADO</th><th rowSpan={2} className="p-2">ACCIÓN</th></tr><tr>{hours.flatMap((hour) => ['S1', 'S2', 'T'].map((label) => <th key={`${hour}-${label}`} className="p-2 text-center">{label}</th>))}</tr></thead><tbody>{orderedDays.map(([date, dayReports]) => {
            const cell = (hour: number, room: number) => dayReports.find((report) => report.hour === hour && report.room === room);
            const kills = (report?: KillReport) => report ? Number(report.official_kills ?? report.kills) : null;
            const total = dayReports.reduce((sum, report) => sum + Number(report.official_kills ?? report.kills), 0);
            const pendingReport = dayReports.find((report) => report.status === 'pending');
            const status = pendingReport ? 'Pendiente' : 'Revisado';
            return <tr key={date} className="border-t"><td className="p-2">{dateLabel(date)}</td>{hours.flatMap((hour) => {
                const s1 = kills(cell(hour, 1)); const s2 = kills(cell(hour, 2));
                return [<td key={`${hour}-s1`} className="p-2 text-center">{s1 ?? '—'}{cell(hour, 1)?.placement != null && <small className="block text-muted-foreground">Puesto {cell(hour, 1)?.placement}</small>}</td>, <td key={`${hour}-s2`} className="p-2 text-center">{s2 ?? '—'}{cell(hour, 2)?.placement != null && <small className="block text-muted-foreground">Puesto {cell(hour, 2)?.placement}</small>}</td>, <td key={`${hour}-sum`} className="p-2 text-center font-medium">{s1 === null && s2 === null ? '—' : (s1 ?? 0) + (s2 ?? 0)}</td>];
            })}<td className="p-2 text-right font-semibold">{total}</td><td className="p-2 text-center">{status}</td><td className="p-2 text-center">{pendingReport && <button className="rounded border px-3 py-1" onClick={() => onEdit(pendingReport)}>Editar día</button>}</td></tr>;
        })}</tbody></table>{orderedDays.length === 0 && <p className="p-4 text-muted-foreground">No hay reportes registrados.</p>}</div></section>;
    }
    if (onConfirm) {
        const groups = new Map<string, KillReport[]>();
        reports.forEach((report) => {
            const groupId = `${report.player_id}|${report.played_on}|${report.target_roster_id}`;
            groups.set(groupId, [...(groups.get(groupId) ?? []), report]);
        });
        const orderedGroups = [...groups.entries()].sort(([, left], [, right]) => {
            const byDate = right[0].played_on.localeCompare(left[0].played_on);
            if (byDate !== 0) return byDate;
            const byRoster = left[0].roster_name.localeCompare(right[0].roster_name);
            return byRoster !== 0 ? byRoster : left[0].name.localeCompare(right[0].name);
        });
        const dateLabel = (value: string) => new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

        return <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Reportes de kills pendientes</h2><div className="overflow-x-auto"><table className="w-full min-w-[1200px] text-sm"><thead className="bg-muted"><tr><th rowSpan={2} className="p-2 text-left">FECHA</th><th rowSpan={2} className="p-2 text-left">ROSTER</th><th rowSpan={2} className="p-2 text-left">JUGADOR</th>{hours.map((hour) => <th key={hour} colSpan={3} className="p-2 text-center">{hour}</th>)}<th rowSpan={2} className="p-2 text-right">TOTAL</th><th rowSpan={2} className="p-2 text-center">ESTADO</th><th rowSpan={2} className="p-2 text-center">ACCIÓN</th></tr><tr>{hours.flatMap((hour) => ['S1', 'S2', 'T'].map((label) => <th key={`${hour}-${label}`} className="p-2 text-center">{label}</th>))}</tr></thead><tbody>{orderedGroups.map(([groupId, groupedReports]) => {
            const group = groupedReports[0];
            const cell = (hour: number, room: number) => groupedReports.find((report) => report.hour === hour && report.room === room);
            const kills = (report?: KillReport) => report ? Number(report.official_kills ?? report.kills) : null;
            const total = groupedReports.reduce((sum, report) => sum + Number(report.official_kills ?? report.kills), 0);
            return <tr key={groupId} className="border-t"><td className="p-2">{dateLabel(group.played_on)}</td><td className="p-2">{group.roster_name}</td><td className="p-2">{playerDisplayName(group.name, group.game_name)}</td>{hours.flatMap((hour) => {
                const s1 = kills(cell(hour, 1)); const s2 = kills(cell(hour, 2));
                return [<td key={`${hour}-s1`} className="p-2 text-center">{s1 ?? '—'}{cell(hour, 1)?.placement != null && <small className="block text-muted-foreground">Puesto {cell(hour, 1)?.placement}</small>}</td>, <td key={`${hour}-s2`} className="p-2 text-center">{s2 ?? '—'}{cell(hour, 2)?.placement != null && <small className="block text-muted-foreground">Puesto {cell(hour, 2)?.placement}</small>}</td>, <td key={`${hour}-sum`} className="p-2 text-center font-medium">{s1 === null && s2 === null ? '—' : (s1 ?? 0) + (s2 ?? 0)}</td>];
            })}<td className="p-2 text-right font-semibold">{total}</td><td className="p-2 text-center">Pendiente</td><td className="p-2 text-center"><button className="rounded bg-primary px-3 py-1.5 text-primary-foreground disabled:opacity-50" disabled={busyGroupId !== null} onClick={() => void applyReports(groupId, groupedReports)}>{busyGroupId === groupId ? 'Confirmando…' : 'Confirmar'}</button></td></tr>;
        })}</tbody></table>{orderedGroups.length === 0 && <p className="p-4 text-muted-foreground">No hay reportes registrados.</p>}</div></section>;
    }
    return <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Reportes de kills</h2><div className="overflow-x-auto"><table className="w-full min-w-[820px] text-sm"><thead className="bg-muted"><tr>{['Fecha', 'Sala', 'Roster', 'Jugador', 'Kills reportadas', 'Estado'].map((heading) => <th key={heading} className="p-2 text-left">{heading}</th>)}</tr></thead><tbody>{reports.map((report) => <tr key={report.id} className="border-t"><td className="p-2">{report.played_on}</td><td className="p-2">{hourLabel(report.hour)} · S{report.room}</td><td className="p-2">{report.roster_name}</td><td className="p-2">{playerDisplayName(report.name, report.game_name)}</td><td className="p-2">{report.kills}</td><td className="p-2">{report.status === 'pending' ? 'Pendiente' : report.status === 'confirmed' ? 'Confirmado' : 'Ajustado'}</td></tr>)}</tbody></table>{reports.length === 0 && <p className="p-4 text-muted-foreground">No hay reportes registrados.</p>}</div></section>;
}
