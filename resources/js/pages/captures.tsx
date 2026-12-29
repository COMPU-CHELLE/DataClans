import { Head, router } from '@inertiajs/react';
import { useMemo, useState } from 'react';

type Capture = {
    id: number;
    user_id: number;
    username: string;
    mime_type: string;
    size_bytes: number;
    captured_at: string;
    day: string;
    image_url: string;
    download_url: string;
};

type UserOption = { id: number; username: string };

type Props = {
    captures: Capture[];
    users: UserOption[];
    filters: { date: string | null; user_id: number | null };
};

const box = 'rounded-md border border-input bg-background px-3 py-2 text-sm';

function dateLabel(value: string) {
    return new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
}

function timeLabel(value: string) {
    return new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(value));
}

function sizeLabel(value: number) {
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function zipUrl(day: string | null, userId: number | null) {
    const params = new URLSearchParams();
    if (day) params.set('date', day);
    if (userId) params.set('user_id', String(userId));
    const query = params.toString();
    return `/capturas/descargar.zip${query ? `?${query}` : ''}`;
}

export default function Captures({ captures, users, filters }: Props) {
    const [date, setDate] = useState(filters.date ?? '');
    const [userId, setUserId] = useState(filters.user_id ? String(filters.user_id) : '');
    const [busy, setBusy] = useState(false);
    const groups = useMemo(() => {
        const result = new Map<string, Capture[]>();
        captures.forEach((capture) => result.set(capture.day, [...(result.get(capture.day) ?? []), capture]));
        return [...result.entries()];
    }, [captures]);

    const filter = (event: React.FormEvent) => {
        event.preventDefault();
        router.get('/capturas', { date: date || undefined, user_id: userId || undefined }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const remove = (id: number) => {
        if (!window.confirm('¿Eliminar esta captura? El archivo no podrá recuperarse.')) return;
        setBusy(true);
        router.delete(`/capturas/${id}`, { preserveScroll: true, onFinish: () => setBusy(false) });
    };

    const removeDay = (day: string) => {
        if (!window.confirm(`¿Eliminar todas las capturas del ${dateLabel(day)}? Esta acción no se puede deshacer.`)) return;
        setBusy(true);
        const query = userId ? `?user_id=${encodeURIComponent(userId)}` : '';
        router.delete(`/capturas/dia/${day}${query}`, { preserveScroll: true, onFinish: () => setBusy(false) });
    };

    return (
        <>
            <Head title="Capturas" />
            <main className="w-full max-w-none space-y-5 p-4">
                <header className="flex flex-wrap items-end justify-between gap-3">
                    <div><h1 className="text-xl font-bold">Capturas de pantalla</h1><p className="text-sm text-muted-foreground">Imágenes privadas agrupadas por día.</p></div>
                    <a className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" href={zipUrl(date || null, userId ? Number(userId) : null)}>Descargar ZIP{date ? ` · ${date}` : ''}</a>
                </header>

                <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4" onSubmit={filter}>
                    <label className="grid gap-1 text-sm">Día<input className={box} type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
                    <label className="grid gap-1 text-sm">Usuario<select className={box} value={userId} onChange={(event) => setUserId(event.target.value)}><option value="">Todos los usuarios</option>{users.map((user) => <option key={user.id} value={user.id}>{user.username}</option>)}</select></label>
                    <button className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground" type="submit">Filtrar</button>
                    {(date || userId) && <button className="rounded-md border px-4 py-2 text-sm" type="button" onClick={() => { setDate(''); setUserId(''); router.get('/capturas', {}, { preserveState: true, preserveScroll: true, replace: true }); }}>Limpiar</button>}
                    <span className="text-sm text-muted-foreground">{captures.length} imagen{captures.length === 1 ? '' : 'es'}</span>
                </form>

                {groups.length === 0 ? <section className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">No hay capturas para los filtros seleccionados.</section> : groups.map(([day, items]) => (
                    <section key={day} className="space-y-3 rounded-xl border bg-card p-4">
                        <header className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                            <div><h2 className="font-semibold capitalize">{dateLabel(day)}</h2><p className="text-xs text-muted-foreground">{items.length} imagen{items.length === 1 ? '' : 'es'}</p></div>
                            <div className="flex flex-wrap gap-2"><a className="rounded-md border px-3 py-1.5 text-sm" href={zipUrl(day, userId ? Number(userId) : null)}>ZIP del día</a><button className="rounded-md border border-destructive px-3 py-1.5 text-sm text-destructive disabled:opacity-50" disabled={busy} type="button" onClick={() => removeDay(day)}>Eliminar día</button></div>
                        </header>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
                            {items.map((capture) => <article key={capture.id} className="overflow-hidden rounded-lg border bg-background">
                                <a href={capture.image_url} target="_blank" rel="noreferrer"><img className="aspect-[9/16] w-full object-cover" src={capture.image_url} alt={`Captura de ${capture.username} · ${timeLabel(capture.captured_at)}`} loading="lazy" /></a>
                                <div className="space-y-1 p-2 text-xs"><p className="font-medium">{capture.username}</p><p className="text-muted-foreground">{timeLabel(capture.captured_at)} · {sizeLabel(capture.size_bytes)}</p><div className="flex items-center justify-between gap-2 pt-1"><a className="text-primary underline" href={capture.download_url}>Descargar</a><button className="text-destructive underline disabled:opacity-50" disabled={busy} type="button" onClick={() => remove(capture.id)}>Eliminar</button></div></div>
                            </article>)}
                        </div>
                    </section>
                ))}
            </main>
        </>
    );
}
