import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useMythicState } from '../state-context';
import type { GamePlayer, MythicHistory, MythicState } from '../types';

type RosterDay = { y: number; m: number; sy: number; sm: number; sn: number; w: number; f: string; r: string; ri: string; part: number; k: number; pk: number; pp: number; pts: number; t: number[]; h: number[]; sp: (number | null)[] };
type PlayerDay = { y: number; m: number; sy: number; sm: number; sn: number; w: number; f: string; r: string; ri: string; j: string; g: string; o: string; k: number; pa: number; t: number; pts: number; ap: number; pi: string; sk: (number | null)[] };
type Summary = { rosters: { name: string; matches: number; kills: number; points: number; tops: number[] }[]; players: PlayerDay[]; rosterDays: RosterDay[] };

export function weekOf(dateValue: string) {
    const date = new Date(`${dateValue}T00:00:00Z`);
    const monday = new Date(date);
    monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const first = new Date(Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), 1));
    first.setUTCDate(first.getUTCDate() + ((8 - first.getUTCDay()) % 7));
    const thursday = new Date(monday);
    thursday.setUTCDate(monday.getUTCDate() + 3);
    const week = Math.floor((monday.getTime() - first.getTime()) / (7 * 864e5)) + 1;
    const isoYearDate = new Date(date);
    const weekday = isoYearDate.getUTCDay() || 7;
    isoYearDate.setUTCDate(isoYearDate.getUTCDate() + 4 - weekday);
    const isoYear = isoYearDate.getUTCFullYear();
    const yearStart = Date.UTC(isoYear, 0, 1);
    const isoWeek = Math.ceil(((isoYearDate.getTime() - yearStart) / 864e5 + 1) / 7);
    return { year: monday.getUTCFullYear(), month: monday.getUTCMonth() + 1, number: week, isoWeek };
}

export function summarize(state: MythicState): Summary {
    const rosterDays: RosterDay[] = [];
    const players: PlayerDay[] = [];
    const cfg = state.cfg;
    const positions = Array.isArray(cfg.pos) ? cfg.pos as number[] : [];
    const slotKills = Array.isArray(cfg.slotKills) ? cfg.slotKills as number[] : [];
    const baseKillValue = Number(cfg.vk ?? 1);

    state.R.forEach((roster) => {
        Object.entries(state.C[roster.id] ?? {}).forEach(([date, day]) => {
            const rosterPlayers = state.J.filter((player) => player.e && player.r === roster.id);
            const supportIds = Array.isArray(day.a) ? day.a : [];
            const includedPlayers = [...new Map([...rosterPlayers, ...supportIds.map((id) => state.J.find((player) => player.id === id)).filter((player): player is GamePlayer => Boolean(player))].map((player) => [player.id, player])).values()];
            const playerTotals = new Map<string, { kills: number; matches: number; tops: number; points: number; slotKills: (number | null)[] }>();
            const topCounts = [0, 0, 0, 0];
            const hourPoints = [0, 0, 0, 0];
            const slotPositions: (number | null)[] = Array(8).fill(null);
            let matches = 0; let totalKills = 0; let killPoints = 0; let placementPoints = 0;

            Object.entries(day.s ?? {}).forEach(([slot, rawCapture]) => {
                const slotMatch = slot.match(/^(\d{1,2})S([12])$/);
                if (!slotMatch || !rawCapture || typeof rawCapture !== 'object') return;
                const hour = Number(slotMatch[1]);
                const room = Number(slotMatch[2]);
                const slotIndex = (hour - 7) * 2 + room - 1;
                if (slotIndex < 0 || slotIndex > 7) return;
                const capture = rawCapture as { p?: number | null; k?: Record<string, number | null> };
                const rawPlacement: unknown = capture.p;
                const placement = rawPlacement == null || rawPlacement === '' ? null : Number(rawPlacement);
                const placementValue = placement && placement > 0 ? Number(positions[placement - 1] ?? 0) : 0;
                const killValue = Number(slotKills[slotIndex] ?? baseKillValue);
                const recordedKills = includedPlayers.map((player) => ({ player, value: capture.k?.[player.id] })).filter((entry) => entry.value != null && Number.isFinite(Number(entry.value)));
                if (placement == null && recordedKills.length === 0) return;
                matches++;
                if (placement && placement > 0) {
                    topCounts[placement === 1 ? 0 : placement === 2 ? 1 : placement === 3 ? 2 : 3]++;
                    slotPositions[slotIndex] = placement;
                    placementPoints += placementValue;
                }
                const killsThisSlot = recordedKills.reduce((sum, entry) => sum + Number(entry.value), 0);
                totalKills += killsThisSlot;
                const killPointsThisSlot = killsThisSlot * killValue;
                killPoints += killPointsThisSlot;
                hourPoints[hour - 7] += killPointsThisSlot + placementValue;
                recordedKills.forEach(({ player, value }) => {
                    const totals = playerTotals.get(player.id) ?? { kills: 0, matches: 0, tops: 0, points: 0, slotKills: Array(8).fill(null) };
                    const count = Number(value);
                    totals.kills += count; totals.matches++; totals.points += count * killValue + placementValue;
                    if (placement === 1) totals.tops++;
                    totals.slotKills[slotIndex] = count;
                    playerTotals.set(player.id, totals);
                });
            });

            if (matches === 0) return;
            const [year, month] = date.split('-').map(Number);
            const period = weekOf(date);
            const rosterRow: RosterDay = {
                y: year, m: month, sy: period.year, sm: period.month, sn: period.number, w: period.isoWeek,
                f: date, r: roster.n, ri: roster.id, part: matches, k: totalKills, pk: killPoints, pp: placementPoints,
                pts: killPoints + placementPoints, t: topCounts, h: hourPoints, sp: slotPositions,
            };
            rosterDays.push(rosterRow);
            playerTotals.forEach((totals, playerId) => {
                const player = state.J.find((item) => item.id === playerId);
                if (!player) return;
                players.push({
                    ...rosterRow, j: player.n, g: player.g, o: state.R.find((item) => item.id === player.r)?.n ?? '',
                    k: totals.kills, pa: totals.matches, t: totals.tops, pts: totals.points,
                    ap: player.r === roster.id ? 0 : 1, pi: player.id, sk: totals.slotKills,
                });
            });
        });
    });

    const rosterTotals = new Map<string, { name: string; matches: number; kills: number; points: number; tops: number[] }>();
    rosterDays.forEach((row) => {
        const item = rosterTotals.get(row.r) ?? { name: row.r, matches: 0, kills: 0, points: 0, tops: [0, 0, 0, 0] };
        item.matches += row.part; item.kills += row.k; item.points += row.pts;
        row.t.forEach((value, index) => { item.tops[index] += value; });
        rosterTotals.set(row.r, item);
    });
    return { rosters: [...rosterTotals.values()].sort((a, b) => b.points - a.points), players, rosterDays };
}

function inArchivedPeriod(row: Record<string, unknown>, year: number, month: number, rosterNames: Set<string>) {
    if (typeof row.r !== 'string' || !rosterNames.has(row.r) || typeof row.f !== 'string') return false;
    const period = weekOf(row.f);
    return period.year === year && period.month === month;
}

export default function MonthCloseView() {
    const { state, history, loading, error, saveState, access } = useMythicState();
    const [confirm, setConfirm] = useState(false);
    const [saving, setSaving] = useState(false);
    const summary = useMemo(() => state ? summarize(state) : null, [state]);
    const canEdit = access?.role === 'admin' || access?.permissions?.['state.edit'] === true;

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando cierre de mes…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    if (!state || !summary) return <p className="p-6 text-sm text-muted-foreground">No hay datos para cerrar.</p>;
    const cfg = state.cfg;
    const monthName = new Intl.DateTimeFormat('es', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(Number(cfg.y), Number(cfg.m) - 1, 1)));

    const closeMonth = async () => {
        if (!confirm) { setConfirm(true); return; }
        if (summary.rosterDays.length === 0) { setConfirm(false); toast.error('No hay capturas para archivar'); return; }
        const rosterNames = new Set(summary.rosterDays.map((row) => row.r));
        const year = Number(cfg.y); const month = Number(cfg.m);
        const nextHistory: MythicHistory = {
            R: history.R.filter((row) => !inArchivedPeriod(row, year, month, rosterNames)).concat(summary.rosterDays),
            P: history.P.filter((row) => !inArchivedPeriod(row, year, month, rosterNames)).concat(summary.players),
        };
        const nextMonth = month === 12 ? 1 : month + 1;
        const nextYear = month === 12 ? year + 1 : year;
        const nextState = { ...state, C: {}, cfg: { ...cfg, y: nextYear, m: nextMonth } } as MythicState;
        setSaving(true);
        try {
            await saveState(nextState, nextHistory, true);
            toast.success(`Mes archivado. Ahora capturas ${new Intl.DateTimeFormat('es', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(nextYear, nextMonth - 1, 1)))} ${nextYear}`);
            setConfirm(false);
        } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo cerrar el mes'); }
        finally { setSaving(false); }
    };

    return <main className="w-full space-y-5 p-4">
        <header><h1 className="text-xl font-bold">Cierre de mes</h1><p className="text-sm">Mes en captura: <strong className="capitalize">{monthName} {String(cfg.y)}</strong> · {summary.players.length} registros de jugador-día.</p></header>
        <p className="text-sm text-muted-foreground">El cierre archiva las estadísticas, limpia las capturas actuales y avanza al mes siguiente.</p>
        <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Resumen a archivar</h2><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-muted"><tr>{['Roster', 'Partidas', 'Kills', 'Top 1', 'Puntos'].map((heading) => <th key={heading} className="p-2 text-left">{heading}</th>)}</tr></thead><tbody>{summary.rosters.map((row) => <tr key={row.name} className="border-t"><td className="p-2 font-medium">{row.name}</td><td className="p-2">{row.matches}</td><td className="p-2">{row.kills}</td><td className="p-2">{row.tops[0]}</td><td className="p-2">{Math.round(row.points * 10) / 10}</td></tr>)}</tbody></table>{summary.rosters.length === 0 && <p className="p-4 text-sm text-muted-foreground">No hay capturas pendientes.</p>}</div></section>
        {canEdit && <div className="flex gap-2"><button className={`rounded px-4 py-2 text-sm text-white disabled:opacity-50 ${confirm ? 'bg-destructive' : 'bg-primary'}`} disabled={saving || summary.rosterDays.length === 0} onClick={() => void closeMonth()}>{saving ? 'Archivando…' : confirm ? `Confirmar cierre de ${monthName}` : 'Cerrar mes automático'}</button>{confirm && <button className="rounded border px-4 py-2 text-sm" onClick={() => setConfirm(false)}>Cancelar</button>}</div>}
    </main>;
}
