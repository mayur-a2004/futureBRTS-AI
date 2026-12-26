// Shared in-memory store for one-time SSO login codes (ERP callback -> /api/auth/sso-exchange)
export interface SsoCodeEntry {
    userId: string;
    expiresAt: number;
    used: boolean;
}

export const ssoCodes: Map<string, SsoCodeEntry> = new Map();
export const SSO_CODE_TTL_MS = 5 * 60 * 1000;

setInterval(() => {
    const now = Date.now();
    for (const [code, entry] of ssoCodes) {
        if (now > entry.expiresAt) ssoCodes.delete(code);
    }
}, 60 * 1000);
