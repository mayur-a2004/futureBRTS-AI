import mongoose from 'mongoose';
import SystemSettings from '../../modules/admin/settings.model';
import { logger } from './logger';
import { AI_PROVIDERS, AiProviderId, isSealedAiKey, openAiKey, keyHint, sealAiKey, canSealAiKeys } from './aiKeys';

/**
 * DYNAMIC CONFIGURATION
 * A setting saved in the admin panel (SystemSettings) wins; the .env is used only when the admin
 * never saved that setting. A sealed value (a key) is opened here, on the server only.
 */
const readSetting = async (key: string): Promise<{ found: boolean; value: any }> => {
    if (mongoose.connection.readyState !== 1) return { found: false, value: undefined };
    try {
        const setting = await SystemSettings.findOne({ key }).maxTimeMS(1000).lean().exec();
        if (!setting) return { found: false, value: undefined };
        return { found: true, value: (setting as any).value };
    } catch (error: any) {
        logger.error(`[ConfigUtil] Error fetching key "${key}":`, error.message);
        return { found: false, value: undefined };
    }
};

export const getDynamicConfig = async (key: string, defaultValue: any = null) => {
    const { found, value } = await readSetting(key);
    if (found && value !== undefined && value !== null) {
        if (isSealedAiKey(value)) {
            const plain = openAiKey(value);
            if (plain) return plain;
        } else if (typeof value === 'string') {
            const trimmed = value.trim();
            if (trimmed !== '') return trimmed;
        } else {
            return value;
        }
    }
    const envVal = process.env[key];
    return (envVal !== undefined && envVal !== null && envVal.trim() !== '') ? envVal.trim() : defaultValue;
};

/**
 * SET DYNAMIC CONFIG - Write to SystemSettings (with optional TTL via description)
 */
export const setDynamicConfig = async (key: string, value: any, ttlMs?: number): Promise<void> => {
    try {
        const description = ttlMs ? `TTL: ${ttlMs}ms` : 'Dynamic config';
        await SystemSettings.findOneAndUpdate(
            { key },
            { value, description, updatedAt: new Date() },
            { upsert: true }
        );
    } catch (error: any) {
        logger.error(`[ConfigUtil] Error setting key "${key}":`, error.message);
        throw error;
    }
};

// ─────────────────────────────────────────────────────
// AI PROVIDER KEYS
// ─────────────────────────────────────────────────────
export type AiKeySource = 'admin' | 'env' | 'none' | 'unreadable';

export interface AiKeyState {
    provider: AiProviderId;
    key: string;            // the plain key: stays on the server
    source: AiKeySource;    // admin panel, .env, nothing, or a saved key that cannot be opened
    active: boolean;        // the ON/OFF switch of the admin panel (ON when never set)
}

const isOff = (v: any) => v === false || v === 'false' || v === 0 || v === '0';

/**
 * Where the key of a provider comes from, and whether the provider is switched on.
 *  1. a key saved in the admin panel (AI_<P>_KEY, sealed) → that key, always
 *  2. no key saved in the admin panel → the .env (AI_<P>_KEY or <P>_API_KEY)
 *  3. the admin switched the provider OFF → it is not used, whatever the key
 */
export const getAiKeyState = async (provider: AiProviderId): Promise<AiKeyState> => {
    const P = provider.toUpperCase() as AiProviderId;
    const saved = await readSetting(`AI_${P}_KEY`);
    const activeSetting = await readSetting(`AI_${P}_ACTIVE`);
    const active = !(activeSetting.found && isOff(activeSetting.value));

    if (saved.found && typeof saved.value === 'string' && saved.value.trim() !== '') {
        if (isSealedAiKey(saved.value)) {
            const plain = openAiKey(saved.value);
            return { provider: P, key: plain, source: plain ? 'admin' : 'unreadable', active };
        }
        // a key saved before sealing existed: still the admin's key (it is sealed at the next start)
        return { provider: P, key: String(saved.value).trim(), source: 'admin', active };
    }
    const envKey = (process.env[`AI_${P}_KEY`] || process.env[`${P}_API_KEY`] || '').trim();
    return { provider: P, key: envKey, source: envKey ? 'env' : 'none', active };
};

/** The key the AI calls use: '' when the provider has no key or the admin switched it OFF. */
export const getAiKey = async (provider: AiProviderId | 'GOOGLE') => {
    const P = (provider === 'GOOGLE' ? 'GEMINI' : provider) as AiProviderId;
    const state = await getAiKeyState(P);
    return state.active ? state.key : '';
};

/** What the admin screen may see about each provider (never the key itself). */
export const getAiProvidersStatus = async () => {
    const live = String(await getActiveAiProvider() || '').toUpperCase();
    const rows = [];
    for (const p of AI_PROVIDERS) {
        const s = await getAiKeyState(p);
        rows.push({
            provider: p,
            source: s.source,
            hasKey: Boolean(s.key),
            last4: keyHint(s.key),
            active: s.active,
            live: live === p,
            usable: Boolean(s.key) && s.active,
        });
    }
    return rows;
};

/**
 * DYNAMIC PROVISIONING: the provider the admin set as "live" is tried first; the others follow
 * when it fails. The .env SYSTEM_AI_PROVIDER is used only when the admin never chose.
 */
export const getActiveAiProvider = async () => {
    return await getDynamicConfig('AI_LIVE_PROVIDER', process.env.SYSTEM_AI_PROVIDER || 'groq');
};

/** The master switch of the admin panel: OFF stops every AI call (default ON). */
export const isAiSwitchedOn = async (): Promise<boolean> => {
    const s = await readSetting('AI_MODE');
    return !(s.found && isOff(s.value));
};

/** The longest wait for one provider call, from the admin panel (5 s … 300 s, default 60 s). */
export const getAiTimeoutMs = async (): Promise<number> => {
    const v = Number(await getDynamicConfig('AI_TIMEOUT_MS', 60000));
    if (!Number.isFinite(v)) return 60000;
    return Math.min(300000, Math.max(5000, Math.round(v)));
};

/**
 * At start: no AI key stays in the database as plain text.
 *  - a plain key equal to the .env key was only a copy made by the old seeding → removed
 *    (the .env is still used, and the admin panel shows it as "from .env")
 *  - any other plain key was typed by the admin → sealed in place
 *  - an empty key row says nothing → removed
 *  - an old <P>_API_KEY row → moved to AI_<P>_KEY
 */
export const migrateAiKeysAtStart = async (): Promise<void> => {
    if (mongoose.connection.readyState !== 1) return;
    for (const P of AI_PROVIDERS) {
        try {
            const envKey = (process.env[`AI_${P}_KEY`] || process.env[`${P}_API_KEY`] || '').trim();
            const legacy: any = await SystemSettings.findOne({ key: `${P}_API_KEY` }).lean();
            const current: any = await SystemSettings.findOne({ key: `AI_${P}_KEY` }).lean();
            if (legacy && !current && typeof legacy.value === 'string' && legacy.value.trim()) {
                await SystemSettings.updateOne({ key: `${P}_API_KEY` }, { $set: { key: `AI_${P}_KEY` } });
            } else if (legacy) {
                await SystemSettings.deleteOne({ key: `${P}_API_KEY` });
            }
            const row: any = await SystemSettings.findOne({ key: `AI_${P}_KEY` }).lean();
            if (!row) continue;
            const value = typeof row.value === 'string' ? row.value.trim() : '';
            if (!value || (!isSealedAiKey(value) && value === envKey)) {
                await SystemSettings.deleteOne({ key: `AI_${P}_KEY` });
                continue;
            }
            if (!isSealedAiKey(value)) {
                if (!canSealAiKeys()) {
                    logger.warn(`[AI keys] AI_${P}_KEY is saved as plain text and TOKEN_ENC_KEY is not set: it cannot be sealed.`);
                    continue;
                }
                await SystemSettings.updateOne({ key: `AI_${P}_KEY` }, { $set: { value: sealAiKey(value), updatedAt: new Date() } });
                logger.info(`[AI keys] AI_${P}_KEY sealed.`);
            }
        } catch (e: any) {
            logger.error(`[AI keys] migration of ${P} failed: ${e?.message}`);
        }
    }
    // every other secret saved in the settings (…_KEY, …_SECRET, …_TOKEN, …_PASSWORD) is sealed too
    if (!canSealAiKeys()) return;
    try {
        const rows: any[] = await SystemSettings.find({ key: /(_KEY|_SECRET|_TOKEN|_PASSWORD)$/ }).lean();
        for (const r of rows) {
            if (typeof r.value !== 'string' || !r.value.trim() || isSealedAiKey(r.value)) continue;
            await SystemSettings.updateOne({ _id: r._id }, { $set: { value: sealAiKey(r.value.trim()), updatedAt: new Date() } });
            logger.info(`[settings] ${r.key} sealed.`);
        }
    } catch (e: any) {
        logger.error(`[settings] sealing of secrets failed: ${e?.message}`);
    }
};

// ─────────────────────────────────────────────────────
// GROQ: Dynamic Model Pools with Admin Overrides
// ─────────────────────────────────────────────────────
export const GROQ_MODEL_POOLS = [
    'openai/gpt-oss-120b',
    'openai/gpt-oss-20b',
    'allam-2-7b',
    'qwen/qwen3.8-27b'
];

export const getGroqModels = async (): Promise<string[]> => {
    try {
        const primaryOverride = await getDynamicConfig('GROQ_MODEL_PRIMARY');
        const secondaryOverride = await getDynamicConfig('GROQ_MODEL_SECONDARY');
        const basePool = [...GROQ_MODEL_POOLS];
        if (primaryOverride) basePool[0] = primaryOverride;
        if (secondaryOverride) basePool[1] = secondaryOverride;
        return basePool;
    } catch {
        return GROQ_MODEL_POOLS;
    }
};

// ─────────────────────────────────────────────────────
// NVIDIA NIM: Model Pool per Task Type
// Updated active NVIDIA model pools
// ─────────────────────────────────────────────────────
export const NVIDIA_MODEL_POOLS: Record<string, string[]> = {
    code: [
        'meta/llama-3.2-11b-vision-instruct',
        'meta/llama-3.2-90b-vision-instruct',
        'meta/codellama-70b',
    ],
    chat: [
        'meta/llama-3.2-11b-vision-instruct',
        'meta/llama-3.2-90b-vision-instruct',
        'google/gemma-3-12b-it',
    ],
    vision: [
        'meta/llama-3.2-11b-vision-instruct',
        'meta/llama-3.2-90b-vision-instruct',
    ],
    logic: [
        'meta/llama-3.2-11b-vision-instruct',
        'meta/llama-3.2-90b-vision-instruct',
    ],
};

/**
 * 🎯 Get the NVIDIA model pool for a task, with admin DB override support
 */
export const getNvidiaModels = async (taskType: keyof typeof NVIDIA_MODEL_POOLS = 'chat'): Promise<string[]> => {
    try {
        const primaryOverride = await getDynamicConfig(`NVIDIA_MODEL_${taskType.toUpperCase()}_PRIMARY`);
        const secondaryOverride = await getDynamicConfig(`NVIDIA_MODEL_${taskType.toUpperCase()}_SECONDARY`);
        
        const basePool = [...(NVIDIA_MODEL_POOLS[taskType] || NVIDIA_MODEL_POOLS.chat)];
        
        if (primaryOverride) basePool[0] = primaryOverride;
        if (secondaryOverride) basePool[1] = secondaryOverride;
        
        return basePool;
    } catch {
        return NVIDIA_MODEL_POOLS[taskType] || NVIDIA_MODEL_POOLS.chat;
    }
};

