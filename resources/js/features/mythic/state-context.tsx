import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import type { MonthClosure, MythicAccess, MythicBanners, MythicHistory, MythicPayload, MythicState } from './types';

type MythicStore = {
    access: MythicAccess | null;
    banners: MythicBanners;
    error: string | null;
    history: MythicHistory;
    monthClosures: MonthClosure[];
    loading: boolean;
    saveBanners: (next: MythicBanners) => Promise<void>;
    saveState: (next: MythicState, nextHistory?: MythicHistory, historyChanged?: boolean) => Promise<void>;
    setBanners: (next: MythicBanners) => void;
    setHistory: (next: MythicHistory) => void;
    setState: (next: MythicState | null) => void;
    state: MythicState | null;
};

const MythicContext = createContext<MythicStore | null>(null);
let initialPayloadRequest: Promise<MythicPayload> | null = null;

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(method !== 'GET' ? { 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json() as T & { message?: string };
    if (!response.ok) throw new Error(result.message || `Error ${response.status}`);
    return result;
}

export function MythicStateProvider({ children }: PropsWithChildren) {
    const [payload, setPayload] = useState<MythicPayload | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const saveQueue = useRef<Promise<unknown>>(Promise.resolve());

    useEffect(() => {
        let active = true;
        initialPayloadRequest ??= (async () => {
            let data = await request<MythicPayload>('/api/state');
            if (data.access.role === 'admin' && !data.legacyImported) {
                const legacyState = localStorage.getItem('ms_s');
                const legacyHistory = localStorage.getItem('ms_h');
                if (legacyState || legacyHistory) {
                    const state = legacyState ? JSON.parse(legacyState) as MythicState : null;
                    const history = legacyHistory ? JSON.parse(legacyHistory) as MythicHistory : { P: [], R: [] };
                    if (!state) throw new Error('Hay un histórico local sin los datos de juego. Conserva esos datos y contacta al administrador antes de migrarlos.');
                    state.imp = true;
                    const imported = await request<{ imported: boolean }>('/api/state/import-legacy', 'POST', { state, history });
                    if (imported.imported) {
                        const banners: MythicBanners = {
                            rank: localStorage.getItem('ms_banner_rank') || localStorage.getItem('ms_banner'),
                            killers: localStorage.getItem('ms_banner_killers'),
                        };
                        if (banners.rank || banners.killers) await request('/api/banners', 'PUT', { banners });
                    }
                    data = await request<MythicPayload>('/api/state');
                    if (data.legacyImported || data.state) {
                        ['ms_s', 'ms_h', 'ms_banner', 'ms_banner_rank', 'ms_banner_killers'].forEach((key) => localStorage.removeItem(key));
                    }
                    return data;
                }
            }
            if (data.state || data.access.role !== 'admin') return data;
            try {
                await request('/api/state/initialize', 'POST', {});
                data = await request<MythicPayload>('/api/state');
            } catch (cause) {
                const latest = await request<MythicPayload>('/api/state');
                if (!latest.state) throw cause;
                data = latest;
            }
            return data;
        })();
        initialPayloadRequest
            .then((data) => { if (active) setPayload(data); })
            .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los datos.'); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const saveState = useCallback(async (next: MythicState, nextHistory?: MythicHistory, historyChanged = false) => {
        if (!payload) throw new Error('Los datos aún no terminan de cargar.');
        const body = {
            state: { cfg: next.cfg, R: next.R, J: next.J, C: next.C, ro: next.ro, imp: next.imp },
            history: nextHistory ?? payload.history,
            historyChanged,
        };
        saveQueue.current = saveQueue.current.catch(() => undefined).then(() => request('/api/state', 'PUT', body));
        await saveQueue.current;
        setPayload((current) => current ? { ...current, state: next, history: nextHistory ?? current.history } : current);
    }, [payload]);

    const saveBanners = useCallback(async (next: MythicBanners) => {
        saveQueue.current = saveQueue.current.catch(() => undefined).then(() => request('/api/banners', 'PUT', { banners: next }));
        await saveQueue.current;
        setPayload((current) => current ? { ...current, banners: next } : current);
    }, []);

    const store = useMemo<MythicStore>(() => ({
        access: payload?.access ?? null,
        banners: payload?.banners ?? { rank: null, killers: null },
        error,
        history: payload?.history ?? { P: [], R: [] },
        monthClosures: payload?.monthClosures ?? [],
        loading,
        saveBanners,
        saveState,
        setBanners: (next) => setPayload((current) => current ? { ...current, banners: next } : current),
        setHistory: (next) => setPayload((current) => current ? { ...current, history: next } : current),
        setState: (next) => setPayload((current) => current ? { ...current, state: next } : current),
        state: payload?.state ?? null,
    }), [error, loading, payload, saveBanners, saveState]);

    return <MythicContext.Provider value={store}>{children}</MythicContext.Provider>;
}

export function useMythicState(): MythicStore {
    const store = useContext(MythicContext);
    if (!store) throw new Error('useMythicState debe usarse dentro de MythicStateProvider.');
    return store;
}

export async function mythicRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    return request<T>(path, method, body);
}
