import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useMythicState } from '../state-context';
import type { Roster } from '../types';

const inputClass = 'rounded-md border border-input bg-background px-3 py-2 text-sm';

export default function RostersView({ onOpenSheet }: { onOpenSheet: (rosterId: string) => void }) {
    const { state, history, loading, error, saveState, setState, access } = useMythicState();
    const [name, setName] = useState('');
    const [saving, setSaving] = useState(false);
    const canEdit = access?.role === 'admin' || access?.permissions?.['state.edit'] === true;

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando rosters…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    if (!state) return <p className="p-6 text-sm text-muted-foreground">No hay datos iniciales disponibles para este usuario.</p>;

    const update = async (rosters: Roster[]) => {
        setSaving(true);
        try {
            await saveState({ ...state, R: rosters });
            toast.success('Rosters guardados');
        } catch (cause) {
            toast.error(cause instanceof Error ? cause.message : 'No se pudieron guardar los rosters');
        } finally {
            setSaving(false);
        }
    };

    const addRoster = async () => {
        const cleanName = name.trim();
        if (!cleanName) return;
        if (state.R.length >= 14) return toast.error('Máximo 14 rosters');
        if (state.R.some((roster) => roster.n.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) return toast.error('Ya existe un roster con ese nombre');
        const id = `r${crypto.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2, 8)}`}`;
        const roster: Roster = { id, n: cleanName, color: '#2f6bff' };
        await update([...state.R, roster]);
        setName('');
    };

    const rename = async (roster: Roster, nextName: string) => {
        const cleanName = nextName.trim();
        if (!cleanName || cleanName === roster.n) return;
        if (state.R.some((item) => item.id !== roster.id && item.n.toLocaleLowerCase() === cleanName.toLocaleLowerCase())) return toast.error('Ya existe un roster con ese nombre');
        const renamedHistory: typeof history = {
            R: history.R.map((row) => row.r === roster.n ? { ...row, r: cleanName } : row),
            P: history.P.map((row) => ({ ...row, ...(row.r === roster.n ? { r: cleanName } : {}), ...(row.o === roster.n ? { o: cleanName } : {}) })),
        };
        setSaving(true);
        try {
            const nextState = { ...state, R: state.R.map((item) => item.id === roster.id ? { ...item, n: cleanName } : item) };
            setState(nextState);
            await saveState(nextState, renamedHistory, true);
            toast.success('Roster renombrado');
        } catch (cause) {
            toast.error(cause instanceof Error ? cause.message : 'No se pudo renombrar el roster');
        } finally {
            setSaving(false);
        }
    };

    const updateColor = async (roster: Roster, color: string) => {
        if (!/^#[\da-f]{6}$/i.test(color)) return;
        await update(state.R.map((item) => item.id === roster.id ? { ...item, color } : item));
    };

    const remove = async (roster: Roster) => {
        if (!window.confirm(`¿Eliminar ${roster.n}? Sus capturas actuales también se eliminarán y sus jugadores quedarán sin roster.`)) return;
        const nextState = {
            ...state,
            R: state.R.filter((item) => item.id !== roster.id),
            J: state.J.map((player) => player.r === roster.id ? { ...player, r: '' } : player),
            C: Object.fromEntries(Object.entries(state.C).filter(([id]) => id !== roster.id)),
            ro: state.ro === roster.id ? state.R.find((item) => item.id !== roster.id)?.id ?? '' : state.ro,
        };
        setSaving(true);
        try {
            setState(nextState);
            await saveState(nextState);
            toast.success('Roster eliminado');
        } catch (cause) {
            toast.error(cause instanceof Error ? cause.message : 'No se pudo eliminar el roster');
        } finally {
            setSaving(false);
        }
    };

    return (
        <main className="w-full max-w-none space-y-5 p-4">
            <header><h1 className="text-xl font-bold">Rosters</h1><p className="text-sm text-muted-foreground">Administra los equipos y abre su hoja de captura.</p></header>
            {canEdit && <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void addRoster(); }}>
                <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="Nombre del roster" />
                <button className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={saving || !name.trim()}>Agregar roster</button>
            </form>}
            <div className="overflow-x-auto rounded-lg border bg-card">
                <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-muted"><tr><th className="p-3">Roster</th><th className="p-3">Jugadores activos</th><th className="p-3">Estado</th><th className="p-3">Acciones</th></tr></thead>
                    <tbody>{state.R.map((roster) => {
                        const count = state.J.filter((player) => player.r === roster.id && player.e).length;
                        return <tr key={roster.id} className="border-t">
                            <td className="p-3"><div className="flex items-center gap-2">{canEdit && <input type="color" aria-label={`Color de ${roster.n}`} value={roster.color ?? '#60a5fa'} onChange={(event) => { void updateColor(roster, event.target.value); }} className="size-8 cursor-pointer rounded border-0 bg-transparent p-0" />}{canEdit ? <input aria-label={`Nombre del roster ${roster.n}`} className={`${inputClass} min-w-48`} defaultValue={roster.n} onBlur={(event) => { void rename(roster, event.currentTarget.value); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /> : <span className="font-medium">{roster.n}</span>}</div></td>
                            <td className="p-3">{count}</td><td className="p-3">{count > 12 ? 'Más de 12 activos' : count ? 'Activo' : 'Sin jugadores'}</td>
                            <td className="p-3"><div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => onOpenSheet(roster.id)}>Hoja de datos</Button>{canEdit && <Button type="button" size="sm" variant="destructive" disabled={saving} onClick={() => void remove(roster)}>Eliminar</Button>}</div></td>
                        </tr>;
                    })}</tbody>
                </table>
                {state.R.length === 0 && <p className="p-6 text-sm text-muted-foreground">No hay rosters.</p>}
            </div>
        </main>
    );
}
