import crypto from 'crypto';

// ── The keys of the AI providers (Groq, NVIDIA, …) ──────────────────────────────
// The admin types a key in the admin panel. It is sealed here (AES-256-GCM) before it is saved,
// so the database never holds it as plain text, and the browser never gets it back: the admin
// screen shows only where the key comes from and its last four characters.
//
// The sealing key comes from the .env: AI_KEYS_ENC_KEY, or TOKEN_ENC_KEY (already needed for the
// ERP sign-in). If that .env key changes, the saved keys can no longer be opened: the admin panel
// then shows "saved key unreadable" and the admin types the key again.

export const AI_PROVIDERS = ['NVIDIA', 'GROQ', 'GEMINI', 'OPENROUTER', 'OPENAI', 'ANTHROPIC', 'BLUESMINDS'] as const;
export type AiProviderId = typeof AI_PROVIDERS[number];

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
    NVIDIA: 'NVIDIA NIM',
    GROQ: 'Groq',
    GEMINI: 'Google Gemini',
    OPENROUTER: 'OpenRouter',
    OPENAI: 'OpenAI',
    ANTHROPIC: 'Anthropic',
    BLUESMINDS: 'BluesMinds',
};

export const isAiProvider = (p: unknown): p is AiProviderId =>
    typeof p === 'string' && (AI_PROVIDERS as readonly string[]).includes(p.toUpperCase());

const PREFIX = 'a1:';

const sealingKey = (): Buffer | null => {
    const k = process.env.AI_KEYS_ENC_KEY || process.env.TOKEN_ENC_KEY || '';
    if (!k) return null;
    // a key of its own for this purpose, even when TOKEN_ENC_KEY is shared with the ERP tokens
    return crypto.createHash('sha256').update(`ai-provider-keys:${k}`).digest();
};

/** True when the server can seal keys (the .env has AI_KEYS_ENC_KEY or TOKEN_ENC_KEY). */
export const canSealAiKeys = (): boolean => sealingKey() !== null;

export const isSealedAiKey = (v: unknown): v is string => typeof v === 'string' && v.startsWith(PREFIX);

export class SealingNotConfiguredError extends Error {
    status = 501;
    code = 'NOT_CONFIGURED';
    constructor() {
        super('Keys cannot be saved yet: set TOKEN_ENC_KEY (or AI_KEYS_ENC_KEY) in the .env of the server.');
    }
}

export const sealAiKey = (plain: string): string => {
    const key = sealingKey();
    if (!key) throw new SealingNotConfiguredError();
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `${PREFIX}${iv.toString('base64url')}:${c.getAuthTag().toString('base64url')}:${body.toString('base64url')}`;
};

/** The plain key, or '' when it cannot be opened (no .env key, changed .env key, damaged value). */
export const openAiKey = (sealed: unknown): string => {
    if (!isSealedAiKey(sealed)) return '';
    const key = sealingKey();
    if (!key) return '';
    const [iv, tag, body] = sealed.slice(PREFIX.length).split(':');
    if (!iv || !tag || !body) return '';
    try {
        const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
        d.setAuthTag(Buffer.from(tag, 'base64url'));
        return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
    } catch {
        return '';
    }
};

/** Last four characters, the only part of a key the admin screen may show. */
export const keyHint = (plain: string): string => (plain && plain.length > 8 ? plain.slice(-4) : '');

/** A setting name that holds a secret: shown masked and saved sealed. */
export const isSecretSettingName = (name: string): boolean =>
    /(_KEY|_SECRET|_TOKEN|_PASSWORD)$/.test(name) || /^AI_[A-Z]+_KEY$/.test(name);

/**
 * The order in which the AI tries the providers (the "live" one first). The AI calls and the admin
 * panel both read this, so the failover chain shown is the one used.
 */
export const aiProviderOrder = (live: string, hasImage = false): AiProviderId[] => {
    const l = String(live || '').toLowerCase();
    if (hasImage) return ['GEMINI', 'OPENAI', 'NVIDIA', 'OPENROUTER', 'BLUESMINDS', 'GROQ', 'ANTHROPIC'];
    switch (l) {
        case 'nvidia': return ['NVIDIA', 'BLUESMINDS', 'GROQ', 'OPENAI', 'ANTHROPIC', 'GEMINI', 'OPENROUTER'];
        case 'gemini': return ['GEMINI', 'BLUESMINDS', 'GROQ', 'OPENAI', 'ANTHROPIC', 'NVIDIA', 'OPENROUTER'];
        case 'openrouter': return ['OPENROUTER', 'BLUESMINDS', 'GROQ', 'OPENAI', 'ANTHROPIC', 'GEMINI', 'NVIDIA'];
        case 'openai': return ['OPENAI', 'BLUESMINDS', 'ANTHROPIC', 'GROQ', 'GEMINI', 'NVIDIA', 'OPENROUTER'];
        case 'anthropic': return ['ANTHROPIC', 'BLUESMINDS', 'OPENAI', 'GROQ', 'GEMINI', 'NVIDIA', 'OPENROUTER'];
        case 'bluesminds': return ['BLUESMINDS', 'GROQ', 'OPENAI', 'ANTHROPIC', 'GEMINI', 'NVIDIA', 'OPENROUTER'];
        default: return ['GROQ', 'BLUESMINDS', 'OPENAI', 'ANTHROPIC', 'NVIDIA', 'GEMINI', 'OPENROUTER'];
    }
};
