import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useMythicState } from '../state-context';
import { summarize, weekOf } from './month-close';
import { playerDisplayName } from '../player-name';

type Row = Record<string, unknown>;
type SquadTotal = { r: string; part: number; k: number; pts: number; t: number[] };
type PlayerTotal = { j: string; g: string; r: string; k: number; pa: number; t: number; pts: number; ap: number; rows: Row[] };
const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(2020, index, 1)));
const numeric = (value: unknown) => Number(value) || 0;
const period = (row: Row) => typeof row.f === 'string' ? weekOf(row.f) : { year: numeric(row.y), month: numeric(row.m), number: numeric(row.w), isoWeek: numeric(row.w) };
const rowWeekKey = (row: Row) => {
    if (typeof row.f !== 'string') return numeric(row.y) * 100 + numeric(row.w);
    const date = new Date(`${row.f}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return Number(date.toISOString().slice(0, 10).replaceAll('-', ''));
};
const tops = (value: unknown) => Array.isArray(value) ? value.map(numeric) : [numeric(value), 0, 0, 0];

function aggregateRosters(rows: Row[]): SquadTotal[] {
    const result = new Map<string, SquadTotal>();
    rows.forEach((row) => {
        const name = String(row.r ?? '');
        const item = result.get(name) ?? { r: name, part: 0, k: 0, pts: 0, t: [0, 0, 0, 0] };
        item.part += numeric(row.part); item.k += numeric(row.k); item.pts += numeric(row.pts);
        tops(row.t).forEach((value, index) => { item.t[index] += value; }); result.set(name, item);
    });
    return [...result.values()].sort((a, b) => b.pts - a.pts || b.t[0] - a.t[0] || b.k - a.k);
}

function aggregatePlayers(rows: Row[]): PlayerTotal[] {
    const result = new Map<string, PlayerTotal>();
    rows.forEach((row) => {
        const name = String(row.j ?? ''); const key = `${name}|${String(row.o ?? '')}`;
        const gameName = String(row.g ?? '').split(',')[0].trim();
        const item = result.get(key) ?? { j: name, g: gameName, r: String(row.o ?? row.r ?? ''), k: 0, pa: 0, t: 0, pts: 0, ap: 0, rows: [] };
        item.k += numeric(row.k); item.pa += numeric(row.pa); item.t += numeric(row.t); item.pts += numeric(row.pts); if (numeric(row.ap)) item.ap += numeric(row.pa);
        item.rows.push(row); result.set(key, item);
    });
    return [...result.values()].sort((a, b) => b.k - a.k || b.pts - a.pts);
}

function BarChart({ title, labels, values, color }: { title: string; labels: string[]; values: number[]; color: string }) {
    const width = 440; const height = 170; const max = Math.max(1, ...values); const step = (width - 52) / Math.max(labels.length, 1);
    return <article className="dash-chart rounded-lg border bg-card p-3"><h3 className="text-xs font-semibold">{title}</h3><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} className="mt-2 w-full">
        {[0, 1, 2, 3, 4].map((index) => { const y = 12 + (height - 42) * index / 4; return <g key={index}><line x1="36" x2={width - 5} y1={y} y2={y} stroke="currentColor" opacity=".22" /><text x="30" y={y + 3} fontSize="8" textAnchor="end" fill="currentColor" opacity=".65">{Math.round(max * (4 - index) / 4)}</text></g>; })}
        {labels.map((label, index) => { const barHeight = (height - 42) * values[index] / max; const x = 40 + index * step; return <g key={`${label}-${index}`}><rect x={x + step * .16} y={height - 30 - barHeight} width={step * .68} height={barHeight} fill={color} rx="2"/><text x={x + step / 2} y={height - 12} fontSize="8" textAnchor="middle" fill="currentColor">{label.length > 11 ? `${label.slice(0, 10)}…` : label}</text></g>; })}
    </svg></article>;
}

function WeeklyChart({ labels, rows }: { labels: string[]; rows: { k: number; pts: number; t: number }[] }) {
    const width = 900; const height = 210; const max = Math.max(1, ...rows.flatMap((row) => [row.k, row.pts, row.t]));
    const colors = ['#ff7a00', '#2f9bff', '#ffc000'];
    const series: [string, (row: { k: number; pts: number; t: number }) => number][] = [['Kills', (row) => row.k], ['Puntos', (row) => row.pts], ['TOPS', (row) => row.t]];
    return <article className="dash-chart rounded-lg border bg-card p-3"><h3 className="text-xs font-semibold">Evolución semanal · últimas 12 semanas</h3><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Evolución semanal de kills, puntos y tops" className="mt-2 w-full">
        {[0, 1, 2, 3, 4].map((index) => { const y = 12 + (height - 42) * index / 4; return <g key={index}><line x1="42" x2={width - 8} y1={y} y2={y} stroke="currentColor" opacity=".22"/><text x="36" y={y + 3} fontSize="8" textAnchor="end" fill="currentColor" opacity=".65">{Math.round(max * (4 - index) / 4)}</text></g>; })}
        {series.map(([label, value], seriesIndex) => <polyline key={label} fill="none" stroke={colors[seriesIndex]} strokeWidth="2.5" points={rows.map((row, index) => `${42 + index * (width - 54) / Math.max(rows.length - 1, 1)},${height - 30 - ((height - 42) * value(row)) / max}`).join(' ')}/>)}
        {labels.map((label, index) => <text key={`${label}-${index}`} x={42 + index * (width - 54) / Math.max(labels.length - 1, 1)} y={height - 10} fontSize="8" textAnchor="middle" fill="currentColor">{label}</text>)}
    </svg><div className="flex gap-4 text-xs">{series.map(([label], index) => <span key={label} style={{ color: colors[index] }}>● {label}</span>)}</div></article>;
}

export default function DashboardView() {
    const { state, history, loading, error, access } = useMythicState();
    const [filterYear, setFilterYear] = useState(''); const [filterMonth, setFilterMonth] = useState('');
    const [filterWeek, setFilterWeek] = useState(''); const [filterRoster, setFilterRoster] = useState(''); const [filterPlayer, setFilterPlayer] = useState('');
    const [playerYear, setPlayerYear] = useState('current'); const [playerMonth, setPlayerMonth] = useState('current');
    const [mine, setMine] = useState(access?.role === 'player');
    const live = useMemo(() => state ? summarize(state) : null, [state]);

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando dashboard…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    if (!state || !live) return <p className="p-6 text-sm text-muted-foreground">No hay datos iniciales disponibles para este usuario.</p>;

    const playerLabel = (name: string, playerId?: unknown, fallbackGameName?: unknown) => {
        const player = state.J.find((item) => item.id === String(playerId ?? ''));
        return playerDisplayName(name, player?.game_name || (typeof fallbackGameName === 'string' ? fallbackGameName.split(',')[0] : ''));
    };

    const ownPlayerId = access?.role === 'player' ? access.playerId : access?.playerId;
    const showMine = access?.role === 'player' || (mine && Boolean(ownPlayerId));
    if (showMine) {
        const player = state.J.find((item) => item.id === ownPlayerId);
        const rows = history.P.filter((row) => row.pi === ownPlayerId || (player && String(row.j ?? '').toLocaleLowerCase() === player.n.toLocaleLowerCase()));
        const current = live.players.filter((row) => row.pi === ownPlayerId);
        const allPlayerRows = [...rows, ...current] as Row[];
        const playerYears = [...new Set([...allPlayerRows.map((row) => period(row).year), numeric(state.cfg.y)])].filter(Boolean).sort((a, b) => b - a);
        const selectedYear = playerYear === 'all' ? null : playerYear === 'current' ? numeric(state.cfg.y) : Number(playerYear);
        const selectedMonth = playerMonth === 'all' ? null : playerMonth === 'current' ? numeric(state.cfg.m) : Number(playerMonth);
        const filteredPlayerRows = allPlayerRows.filter((row) => {
            const value = period(row);
            return (selectedYear === null || value.year === selectedYear) && (selectedMonth === null || value.month === selectedMonth);
        });
        const sumPlayerRows = (values: Row[]) => values.reduce((acc, row) => ({ pa: acc.pa + numeric(row.pa), k: acc.k + numeric(row.k), t: acc.t + numeric(row.t), pts: acc.pts + numeric(row.pts) }), { pa: 0, k: 0, t: 0, pts: 0 });
        const total = sumPlayerRows(allPlayerRows);
        const selectedTotal = sumPlayerRows(filteredPlayerRows);
        const monthLabel = selectedMonth === null ? 'Todos los meses' : months[selectedMonth - 1];
        const yearLabel = selectedYear === null ? 'Todos los años' : String(selectedYear);
        const personalCards: [string, number][] = [['PARTIDAS DEL FILTRO', selectedTotal.pa], ['KILLS DEL FILTRO', selectedTotal.k], ['TOPS DEL FILTRO', selectedTotal.t], ['PUNTOS DEL FILTRO', selectedTotal.pts], ['PARTIDAS HISTÓRICAS', total.pa], ['KILLS HISTÓRICAS', total.k], ['TOPS HISTÓRICOS', total.t], ['PUNTOS HISTÓRICOS', total.pts]];
        return <main className="dashboard-legacy w-full space-y-4 p-3">
            {access?.role !== 'player' && <div className="flex gap-2"><button className="rounded border px-3 py-1.5 text-sm" onClick={() => setMine(false)}>Global</button><button className="rounded border bg-primary px-3 py-1.5 text-sm text-primary-foreground">Mi rendimiento</button></div>}
            <header><small>PERÍODO DE CAPTURA</small><h1 className="text-lg font-bold text-orange-500">Año {state.cfg.y} {months[numeric(state.cfg.m) - 1]}</h1><p className="text-sm text-muted-foreground">{playerDisplayName(player?.n, player?.game_name)} · {state.R.find((roster) => roster.id === state.ro)?.n ?? 'Mi roster'}</p></header>
            <section className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2"><label className="grid gap-1 text-sm"><span>Año</span><select value={playerYear} onChange={(event) => setPlayerYear(event.target.value)}><option value="current">Año actual · {state.cfg.y}</option><option value="all">Todos los años</option>{playerYears.filter((year) => year !== numeric(state.cfg.y)).map((year) => <option key={year} value={year}>{year}</option>)}</select></label><label className="grid gap-1 text-sm"><span>Mes</span><select value={playerMonth} onChange={(event) => setPlayerMonth(event.target.value)}><option value="current">Mes actual · {months[numeric(state.cfg.m) - 1]}</option><option value="all">Todos los meses</option>{months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></label><p className="text-xs text-muted-foreground sm:col-span-2">Período mostrado: {monthLabel} · {yearLabel}</p></section>
            <section className="grid grid-cols-2 gap-2 md:grid-cols-4">{personalCards.map(([label, value]) => <article key={label} className="rounded-lg border bg-card p-3"><small className="text-muted-foreground">{label}</small><strong className="block text-lg">{value}</strong></article>)}</section>
            <section className="overflow-x-auto rounded-lg border bg-card"><table className="w-full min-w-[1250px] text-sm"><thead><tr>{['Fecha', 'Roster', 'Partidas', 'Kills', 'Tops', 'Puntos', '7 · S1', '7 · S2', '8 · S1', '8 · S2', '9 · S1', '9 · S2', '10 · S1', '10 · S2'].map((label) => <th key={label} className="px-2 py-2">{label}</th>)}</tr></thead><tbody>{filteredPlayerRows.map((row, index) => { const slotKills = Array.isArray(row.sk) ? row.sk : []; return <tr key={`${String(row.f)}-${index}`} className="border-t"><td>{String(row.f ?? `${row.m}/${row.y}`)}</td><td>{String(row.r ?? '')}</td><td>{String(row.pa ?? 0)}</td><td>{String(row.k ?? 0)}</td><td>{String(row.t ?? 0)}</td><td>{String(row.pts ?? 0)}</td>{Array.from({ length: 8 }, (_, slot) => <td key={slot} className="px-2 text-center">{slotKills[slot] == null ? '—' : String(slotKills[slot])}</td>)}</tr>; })}</tbody></table>{filteredPlayerRows.length === 0 && <p className="p-4 text-sm text-muted-foreground">No hay datos para ese período.</p>}<p className="border-t p-2 text-xs text-muted-foreground">Detalle diario de kills por sala. “—” indica que el archivo histórico no guardó el desglose de esa sala.</p></section>
        </main>;
    }

    const rosterRows = [...history.R, ...live.rosterDays] as Row[];
    const playerRows = [...history.P, ...live.players] as Row[];
    const yearOptions = [...new Set([...rosterRows.map((row) => period(row).year), numeric(state.cfg.y)])].filter(Boolean).sort((a, b) => a - b);
    const periodRows = rosterRows.filter((row) => { const p = period(row); return (!filterYear || p.year === Number(filterYear)) && (!filterMonth || p.month === Number(filterMonth)); });
    const weekOptions = [...new Set(periodRows.map((row) => numeric(row.w)))].filter(Boolean).sort((a, b) => a - b);
    const selectedRosterRows = periodRows.filter((row) => (!filterWeek || numeric(row.w) === Number(filterWeek)) && (!filterRoster || row.r === filterRoster));
    const selectedPlayerRows = playerRows.filter((row) => { const p = period(row); return (!filterYear || p.year === Number(filterYear)) && (!filterMonth || p.month === Number(filterMonth)) && (!filterWeek || numeric(row.w) === Number(filterWeek)) && (!filterRoster || (row.o ?? row.r) === filterRoster) && (!filterPlayer || row.j === filterPlayer); });
    const allRosters = [...new Set([...state.R.map((item) => item.n), ...rosterRows.map((row) => String(row.r ?? ''))])].filter(Boolean);
    const rankRosters = aggregateRosters(periodRows);
    const rankPlayersAll = aggregatePlayers(periodRows.length ? playerRows.filter((row) => { const p = period(row); return (!filterYear || p.year === Number(filterYear)) && (!filterMonth || p.month === Number(filterMonth)) && (!filterWeek || numeric(row.w) === Number(filterWeek)); }) : []);
    const rankPlayersFiltered = aggregatePlayers(selectedPlayerRows);
    const total = selectedRosterRows.reduce((acc, row) => ({ part: acc.part + numeric(row.part), k: acc.k + numeric(row.k), pts: acc.pts + numeric(row.pts), top: acc.top + tops(row.t)[0] }), { part: 0, k: 0, pts: 0, top: 0 });
    const topSquad = [...rankRosters].sort((a, b) => b.t[0] - a.t[0])[0]; const killSquad = [...rankRosters].sort((a, b) => b.k - a.k)[0];
    const pointSquad = rankRosters[0]; const killPlayer = rankPlayersFiltered[0]; const cooperative = [...rankPlayersFiltered].sort((a, b) => b.ap - a.ap)[0];
    const weeklyKeyRows = [...new Map(rosterRows.map((row) => [rowWeekKey(row), row])).entries()].sort(([a], [b]) => a - b);
    const weeklyChartRows = weeklyKeyRows.slice(-12).map(([key, row]) => {
        const grouped = rosterRows.filter((item) => rowWeekKey(item) === key);
        return { label: `S${period(row).number}`, k: grouped.reduce((sum, item) => sum + numeric(item.k), 0), pts: grouped.reduce((sum, item) => sum + numeric(item.pts), 0), t: grouped.reduce((sum, item) => sum + tops(item.t)[0], 0) };
    });
    const latestWeekKey = weeklyKeyRows.at(-1)?.[0]; const selectedWeekRows = (filterWeek ? periodRows.filter((row) => numeric(row.w) === Number(filterWeek)) : rosterRows.filter((row) => rowWeekKey(row) === latestWeekKey)).filter((row) => !filterRoster || row.r === filterRoster);
    const playerBasis = filterPlayer ? playerRows.filter((row) => row.pi === state.J.find((item) => item.n === filterPlayer)?.id || row.j === filterPlayer) : rosterRows.filter((row) => !filterRoster || row.r === filterRoster);
    const weekPerformance = selectedWeekRows.reduce((acc, row) => ({ p: acc.p + numeric(row.part), k: acc.k + numeric(row.k), t: acc.t + tops(row.t)[0], pts: acc.pts + numeric(row.pts) }), { p: 0, k: 0, t: 0, pts: 0 });
    const monthPerformanceRows = playerBasis.filter((row) => { const p = period(row); return p.year === Number(filterYear || state.cfg.y) && p.month === Number(filterMonth || state.cfg.m); });
    const historicalPerformanceRows = playerBasis;
    const sumPerformance = (rows: Row[]) => rows.reduce((acc, row) => ({ p: acc.p + numeric(row.pa ?? row.part), k: acc.k + numeric(row.k), t: acc.t + (Array.isArray(row.t) ? tops(row.t)[0] : numeric(row.t)), pts: acc.pts + numeric(row.pts) }), { p: 0, k: 0, t: 0, pts: 0 });
    const performance = [weekPerformance, sumPerformance(monthPerformanceRows), sumPerformance(historicalPerformanceRows)];
    const totalsInPeriod = aggregateRosters(periodRows);
    const chartKills = [...totalsInPeriod].sort((a, b) => b.k - a.k); const chartTops = [...totalsInPeriod].sort((a, b) => b.t[0] - a.t[0]);
    const charts = [
        { title: 'Kills por squad', rows: chartKills, value: (row: SquadTotal) => row.k, color: '#ff7a00' },
        { title: 'TOPS por squad', rows: chartTops, value: (row: SquadTotal) => row.t[0], color: '#ffc000' },
        { title: 'Puntos por squad', rows: rankRosters, value: (row: SquadTotal) => row.pts, color: '#2f9bff' },
    ];

    const filterFields: [string, ReactNode][] = [
        ['AÑO', <select value={filterYear} onChange={(event) => { setFilterYear(event.target.value); setFilterWeek(''); }}><option value="">Todos</option>{yearOptions.map((year) => <option key={year}>{year}</option>)}</select>],
        ['MES', <select value={filterMonth} onChange={(event) => { setFilterMonth(event.target.value); setFilterWeek(''); }}><option value="">Todos</option>{months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select>],
        ['SEMANA', <select value={filterWeek} onChange={(event) => setFilterWeek(event.target.value)}><option value="">Todas</option>{weekOptions.map((week) => <option key={week} value={week}>Semana {week}</option>)}</select>],
        ['SQUAD', <select value={filterRoster} onChange={(event) => setFilterRoster(event.target.value)}><option value="">Todos</option>{allRosters.map((name) => <option key={name}>{name}</option>)}</select>],
        ['JUGADOR', <select value={filterPlayer} onChange={(event) => setFilterPlayer(event.target.value)}><option value="">Todos</option>{[...new Set(playerRows.map((row) => String(row.j ?? '')))].filter(Boolean).sort().map((name) => { const row = playerRows.find((item) => item.j === name); return <option key={name} value={name}>{playerLabel(name, row?.pi, row?.g)}</option>; })}</select>],
    ];
    const kpis: [string, number | string, string?][] = [['SQUADS', allRosters.length], ['JUGADORES ACTIVOS', state.J.filter((player) => player.e).length], ['PARTIDAS (POR SQUAD)', total.part], ['KILLS', total.k.toLocaleString('es'), 'text-orange-500'], ['TOPS', total.top, 'text-amber-500'], ['PUNTOS', total.pts.toLocaleString('es'), 'text-blue-500']];
    const highlights: [string, string, string][] = [['SQUAD CON MÁS TOPS', topSquad?.t[0] ? topSquad.r : '—', `${topSquad?.t[0] ?? 0} TOPS`], ['SQUAD CON MÁS KILLS', killSquad?.k ? killSquad.r : '—', `${killSquad?.k ?? 0} kills`], ['SQUAD CON MÁS PUNTOS', pointSquad?.pts ? pointSquad.r : '—', `${pointSquad?.pts ?? 0} puntos`], ['JUGADOR CON MÁS KILLS', killPlayer ? playerDisplayName(killPlayer.j, killPlayer.g) : '—', killPlayer ? `${killPlayer.k} kills · ${killPlayer.r}` : ''], ['JUGADOR MÁS COOPERATIVO', cooperative?.ap ? playerDisplayName(cooperative.j, cooperative.g) : '—', cooperative?.ap ? `${cooperative.ap} partidas de apoyo` : '']];
    return <main className="dashboard-legacy w-full space-y-3 p-3">
        {ownPlayerId && <div className="flex gap-2"><button className="rounded border bg-primary px-3 py-1.5 text-sm text-primary-foreground">Global</button><button className="rounded border px-3 py-1.5 text-sm" onClick={() => setMine(true)}>Mi rendimiento</button></div>}
        <header className="dash-period"><small>PERÍODO DE CAPTURA</small><strong>Año {state.cfg.y} {months[numeric(state.cfg.m) - 1]}</strong></header>
        <section className="grid gap-2 md:grid-cols-5">{filterFields.map(([label, field]) => <label key={label} className="grid gap-1"><small>{label}</small>{field}</label>)}</section>
        <section className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">{kpis.map(([label, value, color]) => <article key={label}><small>{label}</small><strong className={`block text-lg ${color ?? ''}`}>{value}</strong></article>)}</section>
        <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{highlights.map(([label, value, note]) => <article key={label} className="rounded-lg border bg-card p-3 text-center"><small>{label}</small><strong className="block">{value}</strong><small>{note}</small></article>)}</section>
        <DashTable title="RANKING GENERAL DE SQUADS (orden: puntos ▸ TOPS ▸ kills)" headers={['#', 'Squad', 'Partidas', 'Kills', 'TOPS', 'Puntos', 'Prom. kills', 'Prom. ptos', '1.º', '2.º', '3.º', '4.º+']} rows={rankRosters.map((row, index) => [index + 1, row.r, row.part, row.k, row.t[0], row.pts, row.part ? (row.k / row.part).toFixed(2) : '0', row.part ? (row.pts / row.part).toFixed(2) : '0', ...row.t])} barColumn={[3, 5]} />
        <DashTable title={`RANKING GENERAL DE JUGADORES (TOP 15 por kills${filterRoster ? ` · ${filterRoster}` : ''})`} headers={['#', 'Jugador', 'Squad', 'Partidas', 'Kills', 'Prom. kills', 'TOPS*', 'Puntos*', 'Rank gral.', 'Rank squad', '% kills']} rows={rankPlayersFiltered.slice(0, 15).map((row, index) => [index + 1, playerDisplayName(row.j, row.g), row.r, row.pa, row.k, row.pa ? (row.k / row.pa).toFixed(2) : '0', row.t, row.pts, rankPlayersAll.findIndex((item) => item.j === row.j) + 1, rankPlayersFiltered.filter((item) => item.r === row.r).findIndex((item) => item.j === row.j) + 1, total.k ? `${((row.k / total.k) * 100).toFixed(1)}%` : '0%'])} barColumn={[4]} />
        <DashTable title={`FICHA DE RENDIMIENTO — SQUAD: ${filterRoster || 'COMUNIDAD'} · JUGADOR: ${filterPlayer || '(elige uno arriba)'}`} headers={['Período', 'Partidas', 'Kills', 'TOPS', 'Puntos', 'Prom. kills']} rows={[
            [filterWeek ? `Semana ${filterWeek}` : 'Semana más reciente', performance[0].p, performance[0].k, performance[0].t, performance[0].pts, performance[0].p ? (performance[0].k / performance[0].p).toFixed(2) : '–'],
            [`Mes: ${months[Number(filterMonth || state.cfg.m) - 1]}`, performance[1].p, performance[1].k, performance[1].t, performance[1].pts, performance[1].p ? (performance[1].k / performance[1].p).toFixed(2) : '–'],
            ['Histórico', performance[2].p, performance[2].k, performance[2].t, performance[2].pts, performance[2].p ? (performance[2].k / performance[2].p).toFixed(2) : '–'],
        ]} />
        <h2 className="dash-title">GRÁFICOS</h2>
        <section className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">{charts.map((chart) => <BarChart key={chart.title} title={chart.title} labels={chart.rows.map((row) => row.r)} values={chart.rows.map(chart.value)} color={chart.color} />)}<BarChart title="Top 10 jugadores por kills" labels={rankPlayersFiltered.slice(0, 10).map((row) => playerDisplayName(row.j, row.g))} values={rankPlayersFiltered.slice(0, 10).map((row) => row.k)} color="#ff7a00" /></section>
        <WeeklyChart labels={weeklyChartRows.map((row) => row.label)} rows={weeklyChartRows} />
    </main>;
}

function DashTable({ title, headers, rows, barColumn = [] }: { title: string; headers: string[]; rows: unknown[][]; barColumn?: number[] }) {
    const maxima = barColumn.map((column) => Math.max(1, ...rows.map((row) => numeric(row[column]))));
    return <section className="space-y-1"><h2 className="dash-title">{title}</h2><div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full min-w-[900px] text-xs"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{barColumn.includes(columnIndex) ? <span className="dash-bar"><i style={{ width: `${Math.min(100, numeric(value) / (maxima[barColumn.indexOf(columnIndex)] ?? 1) * 100)}%`, background: columnIndex === 3 ? '#ff7a00' : '#2f9bff' }} /><b>{String(value)}</b></span> : String(value ?? '')}</td>)}</tr>)}</tbody></table>{rows.length === 0 && <p className="p-3 text-sm text-muted-foreground">Sin datos.</p>}</div></section>;
}
