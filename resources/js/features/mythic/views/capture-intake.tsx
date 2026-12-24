import { useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import { toast } from 'sonner';
import type { GamePlayer } from '../types';
import { playerDisplayName } from '../player-name';

type OcrWorker = {
    recognize: (image: unknown, options?: unknown, output?: unknown) => Promise<{ data: { text?: string } }>;
    setParameters: (parameters: Record<string, string>) => Promise<void>;
};
type ReadResult = { position: number | null; capturedAt: string | null; players: { name: string; names: string[]; kills: number | null }[]; warnings: string[] };
type OcrRuntime = {
    Tesseract: { createWorker: (languages: string, mode: number, options: Record<string, unknown>) => Promise<OcrWorker> };
    MSCapture: {
        binarize: (pixels: Uint8ClampedArray, threshold: number | null, invert: boolean) => Uint8ClampedArray;
        readCapture: (io: { crop: (zone: number[], scale: number, threshold: number | null, invert: boolean) => { zone: number[]; scale: number; threshold: number | null; invert: boolean }; recognize: (image: { zone: number[]; scale: number; threshold: number | null; invert: boolean }, options: { psm: number; whitelist?: string }) => Promise<string> }, options: { requireHeader: boolean; candidateNames: string[] }) => Promise<ReadResult | null>;
    };
};
type IntakeRow = { name: string; kills: number | null; playerId: string };
type Props = {
    rosterName: string;
    players: GamePlayer[];
    dates: string[];
    hours: number[];
    onApply: (date: string, hour: number, room: number, position: number | null, rows: IntakeRow[]) => void;
};

let scriptsReady: Promise<void> | null = null;
let worker: OcrWorker | null = null;
const inputClass = 'rounded-md border border-input bg-background px-3 py-2 text-sm';
const dateLabel = (date: string) => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const weekStart = (date: string) => { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() - ((value.getUTCDay() + 6) % 7)); return value.toISOString().slice(0, 10); };
const localToday = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };

function loadScript(src: string, id: string) {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing?.dataset.loaded === 'true') return Promise.resolve();
    if (existing) return new Promise<void>((resolve, reject) => { existing.addEventListener('load', () => resolve(), { once: true }); existing.addEventListener('error', () => reject(new Error('No se pudo cargar el lector local')), { once: true }); });
    return new Promise<void>((resolve, reject) => {
        const script = document.createElement('script'); script.id = id; script.src = src; script.async = true;
        script.onload = () => { script.dataset.loaded = 'true'; resolve(); };
        script.onerror = () => { script.remove(); reject(new Error('No se pudo cargar el lector local')); };
        document.head.appendChild(script);
    });
}

async function getWorker() {
    scriptsReady ??= Promise.all([loadScript('/app/ocr/tesseract.min.js', 'mythic-tesseract'), loadScript('/app/ocr/ms-capture-reader.js', 'mythic-capture-reader')]).then(() => undefined);
    await scriptsReady;
    if (!worker) {
        const runtime = window as unknown as Window & Partial<OcrRuntime>;
        if (!runtime.Tesseract) throw new Error('El lector OCR no está disponible.');
        worker = await runtime.Tesseract.createWorker('eng+spa', 1, {
            workerPath: '/app/ocr/worker.min.js', corePath: '/app/ocr/core/tesseract-core-lstm.wasm.js',
            langPath: '/app/ocr/lang', workerBlobURL: false, gzip: false,
        });
    }
    return worker;
}

function normalize(value: string) {
    return value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(?:ms|m5|мѕ)[\s\p{P}\p{S}]+/u, '').replace(/[^a-z0-9]/g, '');
}

function toDataUrl(file: File) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('No se pudo abrir la imagen')); reader.readAsDataURL(file);
    });
}

export default function CaptureIntake({ rosterName, players, dates, hours, onApply }: Props) {
    const today = localToday();
    const [date, setDate] = useState([...dates].filter((item) => item <= today).pop() ?? dates[0] ?? '');
    const weeks = useMemo(() => [...new Set(dates.map(weekStart))], [dates]);
    const [week, setWeek] = useState(() => weekStart([...dates].filter((item) => item <= today).pop() ?? dates[0] ?? ''));
    const weekDates = dates.filter((item) => weekStart(item) === week);
    const [hour, setHour] = useState(hours[0] ?? 7);
    const [room, setRoom] = useState(1);
    const [position, setPosition] = useState<number | ''>('');
    const [rows, setRows] = useState<IntakeRow[]>([]);
    const [preview, setPreview] = useState('');
    const [reading, setReading] = useState(false);
    const activePlayers = useMemo(() => players.filter((player) => player.e), [players]);
    useEffect(() => { if (!dates.includes(date)) setDate([...dates].filter((item) => item <= today).pop() ?? dates[0] ?? ''); }, [date, dates, today]);
    useEffect(() => { if (date && weekStart(date) !== week) setWeek(weekStart(date)); }, [date, week]);
    useEffect(() => { if (!hours.includes(hour)) setHour(hours[0] ?? 7); }, [hour, hours]);

    const readImage = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) return toast.error('Selecciona una imagen válida');
        if (file.size > 12 * 1024 * 1024) return toast.error('La captura debe pesar menos de 12 MB');
        setReading(true);
        try {
            toast.info('Leyendo captura en este dispositivo…');
            const ocr = await getWorker();
            const runtime = window as unknown as Window & Partial<OcrRuntime>;
            const image = new Image(); const url = URL.createObjectURL(file);
            let result: ReadResult | null;
            try {
                await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('No se pudo abrir la captura')); image.src = url; });
                const io = {
                    crop: (zone: number[], scale: number, threshold: number | null, invert: boolean) => ({ zone, scale, threshold, invert }),
                    recognize: async (crop: { zone: number[]; scale: number; threshold: number | null; invert: boolean }, options: { psm: number; whitelist?: string }) => {
                        const [x1, y1, x2, y2] = crop.zone;
                        const width = image.naturalWidth; const height = image.naturalHeight;
                        const x = Math.round(x1 * width); const y = Math.round(y1 * height);
                        const w = Math.max(1, Math.round((x2 - x1) * width)); const h = Math.max(1, Math.round((y2 - y1) * height));
                        const canvas = document.createElement('canvas'); canvas.width = w * crop.scale; canvas.height = h * crop.scale;
                        const context = canvas.getContext('2d', { willReadFrequently: true });
                        if (!context) throw new Error('No se pudo procesar la imagen');
                        context.imageSmoothingEnabled = false; context.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
                        if (crop.threshold != null || crop.invert) {
                            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
                            pixels.data.set(runtime.MSCapture?.binarize(pixels.data, crop.threshold, crop.invert) ?? pixels.data);
                            context.putImageData(pixels, 0, 0);
                        }
                        await ocr.setParameters({ tessedit_pageseg_mode: String(options.psm), tessedit_char_whitelist: options.whitelist ?? '' });
                        return (await ocr.recognize(canvas)).data.text ?? '';
                    },
                };
                result = await runtime.MSCapture?.readCapture(io, {
                    requireHeader: true,
                    candidateNames: activePlayers.flatMap((player) => [player.n, player.game_name, ...player.g.split(',')]),
                }) ?? null;
                setPreview(await toDataUrl(file));
            } finally {
                try { await ocr.setParameters({ tessedit_pageseg_mode: '3', tessedit_char_whitelist: '' }); } catch { /* OCR may have stopped. */ }
                URL.revokeObjectURL(url);
            }
            if (!result) return toast.error('No reconocí una pantalla de resultados compatible. Puedes llenar las kills manualmente en la hoja.');
            const detectedDate = result.capturedAt?.match(/\b20\d{2}-\d{2}-\d{2}\b/)?.[0];
            if (detectedDate && dates.includes(detectedDate)) setDate(detectedDate);
            else if (detectedDate) toast.warning(`La captura indica ${detectedDate}. Verifica la fecha elegida.`);
            const mapped = result.players.map((row) => {
                const candidates = [row.name, ...row.names].map(normalize).filter(Boolean);
                const player = activePlayers.find((item) => [item.n, item.game_name, ...item.g.split(',')].some((name) => candidates.includes(normalize(name))));
                return { name: row.name, kills: row.kills, playerId: player?.id ?? '' };
            });
            setRows(mapped); setPosition(result.position ?? '');
            if (result.warnings.length) toast.warning(result.warnings[0]);
            else toast.success('Captura leída. Revisa los nombres y kills antes de aplicarla.');
        } catch (cause) {
            toast.error(cause instanceof Error ? cause.message : 'No se pudo leer la captura');
        } finally { setReading(false); }
    };

    const apply = () => {
        const selected = rows.filter((row) => row.playerId && row.playerId !== 'x');
        if (selected.some((row) => row.kills == null || row.kills < 0)) return toast.error('Revisa las kills detectadas');
        if (new Set(selected.map((row) => row.playerId)).size !== selected.length) return toast.error('Hay un jugador seleccionado más de una vez');
        if (!selected.length) return toast.error('Asigna al menos un jugador antes de aplicar la captura');
        onApply(date, hour, room, position === '' ? null : Number(position), selected);
        setRows([]); setPreview('');
    };

    return <section className="capture-intake space-y-3 rounded-xl border bg-card p-4">
        <div><h2 className="font-semibold">Toma de captura</h2><p className="text-sm text-muted-foreground">Sube la pantalla de resultados para leer puesto, jugadores y kills. Confirma cada fila antes de aplicarla a {rosterName}.</p></div>
        <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm">Semana<select className={inputClass} value={week} onChange={(event) => { setWeek(event.target.value); const nextDates = dates.filter((item) => weekStart(item) === event.target.value); if (nextDates.length) setDate(nextDates.find((item) => item <= today) ?? nextDates[0]); }}>{weeks.map((item, index) => <option key={item} value={item}>Semana {index + 1}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Día<select className={inputClass} value={date} onChange={(event) => setDate(event.target.value)}>{weekDates.map((item) => <option key={item} value={item}>{dateLabel(item)}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Horario<select className={inputClass} value={hour} onChange={(event) => setHour(Number(event.target.value))}>{hours.map((item) => <option key={item} value={item}>{item}:00 p. m.</option>)}</select></label>
            <label className="grid gap-1 text-sm">Sala<select className={inputClass} value={room} onChange={(event) => setRoom(Number(event.target.value))}><option value={1}>S1</option><option value={2}>S2</option></select></label>
            <label className="grid gap-1 text-sm">Puesto<input className={`${inputClass} w-24`} type="number" min="1" max="25" value={position} onChange={(event) => setPosition(event.target.value ? Number(event.target.value) : '')} /></label>
            <label className="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">{reading ? 'Leyendo…' : '📷 Subir captura'}<input className="sr-only" type="file" accept="image/*" disabled={reading} onChange={(event) => void readImage(event)} /></label>
        </div>
        {rows.length > 0 && <div className="grid gap-3 lg:grid-cols-[180px_minmax(0,1fr)]">
            {preview && <img src={preview} alt="Vista previa de la captura subida" className="w-full rounded-lg border object-contain" />}
            <div className="space-y-3"><div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[620px] text-sm"><thead><tr><th>Nombre leído</th><th>Kills</th><th>Vincular jugador</th></tr></thead><tbody>{rows.map((row, index) => <tr key={`${row.name}-${index}`}><td>«{row.name || 'Sin nombre'}»</td><td><input className={`${inputClass} w-20`} type="number" min="0" max="100" value={row.kills ?? ''} onChange={(event) => setRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, kills: event.target.value === '' ? null : Number(event.target.value) } : item))} /></td><td><select className={inputClass} value={row.playerId} onChange={(event) => setRows((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, playerId: event.target.value } : item))}><option value="">Selecciona jugador</option><option value="x">Ignorar esta fila</option>{activePlayers.map((player) => <option key={player.id} value={player.id}>{playerDisplayName(player.n, player.game_name)}</option>)}</select></td></tr>)}</tbody></table></div><div className="flex flex-wrap gap-2"><button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={apply}>Aplicar captura al día</button><button className="rounded border px-4 py-2 text-sm" onClick={() => { setRows([]); setPreview(''); }}>Cancelar</button></div></div>
        </div>}
    </section>;
}
