export type User = {
    id: number;
    username: string;
    email: string;
    avatar?: string;
    email_verified_at: string | null;
    role?: 'admin' | 'manager' | 'player' | null;
    player_id?: string | null;
    can_view_captures?: boolean;
    two_factor_enabled?: boolean;
    created_at: string;
    updated_at: string;
    [key: string]: unknown;
};

export type Auth = {
    user: User;
    permissions?: Record<string, boolean>;
    playerLinked?: boolean;
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};
