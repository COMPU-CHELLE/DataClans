export type Roster = {
    id: string;
    n: string;
    color?: string;
};

export type GamePlayer = {
    id: string;
    uid: string | null;
    name?: string;
    n: string;
    game_name: string;
    g: string;
    r: string;
    e: boolean;
    socials?: Record<string, string | null>;
    whatsapp_number?: string | null;
};

export type MythicState = {
    cfg: Record<string, unknown>;
    R: Roster[];
    J: GamePlayer[];
    C: Record<string, Record<string, { a: string[]; s: Record<string, unknown> }>>;
    ro: string;
    imp: boolean;
    [key: string]: unknown;
};

export type MythicHistory = {
    P: Record<string, unknown>[];
    R: Record<string, unknown>[];
};

export type MythicBanners = { rank: string | null; killers: string | null };
export type MonthClosure = { year: number; month: number; roster_id: string | null; roster_name: string; is_open: boolean };

export type MythicAccess = {
    role: 'admin' | 'manager' | 'player';
    playerId: string | null;
    name: string;
    username: string | null;
    permissions: Record<string, boolean>;
};

export type MythicPayload = {
    state: MythicState | null;
    history: MythicHistory;
    monthClosures: MonthClosure[];
    banners: MythicBanners;
    access: MythicAccess;
    csrf: string;
    legacyImported: boolean;
};
