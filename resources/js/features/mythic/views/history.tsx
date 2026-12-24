import { useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useMythicState } from '../state-context';
import { playerDisplayName } from '../player-name';

type HistoryRow = Record<string, unknown>;
type PlayerMonth = { key: string; monthKey: string; periodLabel: string; roster: string; playerId: string; player: string; gameName: string; kills: number; matches: number; tops: number; points: number; support: boolean; days: HistoryRow[] };
const HOURS = [7, 8, 9, 10];
const monthName = (month: number) => new Intl.DateTimeFormat('es-CO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, month - 1, 1)));
const formatDate = (value: string) => new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));
const calendarPeriod = (row: HistoryRow) => {
    const year = Number(row.y);
    const month = Number(row.m);
    if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12) return { year, month };
    if (typeof row.f === 'string') {
        const date = new Date(`${row.f}T00:00:00Z`);
        if (!Number.isNaN(date.getTime())) return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
    }
    return { year: 0, month: 0 };
};
const calendarWeek = (row: HistoryRow) => {
    const period = calendarPeriod(row);
    if (typeof row.f !== 'string') return { ...period, week: Number(row.sn ?? 1) };
    const date = new Date(`${row.f}T00:00:00Z`);
    const firstDay = new Date(Date.UTC(period.year, period.month - 1, 1)).getUTCDay();
    const firstMonday = 1 + ((8 - firstDay) % 7);
    const day = date.getUTCDate();
    return { ...period, week: day < firstMonday ? 1 : Math.floor((day - firstMonday) / 7) + 1 };
};

export default function HistoryView() {
    const { history, loading, error, state } = useMythicState();
    const [year, setYear] = useState('');
    const [month, setMonth] = useState('');
    const [roster, setRoster] = useState('');
    const [playerSearch, setPlayerSearch] = useState('');
    const belongsToPeriod = (row: Record<string, unknown>) => {
        const period = calendarPeriod(row);
        return (!year || String(period.year) === year) && (!month || String(period.month) === month) && (!roster || row.r === roster);
    };
    const rosterRows = useMemo(() => history.R.filter(belongsToPeriod), [history.R, month, roster, year]);
    const playerRows = useMemo(() => history.P.filter(belongsToPeriod), [history.P, month, roster, year]);
    const rosterSummaries = useMemo(() => {
        const groups = new Map<string, { roster: string; matches: number; kills: number; tops: number[]; points: number }>();
        rosterRows.forEach((row) => {
            const name = String(row.r ?? 'Roster');
            const key = String(row.ri ?? name);
            const summary = groups.get(key) ?? { roster: name, matches: 0, kills: 0, tops: [0, 0, 0, 0], points: 0 };
            summary.matches += Number(row.part ?? 0);
            summary.kills += Number(row.k ?? 0);
            summary.points += Number(row.pts ?? 0);
            if (Array.isArray(row.t)) row.t.forEach((value, index) => { summary.tops[index] = (summary.tops[index] ?? 0) + Number(value ?? 0); });
            groups.set(key, summary);
        });
        return [...groups.values()].sort((left, right) => right.points - left.points);
    }, [rosterRows]);
    const playerSummaries = useMemo(() => {
        const groups = new Map<string, PlayerMonth>();
        const monthDays = new Map<string, HistoryRow[]>();
        playerRows.forEach((row) => {
            const rosterName = String(row.r ?? 'Roster');
            const playerId = String(row.pi ?? row.j ?? '');
            const playerName = String(row.j ?? 'Jugador');
            const monthKey = `${String(row.ri ?? rosterName)}|${playerId}`;
            const key = monthKey;
            monthDays.set(monthKey, [...(monthDays.get(monthKey) ?? []), row]);
            const playerRecord = state?.J.find((item) => item.id === playerId);
            const gameName = String(playerRecord?.game_name || (typeof row.g === 'string' ? row.g.split(',')[0] : '')).trim();
            const summary = groups.get(key) ?? { key, monthKey, periodLabel: month ? `${monthName(Number(month))} ${year || 'de todos los años'}` : year ? `Acumulado ${year}` : 'Acumulado de todos los meses', roster: rosterName, playerId, player: playerName, gameName, kills: 0, matches: 0, tops: 0, points: 0, support: false, days: [] };
            summary.kills += Number(row.k ?? 0);
            summary.matches += Number(row.pa ?? 0);
            summary.tops += Number(row.t ?? 0);
            summary.points += Number(row.pts ?? 0);
            summary.support ||= Number(row.ap ?? 0) > 0;
            summary.days.push(row);
            groups.set(key, summary);
        });
        return [...groups.values()].map((summary) => ({ ...summary, days: monthDays.get(summary.monthKey) ?? summary.days }))
            .sort((left, right) => right.kills - left.kills || left.roster.localeCompare(right.roster));
    }, [playerRows, month, state?.J, year]);
    const [selectedPlayerKey, setSelectedPlayerKey] = useState<string | null>(null);
    const selectedPlayer = playerSummaries.find((summary) => summary.key === selectedPlayerKey) ?? null;
    const visiblePlayerSummaries = useMemo(() => {
        const query = playerSearch.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
        if (!query) return playerSummaries;
        return playerSummaries.filter((summary) => `${summary.player} ${summary.gameName} ${summary.roster}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().includes(query));
    }, [playerSearch, playerSummaries]);
    const periods = history.R.map(calendarPeriod);
    const years = [...new Set(periods.map((period) => String(period.year ?? '')))].filter(Boolean).sort().reverse();
    const months = [...new Set(periods.filter((period) => !year || String(period.year) === year).map((period) => String(period.month ?? '')))].filter(Boolean).sort((a, b) => Number(a) - Number(b));

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando histórico…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    return <main className="w-full space-y-5 p-4">
        <header><h1 className="text-xl font-bold">Histórico</h1><p className="text-sm text-muted-foreground">Consulta los cierres mensuales archivados.</p></header>
        <div className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-sm">Año<select className="rounded-md border bg-background px-3 py-2" value={year} onChange={(event) => { setYear(event.target.value); setMonth(''); }}><option value="">Todos</option>{years.map((value) => <option key={value}>{value}</option>)}</select></label><label className="grid gap-1 text-sm">Mes<select className="rounded-md border bg-background px-3 py-2" value={month} onChange={(event) => setMonth(event.target.value)}><option value="">Todos</option>{months.map((value) => <option key={value} value={value}>{new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(2020, Number(value) - 1, 1))}</option>)}</select></label><label className="grid gap-1 text-sm">Roster<select className="rounded-md border bg-background px-3 py-2" value={roster} onChange={(event) => setRoster(event.target.value)}><option value="">Todos</option>{[...new Set(history.R.map((row) => String(row.r ?? '')))].filter(Boolean).sort().map((value) => <option key={value}>{value}</option>)}</select></label><span className="pb-2 text-sm text-muted-foreground">{rosterSummaries.length} resúmenes de roster · {playerSummaries.length} de jugador</span></div>
        <HistoryTable title="Resumen por roster" headers={['Roster', 'Partidas', 'Kills', '1.º', '2.º', '3.º', '4.º+', 'Puntos']} rows={rosterSummaries.map((row) => [row.roster, row.matches, row.kills, ...row.tops, row.points.toFixed(1)])} />
        <section className="space-y-3 rounded-xl border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Resumen por jugador</h2><input className="w-full max-w-sm rounded-md border bg-background px-3 py-2 text-sm" type="search" value={playerSearch} onChange={(event) => setPlayerSearch(event.target.value)} placeholder="Buscar jugador, game name o roster…" aria-label="Buscar jugador o game name en el histórico" /></div><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead className="bg-muted"><tr>{['Roster', 'Jugador', 'Kills', 'Partidas', 'Tops', 'Puntos', 'Apoyo', 'Detalle'].map((heading) => <th key={heading} className="p-2 text-left">{heading}</th>)}</tr></thead><tbody>{visiblePlayerSummaries.map((row) => <tr key={row.key} className="border-t"><td className="p-2">{row.roster}</td><td className="p-2">{playerDisplayName(row.player, row.gameName)}</td><td className="p-2 text-center">{row.kills}</td><td className="p-2 text-center">{row.matches}</td><td className="p-2 text-center">{row.tops}</td><td className="p-2 text-center">{row.points.toFixed(1)}</td><td className="p-2">{row.support ? 'Sí' : '—'}</td><td className="p-2"><Button type="button" variant="ghost" size="icon" aria-label={`Ver detalle de ${row.player}: ${row.periodLabel}`} title={`Ver detalle · ${row.periodLabel}`} onClick={() => setSelectedPlayerKey(row.key)}><Eye /></Button></td></tr>)}</tbody></table>{playerSummaries.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Sin datos para los filtros seleccionados.</p> : visiblePlayerSummaries.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No se encontraron jugadores con esa búsqueda.</p> : null}</div></section>
        <HistoryDetailDialog player={selectedPlayer} open={selectedPlayer !== null} onOpenChange={(open) => !open && setSelectedPlayerKey(null)} />
        {!state && <p className="text-xs text-muted-foreground">Sin datos activos; se muestran los cierres guardados.</p>}
    </main>;
}

function HistoryDetailDialog({ player, open, onOpenChange }: { player: PlayerMonth | null; open: boolean; onOpenChange: (open: boolean) => void }) {
    const weeks = new Map<string, { number: number; month: number; year: number; rows: HistoryRow[] }>();
    player?.days.forEach((row) => {
        if (typeof row.f !== 'string') return;
        const period = calendarWeek(row);
        const key = `${period.year}-${String(period.month).padStart(2, '0')}-${String(period.week).padStart(2, '0')}`;
        const group = weeks.get(key) ?? { number: period.week, month: period.month, year: period.year, rows: [] };
        group.rows.push(row);
        weeks.set(key, group);
    });
    const sortedWeeks = [...weeks.entries()].sort(([left], [right]) => left.localeCompare(right));

    return <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] max-w-6xl overflow-y-auto">
            <DialogHeader>
                <DialogTitle>Detalle mensual · {player?.player}</DialogTitle>
                <DialogDescription>{player && `${player.periodLabel} · ${player.roster} · ${player.kills} kills · ${player.points.toFixed(1)} puntos`}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
                {sortedWeeks.map(([key, week]) => <section key={key} className="space-y-2 rounded-lg border p-3">
                    <h3 className="font-semibold capitalize">{monthName(week.month)} {week.year} · Semana {week.number}</h3>
                    <div className="overflow-x-auto"><table className="w-full min-w-[1080px] text-sm"><thead><tr><th rowSpan={2} className="text-left">Día</th>{HOURS.map((hour) => <th key={hour} colSpan={2} className="text-center">{hour}:00 p. m.</th>)}<th rowSpan={2} className="text-right">Total</th><th rowSpan={2} className="text-right">Partidas</th><th rowSpan={2} className="text-right">Puntos</th></tr><tr>{HOURS.flatMap((hour) => [1, 2].map((room) => <th key={`${hour}-${room}`} className="text-center">S{room}</th>))}</tr></thead><tbody>{week.rows.sort((left, right) => String(left.f).localeCompare(String(right.f))).map((row, index) => {
                        const slots = Array.isArray(row.sk) ? row.sk : [];
                        return <tr key={`${String(row.f)}-${index}`} className="border-t"><td className="capitalize">{formatDate(String(row.f))}</td>{HOURS.flatMap((hour, hourIndex) => [0, 1].map((roomIndex) => {
                            const value = slots[hourIndex * 2 + roomIndex];
                            return <td key={`${hour}-${roomIndex}`} className="text-center">{value == null ? '—' : String(value)}</td>;
                        }))}<td className="text-right font-medium">{Number(row.k ?? 0)}</td><td className="text-right">{Number(row.pa ?? 0)}</td><td className="text-right">{Number(row.pts ?? 0).toFixed(1)}</td></tr>;
                    })}</tbody></table></div>
                </section>)}
                {sortedWeeks.length === 0 && <p className="text-sm text-muted-foreground">No hay detalle diario para este resumen.</p>}
            </div>
        </DialogContent>
    </Dialog>;
}

function HistoryTable({ title, headers, rows }: { title: string; headers: string[]; rows: unknown[][] }) {
    return <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">{title}</h2><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead className="bg-muted"><tr>{headers.map((header) => <th key={header} className="p-2 text-left">{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-t">{row.map((value, cell) => <td key={cell} className="p-2">{value == null ? '' : String(value)}</td>)}</tr>)}</tbody></table>{rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">Sin datos para los filtros seleccionados.</p>}</div></section>;
}
