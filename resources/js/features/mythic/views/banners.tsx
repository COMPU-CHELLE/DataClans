import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { toast } from 'sonner';
import { useMythicState } from '../state-context';
import type { MythicBanners } from '../types';
import { summarize, weekOf } from './month-close';
import { playerDisplayName } from '../player-name';

type RankRow = { r: string; v: number; ri?: string };
type KillerRow = { j: string; r: string; k: number; ri?: string };
type CanvasProps = { type: 'rank' | 'killers'; rows: RankRow[] | KillerRow[]; primary: string; subtitle: string; imageData: string | null; rosterColors: Record<string, string>; monthView: boolean; onCanvas: (canvas: HTMLCanvasElement | null) => void };
const inputClass = 'rounded-md border border-input bg-background px-3 py-2 text-sm';
const monthNames = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('es', { month: 'long' }).format(new Date(2020, index, 1)));
const defaultImage = (type: 'rank' | 'killers') => type === 'rank' ? '/app/plantilla-ranking-interno.png' : '/app/plantilla-top-15.png';
const palette: Record<string, string> = { Beta: '#2f6bff', Sigma: '#ff2d3d', Xi: '#ff4fa0', Alpha: '#19d3da', Delta: '#22d36b', Kappa: '#ff9f1c', Princess: '#ff4fd8', Whiskey: '#ffd84a', Tango: '#7dd3fc', Charlie: '#c084fc', Queens: '#f472b6' };
const colorFor = (name: string, id: string | undefined, colors: Record<string, string>) => colors[id ?? ''] ?? colors[name] ?? palette[name] ?? ['#60a5fa', '#34d399', '#fbbf24', '#f87171', '#a78bfa'][[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 5];
let fontsReady: Promise<void> | null = null;
function loadBannerFonts() {
    fontsReady ??= Promise.all([['italic', 'BarlowCondensed-ExtraBoldItalic'], ['normal', 'BarlowCondensed-ExtraBold']].map(async ([style, name]) => {
        const face = new FontFace('MSBanner', `url(/app/fonts/${name}.ttf?v=1)`, { style, weight: '800' });
        document.fonts.add(await face.load());
    })).then(() => undefined).catch(() => undefined);
    return fontsReady;
}

function text(context: CanvasRenderingContext2D, label: string | number, x: number, y: number, size: number, color: string, options: { align?: CanvasTextAlign; maxWidth?: number; glow?: string; stroke?: string; weight?: number; italic?: boolean } = {}) {
    const value = String(label ?? ''); let fontSize = size;
    const font = () => `${options.italic === false ? '' : 'italic '}${options.weight ?? 900} ${fontSize}px "MSBanner", "Arial Black", Impact, "Segoe UI", Arial, sans-serif`;
    context.textAlign = options.align ?? 'center'; context.textBaseline = 'middle'; context.font = font();
    while (options.maxWidth && context.measureText(value).width > options.maxWidth && fontSize > 10) { fontSize -= 2; context.font = font(); }
    context.save();
    if (options.glow) { context.shadowColor = options.glow; context.shadowBlur = 12; }
    if (options.stroke) { context.lineWidth = 3; context.strokeStyle = options.stroke; context.lineJoin = 'round'; context.strokeText(value, x, y, options.maxWidth); }
    context.fillStyle = color; context.fillText(value, x, y, options.maxWidth); context.restore();
}

function lightning(context: CanvasRenderingContext2D, box: [number, number, number, number], color: string, scale: number, dividerXs: number[] = []) {
    const [x, y, width, height] = box; const bevel = Math.min(17, height * .34, width * .06);
    const corners: [number, number][] = [[x + bevel, y], [x + width - bevel, y], [x + width, y + bevel], [x + width, y + height - bevel], [x + width - bevel, y + height], [x + bevel, y + height], [x, y + height - bevel], [x, y + bevel]];
    const frame = () => { context.beginPath(); corners.forEach(([px, py], index) => index ? context.lineTo(px * scale, py * scale) : context.moveTo(px * scale, py * scale)); context.closePath(); };
    const edges: [[number, number], [number, number]][] = [[corners[0], corners[1]], [corners[2], corners[3]], [corners[4], corners[5]], [corners[6], corners[7]]];
    const bolts: [number, number][][] = [];
    edges.forEach(([[ax, ay], [bx, by]], edgeIndex) => {
        const dx = bx - ax; const dy = by - ay; const length = Math.hypot(dx, dy); const nx = -dy / length; const ny = dx / length;
        const count = Math.max(2, Math.floor(length / 48));
        for (let index = 0; index < count; index++) {
            const seed = Math.sin((index + 1) * 127.1 + edgeIndex * 311.7) * 43758.5453; const noise = seed - Math.floor(seed);
            if (noise < .2) continue;
            const start = (index + .18 + noise * .55) / count; const span = Math.min(.9 / count, .12 + ((noise * 3.71) % 1) * .27);
            const sign = noise > .5 ? 1 : -1; const px = ax + dx * start; const py = ay + dy * start; const len = length * span;
            bolts.push([[px, py], [px + dx / length * len * .25 + nx * 4 * sign, py + dy / length * len * .25 + ny * 4 * sign], [px + dx / length * len * .52 - nx * 3 * sign, py + dy / length * len * .52 - ny * 3 * sign], [px + dx / length * len, py + dy / length * len]]);
        }
    });
    const strokeBolts = () => bolts.forEach((points) => { context.beginPath(); points.forEach(([px, py], index) => index ? context.lineTo(px * scale, py * scale) : context.moveTo(px * scale, py * scale)); context.stroke(); });
    const dividerPaths = dividerXs.map((dividerX, dividerIndex) => {
        const points: [number, number][] = [];
        const startY = y + 3; const endY = y + height - 3;
        const count = Math.max(4, Math.ceil((endY - startY) / 5));
        for (let step = 0; step <= count; step++) {
            const progress = step / count;
            const seed = Math.sin((dividerIndex + 1) * 127.1 + step * 311.7 + placeSeed(box)) * 43758.5453;
            const jitter = ((seed - Math.floor(seed)) * 2 - 1) * 2.4;
            points.push([dividerX + jitter, startY + progress * (endY - startY)]);
        }
        return points;
    });
    const strokeDividers = () => dividerPaths.forEach((points) => {
        context.beginPath();
        points.forEach(([px, py], index) => index ? context.lineTo(px * scale, py * scale) : context.moveTo(px * scale, py * scale));
        context.stroke();
    });
    context.save(); context.lineJoin = 'miter'; context.lineCap = 'butt'; context.strokeStyle = color; context.shadowColor = color; context.globalAlpha = .5; context.shadowBlur = 12 * scale; context.lineWidth = 8 * scale; frame(); context.stroke();
    if (dividerPaths.length) { context.lineWidth = 8 * scale; strokeDividers(); }
    context.globalAlpha = .98; context.shadowBlur = 4 * scale; context.lineWidth = 3.2 * scale; frame(); context.stroke();
    if (dividerPaths.length) { context.lineWidth = 3.2 * scale; strokeDividers(); }
    context.strokeStyle = 'rgba(255,255,255,.94)'; context.shadowColor = '#fff'; context.shadowBlur = 1.6 * scale; context.globalAlpha = .9; context.lineWidth = .8 * scale; frame(); context.stroke();
    if (dividerPaths.length) { context.lineWidth = .8 * scale; strokeDividers(); }
    context.strokeStyle = color; context.shadowColor = color; context.shadowBlur = 4 * scale; context.globalAlpha = .95; context.lineWidth = 1.5 * scale; strokeBolts();
    context.strokeStyle = 'rgba(255,255,255,.96)'; context.shadowBlur = 1.4 * scale; context.globalAlpha = .9; context.lineWidth = .7 * scale; strokeBolts(); context.restore();
}

function podiumFrame(context: CanvasRenderingContext2D, box: [number, number, number, number], color: string, scale: number) {
    const [x, y, width, height] = box;
    const bevel = Math.min(width * .16, height * .32);
    const points: [number, number][] = [
        [x + bevel, y], [x + width - bevel, y], [x + width, y + height * .5],
        [x + width - bevel, y + height], [x + bevel, y + height], [x, y + height * .5],
    ];
    const outline = (inset = 0) => {
        context.beginPath();
        const cx = x + width / 2; const cy = y + height / 2;
        points.forEach(([px, py], index) => {
            const ix = px + (cx - px) * inset / Math.max(width, height);
            const iy = py + (cy - py) * inset / Math.max(width, height);
            index ? context.lineTo(ix * scale, iy * scale) : context.moveTo(ix * scale, iy * scale);
        });
        context.closePath();
    };
    const electricPath = (vertices: [number, number][], closed: boolean, seed: number) => {
        const chain = closed ? [...vertices, vertices[0]] : vertices;
        context.beginPath(); context.moveTo(chain[0][0] * scale, chain[0][1] * scale);
        chain.slice(1).forEach(([endX, endY], segment) => {
            const [startX, startY] = chain[segment]; const dx = endX - startX; const dy = endY - startY; const length = Math.hypot(dx, dy);
            const steps = Math.max(2, Math.ceil(length / 22)); const nx = -dy / length; const ny = dx / length;
            for (let step = 1; step < steps; step++) {
                const ratio = step / steps; const wave = Math.sin((segment + 1) * 87.13 + step * 41.7 + seed * 13.9) * 43758.5453;
                const noise = (wave - Math.floor(wave)) * 2 - 1; const offset = noise * Math.min(4.5, height * .055);
                context.lineTo((startX + dx * ratio + nx * offset) * scale, (startY + dy * ratio + ny * offset) * scale);
            }
            context.lineTo(endX * scale, endY * scale);
        });
        if (closed) context.closePath();
    };
    const dividerPoints: [number, number][] = [[x, y + height * .5], [x + width, y + height * .5]];
    context.save(); context.lineJoin = 'miter'; context.lineCap = 'square';
    context.fillStyle = 'rgba(5,3,14,.82)'; outline(); context.fill();
    context.globalAlpha = .2; context.fillStyle = color; outline(); context.fill(); context.globalAlpha = 1;
    context.strokeStyle = color; context.shadowColor = color; context.globalAlpha = .75; context.shadowBlur = 20 * scale; context.lineWidth = 13 * scale; electricPath(points, true, placeSeed(box)); context.stroke(); electricPath(dividerPoints, false, placeSeed(box) + 1); context.stroke();
    context.globalAlpha = 1; context.shadowBlur = 7 * scale; context.lineWidth = 4.5 * scale; electricPath(points, true, placeSeed(box) + 2); context.stroke(); electricPath(dividerPoints, false, placeSeed(box) + 3); context.stroke();
    context.strokeStyle = 'rgba(255,255,255,.96)'; context.shadowColor = '#fff'; context.shadowBlur = 3 * scale; context.globalAlpha = .95; context.lineWidth = 1.1 * scale; electricPath(points, true, placeSeed(box) + 4); context.stroke(); electricPath(dividerPoints, false, placeSeed(box) + 5); context.stroke();
    context.restore();
}

function placeSeed([x, y]: [number, number, number, number]) { return x * 17 + y * 31; }

function renderTemplate(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement, image: HTMLImageElement, props: CanvasProps) {
    const refWidth = 765; const refHeight = 1024; const factor = image.naturalWidth < 1000 ? 2 : 1;
    const imageWidth = image.naturalWidth * factor; const imageHeight = image.naturalHeight * factor; const side = Math.max(imageWidth, imageHeight);
    const nativeAspect = props.type === 'killers';
    const canvasWidth = nativeAspect ? imageWidth : side; const canvasHeight = nativeAspect ? imageHeight : side;
    const offsetX = Math.round((canvasWidth - imageWidth) / 2); const offsetY = Math.round((canvasHeight - imageHeight) / 2); const scale = imageWidth / refWidth;
    canvas.width = canvasWidth; canvas.height = canvasHeight;
    context.clearRect(0, 0, canvasWidth, canvasHeight); context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
    const tiny = document.createElement('canvas'); tiny.width = tiny.height = 16;
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    tiny.getContext('2d')?.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2, crop, crop, 0, 0, 16, 16);
    context.drawImage(tiny, 0, 0, canvasWidth, canvasHeight); context.fillStyle = 'rgba(8,6,17,.62)'; context.fillRect(0, 0, canvasWidth, canvasHeight); context.drawImage(image, offsetX, offsetY, imageWidth, imageHeight);
    context.save(); context.translate(offsetX, offsetY);
    const put = (label: string | number, x: number, y: number, size: number, glow: string, options: { fill?: string; align?: CanvasTextAlign; maxWidth?: number; italic?: boolean } = {}) => text(context, label, x * scale, y * scale, size * scale, options.fill ?? '#f6efff', { align: options.align, maxWidth: options.maxWidth ? options.maxWidth * scale : undefined, glow, stroke: '#1a0d33', italic: options.italic });
    if (props.type === 'rank') {
        const rows = props.rows as RankRow[]; const ranked = rows.slice(0, 8);
        put(props.primary, 563, 241, 30, '#c084fc', { maxWidth: 215 }); put(props.subtitle, 563, 289, 19, '#b9a6ff', { maxWidth: 250 });
        const podium = (place: number, box: [number, number, number, number], nameBox: [number, number, number, number], pointsBox: [number, number, number, number], nameSize: number, pointSize: number) => {
            const row = ranked[place - 1]; if (!row) return;
            const color = colorFor(row.r, row.ri, props.rosterColors); podiumFrame(context, box, color, scale);
            put(row.r.toUpperCase(), nameBox[0] + nameBox[2] / 2, nameBox[1] + nameBox[3] / 2 + 1, nameSize, color, { maxWidth: nameBox[2] - 24 });
            put(`${Math.round(row.v)} PTS`, pointsBox[0] + pointsBox[2] / 2, pointsBox[1] + pointsBox[3] / 2, pointSize, color, { maxWidth: pointsBox[2] - 24 });
        };
        podium(2, [58, 442, 204, 100], [58, 442, 190, 48], [72, 496, 162, 46], 32, 28);
        podium(1, [281, 415, 208, 110], [281, 415, 208, 54], [285, 473, 200, 52], 38, 33);
        podium(3, [519, 442, 204, 100], [519, 442, 190, 48], [533, 496, 162, 46], 32, 28);
        [[4, [36, 589, 326, 55]], [5, [34, 655, 328, 58]], [6, [401, 589, 330, 55]], [7, [401, 655, 330, 58]]].forEach(([placeRaw, boxRaw]) => {
            const place = Number(placeRaw); const box = boxRaw as [number, number, number, number]; const row = ranked[place - 1]; if (!row) return;
            const [x, y, width, height] = box; const centerY = y + height / 2 + 1; const color = colorFor(row.r, row.ri, props.rosterColors);
            lightning(context, box, color, scale); put(`${place}.`, x + 34, centerY, 28, color, { fill: '#ffd34d' });
            put(row.r.toUpperCase(), x + 56, centerY, 31, color, { align: 'left', maxWidth: width - 178 });
            put(`${Math.round(row.v)} PTS`, x + width - 20, centerY, 28, color, { align: 'right', maxWidth: 112 });
        });
    } else {
        const rows = (props.rows as KillerRow[]).slice(0, 15); const s = (value: number) => value * scale;
        const draw = (label: string | number, x: number, y: number, size: number, fill: string, align: CanvasTextAlign = 'center', maxWidth?: number, glow?: string) => text(context, label, s(x), s(y), s(size), fill, { align, maxWidth: maxWidth ? s(maxWidth) : undefined, glow, stroke: '#12091f' });
        if (props.monthView) {
            const gradient = context.createLinearGradient(0, s(294), 0, s(330)); gradient.addColorStop(0, '#160c3c'); gradient.addColorStop(1, '#0c0524');
            context.fillStyle = gradient; context.fillRect(s(452), s(294), s(238), s(36)); draw(props.primary, 571, 313, 27, '#ece3ff', 'center', 215, '#a855f7');
        }
        draw(props.subtitle.toUpperCase(), 382, 349, 15, '#b9a6ff', 'center', 620);
        const tableX = 26; const tableWidth = 713; const headerY = 371; const firstY = 388;
        const medals = ['#ffd34d', '#dfe7f5', '#e8a05a'];
        const columns = { rank: 78, player: 290, roster: 224, kills: 121 };
        const rowGap = 3;
        const background = context.createLinearGradient(0, s(360), 0, s(970));
        background.addColorStop(0, 'rgba(8,5,25,.86)'); background.addColorStop(1, 'rgba(8,5,25,.72)');
        context.fillStyle = background; context.fillRect(s(tableX), s(360), s(tableWidth), s(610));
        draw('#', tableX + columns.rank / 2, headerY, 13, '#c9b8ff');
        draw('JUGADOR', tableX + columns.rank + 10, headerY, 13, '#c9b8ff', 'left');
        draw('ROSTER', tableX + columns.rank + columns.player + columns.roster / 2, headerY, 13, '#c9b8ff');
        draw('KILLS', tableX + tableWidth - 12, headerY, 13, '#c9b8ff', 'right');
        let y = firstY;
        rows.forEach((row, index) => {
            const place = index + 1;
            const topThree = place <= 3;
            const height = topThree ? 48 : 32;
            const centerY = y + height / 2;
            const color = colorFor(row.r, row.ri, props.rosterColors);
            const separators = [tableX + columns.rank, tableX + columns.rank + columns.player, tableX + columns.rank + columns.player + columns.roster];
            lightning(context, [tableX, y, tableWidth, height], color, scale, separators);
            draw(place, tableX + columns.rank / 2, centerY, topThree ? 32 : 22, medals[index] ?? '#f6efff', 'center', undefined, medals[index]);
            draw(row.j.toUpperCase(), tableX + columns.rank + 12, centerY, topThree ? 29 : 21, '#f6efff', 'left', columns.player - 20);
            const n = parseInt(color.slice(1), 16);
            const lightColor = `#${[n >> 16, (n >> 8) & 255, n & 255].map((channel) => Math.round(channel + (255 - channel) * .6).toString(16).padStart(2, '0')).join('')}`;
            draw(row.r.toUpperCase(), tableX + columns.rank + columns.player + columns.roster / 2, centerY, topThree ? 20 : 17, lightColor, 'center', columns.roster - 8, color);
            draw(Math.round(row.k), tableX + tableWidth - 12, centerY, topThree ? 32 : 24, '#fff3c4', 'right', columns.kills - 14, '#f6b92e');
            y += height + rowGap;
        });
    }
    context.restore();
}

function BannerCanvas(props: CanvasProps) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => { props.onCanvas(ref.current); return () => props.onCanvas(null); }, [props.onCanvas]);
    useEffect(() => {
        const canvas = ref.current; const context = canvas?.getContext('2d'); if (!canvas || !context) return;
        let cancelled = false; const image = new Image();
        image.onload = () => { if (cancelled) return; void loadBannerFonts().then(() => { if (!cancelled) renderTemplate(context, canvas, image, props); }); };
        image.onerror = () => toast.error('No se pudo cargar la plantilla del banner'); image.src = props.imageData || defaultImage(props.type);
        return () => { cancelled = true; image.onload = null; image.onerror = null; };
    }, [props.type, props.rows, props.primary, props.subtitle, props.imageData, props.rosterColors, props.monthView]);
    return <canvas ref={ref} width={1530} height={2048} className="h-auto w-full max-w-[440px] rounded-lg border" />;
}

export default function BannersView() {
    const { state, history, banners, saveBanners, setBanners, loading, error, access } = useMythicState();
    const canEdit = access?.role === 'admin' || access?.permissions?.['banners.edit'] === true;
    const [year, setYear] = useState<number | ''>(''); const [month, setMonth] = useState<number | ''>('');
    const [period, setPeriod] = useState<'month' | 'week' | 'day'>('month'); const [week, setWeek] = useState(''); const [date, setDate] = useState(''); const [hour, setHour] = useState<number | ''>('');
    const [killSearch, setKillSearch] = useState(''); const [clanRosterId, setClanRosterId] = useState(''); const [target, setTarget] = useState<'rank' | 'killers'>('rank');
    const [rankCanvas, setRankCanvas] = useState<HTMLCanvasElement | null>(null); const [killCanvas, setKillCanvas] = useState<HTMLCanvasElement | null>(null); const [clanCanvas, setClanCanvas] = useState<HTMLCanvasElement | null>(null); const [saving, setSaving] = useState(false);
    const live = useMemo(() => state ? summarize(state) : null, [state]);
    useEffect(() => { if (year === '' && state) { setYear(Number(state.cfg.y ?? new Date().getFullYear())); setMonth(Number(state.cfg.m ?? new Date().getMonth() + 1)); } }, [state, year]);
    const rosterRows = [...history.R, ...(live?.rosterDays ?? [])] as Record<string, unknown>[];
    const playerRows = [...history.P, ...(live?.players ?? [])] as Record<string, unknown>[];
    const accountByPlayerId = new Map((state?.J ?? []).map((player) => [player.id, player]));
    const rosterColors = Object.fromEntries(state?.R.map((roster) => [roster.id, roster.color ?? '#60a5fa']) ?? []);
    const yearOptions = [...new Set([...rosterRows.map((row) => typeof row.f === 'string' ? weekOf(row.f).year : Number(row.sy ?? row.y)), Number(state?.cfg.y ?? 0)])].filter(Number.isFinite).sort((a, b) => b - a);
    const dateMatchesYearMonth = (row: Record<string, unknown>) => {
        const p = typeof row.f === 'string' ? weekOf(row.f) : { year: Number(row.sy ?? row.y), month: Number(row.sm ?? row.m) };
        return (year === '' || p.year === year) && (month === '' || p.month === month);
    };
    const weeks = [...new Set(rosterRows.filter(dateMatchesYearMonth).map((row) => String(row.w)))].filter(Boolean).sort((a, b) => Number(a) - Number(b));
    const dates = [...new Set(rosterRows.filter(dateMatchesYearMonth).map((row) => String(row.f)))].filter(Boolean).sort();
    const matchesSharedFilter = (row: Record<string, unknown>) => dateMatchesYearMonth(row) && (period !== 'week' || !week || String(row.w) === week) && (period !== 'day' || !date || row.f === date);
    const selectedRows = rosterRows.filter(matchesSharedFilter);
    const selectedPlayerRows = playerRows.filter(matchesSharedFilter);
    const rankRows = Object.values(selectedRows.reduce<Record<string, RankRow>>((result, row) => {
        const name = String(row.r ?? ''); const value = hour === '' ? Number(row.pts ?? 0) : Number((row.h as number[] | undefined)?.[hour] ?? 0);
        const item = result[name] ?? { r: name, v: 0, ri: typeof row.ri === 'string' ? row.ri : undefined };
        item.v += value; result[name] = item; return result;
    }, {})).sort((a, b) => b.v - a.v);
    const normalizedSearch = killSearch.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    const aggregateKillers = (source: Record<string, unknown>[], rosterId?: string) => Object.values(source.reduce<Record<string, KillerRow>>((result, row) => {
        if (rosterId && String(row.ri ?? '') !== rosterId) return result;
        const name = String(row.j ?? '');
        const playerId = String(row.pi ?? name);
        const linkedPlayer = accountByPlayerId.get(playerId);
        const gameName = String(linkedPlayer?.game_name || (typeof row.g === 'string' ? row.g.split(',')[0] : '')).trim();
        const searchText = `${name} ${gameName}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
        if (normalizedSearch && !searchText.includes(normalizedSearch)) return result;
        const label = playerDisplayName(name, gameName);
        const slotKills = Array.isArray(row.sk) ? row.sk as (number | null)[] : [];
        const value = hour === '' ? Number(row.k ?? 0) : Number(slotKills[Number(hour) * 2] ?? 0) + Number(slotKills[Number(hour) * 2 + 1] ?? 0);
        const homeRoster = state?.R.find((roster) => roster.id === linkedPlayer?.r);
        const displayRoster = rosterId ? String(row.r ?? '') : (homeRoster?.n ?? String(row.o ?? row.r ?? ''));
        const colorRosterId = rosterId ? String(row.ri ?? '') : (homeRoster?.id ?? (typeof row.ri === 'string' ? row.ri : undefined));
        const item = result[playerId] ?? { j: label, r: displayRoster, k: 0, ri: colorRosterId };
        item.k += value; result[playerId] = item; return result;
    }, {})).sort((a, b) => b.k - a.k || a.j.localeCompare(b.j)).slice(0, 15);
    const killers = aggregateKillers(selectedPlayerRows);
    const selectedClanId = clanRosterId || state?.R[0]?.id || '';
    const selectedClan = state?.R.find((roster) => roster.id === selectedClanId);
    const clanKillers = aggregateKillers(selectedPlayerRows, selectedClanId);
    const monthName = month ? monthNames[month - 1] : 'Todos los meses';
    const periodLabel = period === 'month' ? `MES COMPLETO · ${monthName} ${year || ''}` : period === 'week' ? `SEMANA ${week || 'TODAS'} · ${monthName} ${year || ''}` : `DÍA ${date || 'TODOS'} · ${monthName} ${year || ''}`;
    const filterSubtitle = `${periodLabel} · ${hour === '' ? 'TODOS LOS HORARIOS' : `${Number(hour) + 7}:00 PM MX`}`;
    const rankPrimary = 'TODOS LOS CLANES';
    const rankSubtitle = filterSubtitle;
    const killPrimary = 'TODOS LOS CLANES';
    const killSubtitle = filterSubtitle;
    const clanPrimary = `CLAN · ${selectedClan?.n.toUpperCase() ?? 'SELECCIONA'}`;
    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando banners…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    const upload = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]; event.target.value = ''; if (!file) return;
        if (!file.type.startsWith('image/')) return toast.error('Selecciona una imagen'); if (file.size > 5_000_000) return toast.error('La plantilla debe pesar menos de 5 MB');
        const reader = new FileReader(); reader.onload = () => {
            const next = { ...banners, [target]: String(reader.result) }; setBanners(next); setSaving(true);
            void saveBanners(next).then(() => toast.success('Plantilla guardada')).catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar')).finally(() => setSaving(false));
        }; reader.readAsDataURL(file);
    };
    const restore = () => { const next: MythicBanners = { ...banners, [target]: null }; setBanners(next); setSaving(true); void saveBanners(next).then(() => toast.success('Plantilla original restaurada')).catch((cause: unknown) => toast.error(cause instanceof Error ? cause.message : 'No se pudo restaurar')).finally(() => setSaving(false)); };
    const download = (canvas: HTMLCanvasElement | null, filename: string) => { if (!canvas) return; const link = document.createElement('a'); link.download = filename; link.href = canvas.toDataURL('image/png'); document.body.append(link); link.click(); link.remove(); };
    return <main className="w-full space-y-5 p-4">
        <header><h1 className="text-xl font-bold">Banners</h1><p className="text-sm text-muted-foreground">Configura filtros, revisa las imágenes y consulta los datos de cada ranking.</p></header>
        {canEdit && <section className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"><label className="grid gap-1 text-sm">Plantilla<select className={inputClass} value={target} onChange={(event) => setTarget(event.target.value as 'rank' | 'killers')}><option value="rank">Ranking interno</option><option value="killers">Top 15 killers</option></select></label><label className="grid gap-1 text-sm">Subir otra plantilla<input type="file" accept="image/*" onChange={upload} /></label><button className="rounded border px-3 py-2 text-sm disabled:opacity-50" disabled={saving || !banners[target]} onClick={restore}>Restaurar plantilla original</button></section>}
        <section className="space-y-4 rounded-xl border bg-card p-4"><h2 className="font-semibold">Filtros compartidos</h2><p className="text-sm text-muted-foreground">El período y el horario actualizan ambos rankings. La búsqueda por jugador filtra los Top Killers globales y por clan.</p><div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-sm">Año<select className={inputClass} value={year} onChange={(event) => setYear(event.target.value ? Number(event.target.value) : '')}><option value="">Todos</option>{yearOptions.map((value) => <option key={value}>{value}</option>)}</select></label><label className="grid gap-1 text-sm">Mes<select className={inputClass} value={month} onChange={(event) => setMonth(event.target.value ? Number(event.target.value) : '')}><option value="">Todos</option>{monthNames.map((value, index) => <option key={value} value={index + 1}>{value}</option>)}</select></label><label className="grid gap-1 text-sm">Período<select className={inputClass} value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}><option value="month">Mes</option><option value="week">Semana</option><option value="day">Día</option></select></label>{period === 'week' && <label className="grid gap-1 text-sm">Semana<select className={inputClass} value={week} onChange={(event) => setWeek(event.target.value)}><option value="">Todas</option>{weeks.map((value) => <option key={value}>{value}</option>)}</select></label>}{period === 'day' && <label className="grid gap-1 text-sm">Fecha<select className={inputClass} value={date} onChange={(event) => setDate(event.target.value)}><option value="">Todas</option>{dates.map((value) => <option key={value}>{value}</option>)}</select></label>}<label className="grid gap-1 text-sm">Horario<select className={inputClass} value={hour} onChange={(event) => setHour(event.target.value === '' ? '' : Number(event.target.value))}><option value="">Todos</option>{['7:00 p. m.', '8:00 p. m.', '9:00 p. m.', '10:00 p. m.'].map((value, index) => <option key={value} value={index}>{value}</option>)}</select></label><label className="grid gap-1 text-sm">Jugador<input className={inputClass} type="search" value={killSearch} onChange={(event) => setKillSearch(event.target.value)} placeholder="Nombre o game name" /></label></div></section>
        <section className="space-y-4 rounded-xl border bg-card p-4">
            <div><h2 className="font-semibold">Ranking interno · Top killers (entre todos los clanes)</h2><p className="text-sm text-muted-foreground">El período compartido controla las tres vistas. El tercer banner muestra los killers del clan seleccionado.</p></div>
            <div className="grid items-start gap-4 xl:grid-cols-3">
                <section className="space-y-3 rounded-xl border bg-card p-4"><h3 className="font-semibold">Ranking interno global</h3><div className="flex flex-col items-center gap-3"><BannerCanvas type="rank" rows={rankRows} primary={rankPrimary} subtitle={rankSubtitle} imageData={banners.rank} rosterColors={rosterColors} monthView={period === 'month'} onCanvas={setRankCanvas} /><button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => download(rankCanvas, 'mythic-shadows-ranking-global.png')}>Descargar ranking global</button></div></section>
                <section className="space-y-3 rounded-xl border bg-card p-4"><h3 className="font-semibold">Top killers global</h3><div className="flex flex-col items-center gap-3"><BannerCanvas type="killers" rows={killers} primary={killPrimary} subtitle={killSubtitle} imageData={banners.killers} rosterColors={rosterColors} monthView onCanvas={setKillCanvas} /><button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => download(killCanvas, 'mythic-shadows-top-killers-global.png')}>Descargar top killers global</button></div></section>
                <section className="space-y-3 rounded-xl border bg-card p-4"><div><h3 className="font-semibold">Top killers por clan</h3><label className="mt-2 grid gap-1 text-sm">Clan<select className={inputClass} value={selectedClanId} onChange={(event) => setClanRosterId(event.target.value)}>{(state?.R ?? []).map((roster) => <option key={roster.id} value={roster.id}>{roster.n}</option>)}</select></label></div>{selectedClan ? <><div className="flex flex-col items-center gap-3"><BannerCanvas type="killers" rows={clanKillers} primary={clanPrimary} subtitle={filterSubtitle} imageData={banners.killers} rosterColors={rosterColors} monthView onCanvas={setClanCanvas} /><button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => download(clanCanvas, `top-killers-${selectedClan.n.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`)}>Descargar banner de {selectedClan.n}</button></div></> : <p className="text-sm text-muted-foreground">Crea un clan para generar su ranking.</p>}</section>
            </div>
            <div className="grid gap-4 xl:grid-cols-3"><section className="space-y-2 rounded-xl border bg-card p-4"><BannerTable title="Tabla · Ranking interno global" headers={['#', 'Clan', 'Puntos']} rows={rankRows.slice(0, 8).map((row, index) => [index + 1, row.r, Math.round(row.v)])} /></section><section className="space-y-2 rounded-xl border bg-card p-4"><BannerTable title="Tabla · Top killers global" headers={['#', 'Jugador', 'Clan', 'Kills']} rows={killers.map((row, index) => [index + 1, row.j, row.r, Math.round(row.k)])} /></section><section className="space-y-2 rounded-xl border bg-card p-4"><BannerTable title={`Top killers · ${selectedClan?.n ?? 'Clan'}`} headers={['#', 'Jugador', 'Kills']} rows={clanKillers.map((row, index) => [index + 1, row.j, Math.round(row.k)])} /></section></div>
        </section>
    </main>;
}

function BannerTable({ title, headers, rows }: { title: string; headers: string[]; rows: unknown[][] }) {
    return <section className="space-y-2"><h3 className="font-semibold">{title}</h3><div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[360px] text-sm"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((value, column) => <td key={column}>{String(value ?? '')}</td>)}</tr>)}</tbody></table>{rows.length === 0 && <p className="p-3 text-sm text-muted-foreground">Sin datos para este período.</p>}</div></section>;
}
