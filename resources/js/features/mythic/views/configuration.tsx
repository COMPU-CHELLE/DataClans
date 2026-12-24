import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useMythicState } from '../state-context';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const HOURS = ['7:00 p. m.', '8:00 p. m.', '9:00 p. m.', '10:00 p. m.'];
type Config = { y: number; m: number; vk: number; pos: number[]; slotKills: number[]; activeHours: boolean[] };

export default function ConfigurationView() {
    const { state, loading, error, saveState, access } = useMythicState();
    const [config, setConfig] = useState<Config | null>(null);
    const [saving, setSaving] = useState(false);
    useEffect(() => {
        if (!state) return;
        const current = state.cfg as Partial<Config>;
        setConfig({ y: Number(current.y ?? new Date().getFullYear()), m: Number(current.m ?? 1), vk: Number(current.vk ?? 1), pos: current.pos ?? Array.from({ length: 25 }, () => 0), slotKills: current.slotKills ?? Array.from({ length: 8 }, () => Number(current.vk ?? 1)), activeHours: current.activeHours ?? [true, true, true, true] });
    }, [state]);

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando configuración…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    if (access?.role !== 'admin') return <p className="p-6 text-sm text-muted-foreground">Solo un administrador puede cambiar la configuración.</p>;
    if (!state || !config) return <p className="p-6 text-sm text-muted-foreground">No hay datos de configuración disponibles.</p>;

    const setField = <K extends keyof Config>(key: K, value: Config[K]) => setConfig((current) => current ? { ...current, [key]: value } : current);
    const updateNumberArray = (key: 'pos' | 'slotKills', index: number, value: string) => setConfig((current) => current ? { ...current, [key]: current[key].map((item, itemIndex) => itemIndex === index ? Number(value) : item) } : current);
    const save = async () => {
        setSaving(true);
        try { await saveState({ ...state, cfg: config }); toast.success('Configuración guardada'); }
        catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo guardar la configuración'); }
        finally { setSaving(false); }
    };

    return <main className="w-full space-y-5 p-4">
        <header><h1 className="text-xl font-bold">Configuración</h1><p className="text-sm text-muted-foreground">Mes de captura, horarios y puntuación del juego.</p></header>
        <section className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2"><label className="grid gap-1 text-sm">Año de captura<input className="rounded-md border bg-background px-3 py-2" type="number" min="2000" max="2100" value={config.y} onChange={(event) => setField('y', Number(event.target.value))} /></label><label className="grid gap-1 text-sm">Mes de captura<select className="rounded-md border bg-background px-3 py-2" value={config.m} onChange={(event) => setField('m', Number(event.target.value))}>{MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></label><p className="text-sm text-muted-foreground sm:col-span-2">Cambiar el mes no mueve capturas guardadas. Usa Cierre de mes para archivarlas y avanzar.</p></section>
        <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Horarios activos</h2><div className="flex flex-wrap gap-4">{HOURS.map((hour, index) => <label key={hour} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={config.activeHours[index] !== false} onChange={(event) => { const next = config.activeHours.map((active, item) => item === index ? event.target.checked : active); if (!next.some(Boolean)) return toast.error('Debe quedar al menos un horario activo'); setField('activeHours', next); }} />{hour}</label>)}</div><p className="text-xs text-muted-foreground">Los horarios desactivados se ocultan en las capturas y no se incluyen en los cálculos.</p></section>
        <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Puntos por kill y sala</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{HOURS.flatMap((hour, hourIndex) => [1, 2].map((room) => { const index = hourIndex * 2 + room - 1; return <label key={index} className="grid gap-1 text-sm">{hour} · S{room}<input className="rounded-md border bg-background px-3 py-2" type="number" min="0" step="0.1" value={config.slotKills[index] ?? config.vk} onChange={(event) => updateNumberArray('slotKills', index, event.target.value)} /></label>; }))}</div></section>
        <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">Puntos por posición</h2><div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">{config.pos.map((points, index) => <label key={index} className="grid gap-1 text-sm">Puesto {index + 1}<input className="rounded-md border bg-background px-3 py-2" type="number" min="0" step="0.1" value={points} onChange={(event) => updateNumberArray('pos', index, event.target.value)} /></label>)}</div></section>
        <button className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={saving} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar configuración'}</button>
    </main>;
}
