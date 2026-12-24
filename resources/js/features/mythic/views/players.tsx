import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { useMythicState } from '../state-context';
import type { GamePlayer } from '../types';

const inputClass = 'rounded-md border border-input bg-background px-2 py-1.5 text-sm';
const whatsappUrl = (number?: string | null): string | null => {
    const digits = (number ?? '').replace(/\D/g, '');
    return digits.length >= 8 ? `https://wa.me/${digits}` : null;
};
const nextPlayerId = (players: GamePlayer[]): string => {
    const maxId = players.reduce((max, player) => {
        const match = /^J(\d+)$/i.exec(player.id);
        return match ? Math.max(max, Number(match[1])) : max;
    }, 0);

    return `J${String(maxId + 1).padStart(3, '0')}`;
};

export default function PlayersView() {
    const { state, history, loading, error, saveState, setState, setHistory, access } = useMythicState();
    const [filterRoster, setFilterRoster] = useState('');
    const [search, setSearch] = useState('');
    const [draft, setDraft] = useState({ n: '', game_name: '', uid: '', whatsapp_number: '', r: '' });
    const [saving, setSaving] = useState(false);
    const canEdit = access?.role === 'admin' || access?.permissions?.['state.edit'] === true;

    const players = useMemo(() => {
        if (!state) return [];
        const term = search.trim().toLocaleLowerCase();
        return state.J.filter((player) => (!filterRoster || player.r === filterRoster) && (!term || [player.n, player.game_name, player.uid].some((value) => value?.toLocaleLowerCase().includes(term))));
    }, [filterRoster, search, state]);

    if (loading) return <p className="p-6 text-sm text-muted-foreground">Cargando jugadores…</p>;
    if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
    if (!state) return <p className="p-6 text-sm text-muted-foreground">No hay datos iniciales disponibles para este usuario.</p>;

    const commit = async (nextPlayers: GamePlayer[]) => {
        setSaving(true);
        const nextState = { ...state, J: nextPlayers };
        setState(nextState);
        try {
            await saveState(nextState);
            toast.success('Jugadores guardados');
        } catch (cause) {
            toast.error(cause instanceof Error ? cause.message : 'No se pudieron guardar los jugadores');
        } finally {
            setSaving(false);
        }
    };

    const add = async (event: FormEvent) => {
        event.preventDefault();
        const name = draft.n.trim();
        const uid = draft.uid.trim();
        const nick = draft.game_name.trim();
        if (!name) return;
        if (state.J.length >= 300) return toast.error('Máximo 300 jugadores');
        if (state.J.some((player) => player.n.toLocaleLowerCase() === name.toLocaleLowerCase())) return toast.error('Ya existe un jugador con ese nombre');
        if (uid && !/^[A-Za-z0-9_-]+$/.test(uid)) return toast.error('El UID solo admite letras, números, guion y guion bajo');
        if (uid && state.J.some((player) => player.uid?.toLocaleLowerCase() === uid.toLocaleLowerCase())) return toast.error('Ya existe un jugador con ese UID');
        if (draft.whatsapp_number && !/^[0-9+().\s-]{6,30}$/.test(draft.whatsapp_number)) return toast.error('Ingresa un número de WhatsApp válido con código de país');
        const assignedCount = state.J.filter((player) => player.e && player.r === draft.r).length;
        if (draft.r && assignedCount >= 12) return toast.error('Máximo 12 jugadores activos por roster');
        const player: GamePlayer = { id: nextPlayerId(state.J), n: name, game_name: nick.split(',')[0].trim(), g: nick, uid: uid || null, whatsapp_number: draft.whatsapp_number || null, r: draft.r, e: true, socials: {} };
        await commit([...state.J, player]);
        setDraft({ n: '', game_name: '', uid: '', whatsapp_number: '', r: draft.r });
    };

    const updatePlayer = (playerId: string, changes: Partial<GamePlayer>) => {
        const next = state.J.map((player) => player.id === playerId ? { ...player, ...changes } : player);
        const player = next.find((item) => item.id === playerId);
        if (!player) return;
        if (changes.uid && next.some((item) => item.id !== playerId && item.uid?.toLocaleLowerCase() === changes.uid?.toLocaleLowerCase())) return toast.error('Ese UID ya pertenece a otro jugador');
        if (player.e && player.r && next.filter((item) => item.e && item.r === player.r).length > 12) return toast.error('Máximo 12 jugadores activos por roster');
        void commit(next);
    };

    const renamePlayer = async (player: GamePlayer, nextName: string) => {
        const name = nextName.trim();
        if (!name || name === player.n) return;
        if (state.J.some((item) => item.id !== player.id && item.n.toLocaleLowerCase() === name.toLocaleLowerCase())) return toast.error('Ya existe un jugador con ese nombre');
        const nextState = { ...state, J: state.J.map((item) => item.id === player.id ? { ...item, n: name } : item) };
        const nextHistory = { ...history, P: history.P.map((row) => row.j === player.n ? { ...row, j: name } : row) };
        setState(nextState);
        setHistory(nextHistory);
        setSaving(true);
        try { await saveState(nextState, nextHistory, true); toast.success('Nombre de jugador actualizado'); }
        catch (cause) { toast.error(cause instanceof Error ? cause.message : 'No se pudo cambiar el nombre'); }
        finally { setSaving(false); }
    };

    const remove = (player: GamePlayer) => {
        if (!window.confirm(`¿Eliminar al jugador ${player.n}?`)) return;
        void commit(state.J.filter((item) => item.id !== player.id));
    };

    return (
        <main className="w-full max-w-none space-y-5 p-4">
            <header><h1 className="text-xl font-bold">Jugadores</h1><p className="text-sm text-muted-foreground">El nombre de cuenta sirve para iniciar sesión. El nick del juego es el nombre visible dentro del juego; son campos distintos.</p></header>
            <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-sm">Roster<select className={inputClass} value={filterRoster} onChange={(event) => setFilterRoster(event.target.value)}><option value="">Todos</option>{state.R.map((roster) => <option key={roster.id} value={roster.id}>{roster.n}</option>)}</select></label>
                <label className="grid gap-1 text-sm">Buscar jugador<input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, nick o UID" /></label>
                <span className="pb-2 text-sm text-muted-foreground">{players.length} jugadores</span>
            </div>
            {canEdit && <form onSubmit={(event) => void add(event)} className="grid gap-2 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-6">
                <input className={inputClass} value={draft.n} onChange={(event) => setDraft({ ...draft, n: event.target.value })} placeholder="Nombre real" maxLength={120} required />
                <input className={inputClass} value={draft.game_name} onChange={(event) => setDraft({ ...draft, game_name: event.target.value })} placeholder="Nick en el juego" maxLength={120} />
                <input className={inputClass} value={draft.uid} onChange={(event) => setDraft({ ...draft, uid: event.target.value })} placeholder="UID" />
                <input className={inputClass} value={draft.whatsapp_number} onChange={(event) => setDraft({ ...draft, whatsapp_number: event.target.value })} placeholder="WhatsApp +57…" />
                <select className={inputClass} value={draft.r} onChange={(event) => setDraft({ ...draft, r: event.target.value })}><option value="">Sin roster</option>{state.R.map((roster) => <option key={roster.id} value={roster.id}>{roster.n}</option>)}</select>
                <button className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50" disabled={saving}>Agregar jugador</button>
            </form>}
            <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full min-w-[1080px] text-left text-sm">
                <thead className="bg-muted"><tr>{['Nombre real', 'Nick del juego', 'UID', 'WhatsApp', 'Roster', 'Estado', ...(canEdit ? [''] : [])].map((heading, index) => <th key={`${heading}-${index}`} className="p-3">{heading}</th>)}</tr></thead>
                <tbody>{players.map((player) => <tr key={player.id} className="border-t">
                    <td className="p-2">{canEdit ? <input className={`${inputClass} min-w-40 font-medium`} aria-label={`Nombre real de ${player.n}`} defaultValue={player.n} onBlur={(event) => { if (event.currentTarget.value !== player.n) void renamePlayer(player, event.currentTarget.value); }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /> : <span className="font-medium">{player.n}</span>}</td>
                    <td className="p-2">{canEdit ? <input className={`${inputClass} min-w-48`} aria-label={`Nick del juego de ${player.n}`} defaultValue={player.g} placeholder="Nick o alias separados por coma" onBlur={(event) => { if (event.currentTarget.value !== player.g) updatePlayer(player.id, { g: event.currentTarget.value, game_name: event.currentTarget.value.split(',')[0].trim() }); }} /> : player.game_name || '—'}</td>
                    <td className="p-2">{canEdit ? <input className={`${inputClass} w-48`} aria-label={`UID de ${player.n}`} defaultValue={player.uid ?? ''} onBlur={(event) => { const value = event.currentTarget.value.trim(); if (value !== (player.uid ?? '')) updatePlayer(player.id, { uid: value || null }); }} /> : player.uid || '—'}</td>
                    <td className="p-2"><div className="flex min-w-48 items-center gap-2">{canEdit ? <input className={`${inputClass} min-w-0 flex-1`} aria-label={`WhatsApp de ${player.n}`} defaultValue={player.whatsapp_number ?? ''} onBlur={(event) => { const value = event.currentTarget.value.trim(); if (value !== (player.whatsapp_number ?? '')) updatePlayer(player.id, { whatsapp_number: value || null }); }} /> : <span className="min-w-0 flex-1">{player.whatsapp_number || '—'}</span>}{whatsappUrl(player.whatsapp_number) ? <a href={whatsappUrl(player.whatsapp_number)!} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center rounded-md bg-[#25D366] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1ebe5d]" aria-label={`Abrir chat de WhatsApp con ${player.n}`}>Chat</a> : <button type="button" disabled className="inline-flex shrink-0 items-center rounded-md border px-2.5 py-1.5 text-xs opacity-50" title="Guarda un número internacional válido para abrir el chat">Chat</button>}</div></td>
                    <td className="p-2">{canEdit ? <select className={inputClass} value={player.r} onChange={(event) => updatePlayer(player.id, { r: event.target.value })}><option value="">Sin roster</option>{state.R.map((roster) => <option key={roster.id} value={roster.id}>{roster.n}</option>)}</select> : state.R.find((roster) => roster.id === player.r)?.n ?? '—'}</td>
                    <td className="p-2">{canEdit ? <select className={inputClass} value={player.e ? '1' : '0'} onChange={(event) => updatePlayer(player.id, { e: event.target.value === '1' })}><option value="1">Activo</option><option value="0">Inactivo</option></select> : player.e ? 'Activo' : 'Inactivo'}</td>
                    {canEdit && <td className="p-2"><button className="rounded border border-destructive px-2 py-1 text-destructive" onClick={() => remove(player)}>Eliminar</button></td>}
                </tr>)}</tbody>
            </table>{players.length === 0 && <p className="p-6 text-sm text-muted-foreground">No hay resultados para este filtro.</p>}</div>
        </main>
    );
}
