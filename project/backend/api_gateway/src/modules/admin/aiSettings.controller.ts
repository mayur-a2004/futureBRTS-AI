import { Request, Response } from 'express';
import axios from 'axios';
import SystemSettings from './settings.model';
import {
    AI_PROVIDERS, AI_PROVIDER_LABELS, AiProviderId, isAiProvider, sealAiKey, canSealAiKeys,
    isSecretSettingName, isSealedAiKey, openAiKey, keyHint, SealingNotConfiguredError, aiProviderOrder,
} from '../../shared/utils/aiKeys';
import {
    getAiKeyState, getAiProvidersStatus, getActiveAiProvider, isAiSwitchedOn, getAiTimeoutMs,
    getNvidiaModels, getGroqModels, NVIDIA_MODEL_POOLS,
} from '../../shared/utils/dynamicConfig';
import { checkNvidiaKey, nvidiaState, nvidiaChatCatalogue } from '../../shared/services/chat/llm';
import { LIVE_SOURCE_SETTINGS, LiveSourceSetting, testLiveSource } from '../../shared/services/chat/tools';

// ── The AI settings of the admin panel ───────────────────────────────────────────
// One place decides which key every AI call uses: getAiKeyState(). These routes only write what
// it reads, so what the admin panel shows is what the AI really uses.
//  - a key typed here is sealed before it is saved, and is never sent back (only "…1234")
//  - a key saved here wins over the .env; "Remove" goes back to the .env key (if there is one)
//  - a provider switched OFF is never called; "Live" is the provider tried first

const fail = (res: Response, err: any, what: string) => {
    if (err instanceof SealingNotConfiguredError) {
        return res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: err.message }); // safe-error: typed user-facing error
    }
    const ref = Math.random().toString(36).slice(2, 10);
    console.error(`[AI settings] ${what} failed (ref ${ref}):`, err?.message || err);
    return res.status(500).json({ success: false, error: 'SERVER_ERROR', message: `Something went wrong (ref ${ref})` });
};

const bad = (res: Response, message: string, field?: string) =>
    res.status(400).json({ success: false, error: 'VALIDATION_FAILED', message, ...(field ? { fields: [field] } : {}) });

const providerRow = async (p: AiProviderId) => {
    const all = await getAiProvidersStatus();
    const row = all.find((r) => r.provider === p)!;
    return { ...row, label: AI_PROVIDER_LABELS[p] };
};

const TASKS = Object.keys(NVIDIA_MODEL_POOLS) as (keyof typeof NVIDIA_MODEL_POOLS)[];

const aiOverview = async () => {
    const providers = (await getAiProvidersStatus()).map((r) => ({ ...r, label: AI_PROVIDER_LABELS[r.provider] }));
    const nvidiaModels: Record<string, { primary: string; secondary: string; pool: string[] }> = {};
    for (const t of TASKS) {
        const pool = await getNvidiaModels(t);
        nvidiaModels[t] = { primary: pool[0] || '', secondary: pool[1] || '', pool };
    }
    const liveProvider = String(await getActiveAiProvider() || '').toUpperCase();
    return {
        providers,
        // the order the AI tries them; a provider that is OFF or has no key is skipped
        failoverOrder: aiProviderOrder(liveProvider),
        aiMode: await isAiSwitchedOn(),
        timeoutMs: await getAiTimeoutMs(),
        liveProvider,
        canSaveKeys: canSealAiKeys(),
        nvidiaModels,
        // the NVIDIA model that really answered last, and the chosen ones NVIDIA no longer serves
        nvidiaInUse: nvidiaState(),
        // the chat models NVIDIA serves to this key today (empty without a key)
        nvidiaCatalogue: await (async () => { const s = await getAiKeyState('NVIDIA'); return s.key ? nvidiaChatCatalogue(s.key) : []; })(),
        groqModels: await getGroqModels(),
    };
};

// ── values a setting may take ─────────────────────────────────────────────────────
const MODEL_NAME = /^[\w.\-/:]{2,120}$/;
const SETTING_NAME = /^[A-Z][A-Z0-9_]{1,63}$/;

/** Checks and normalises one setting; returns [value] or an error message. */
const checkSetting = (key: string, value: any): { ok: true; value: any } | { ok: false; message: string } => {
    if (key === 'AI_MODE' || /^AI_[A-Z]+_ACTIVE$/.test(key)) {
        if (value === true || value === 'true') return { ok: true, value: true };
        if (value === false || value === 'false') return { ok: true, value: false };
        return { ok: false, message: `${key} must be true or false.` };
    }
    if (key === 'AI_TIMEOUT_MS') {
        const n = Number(value);
        if (!Number.isInteger(n) || n < 5000 || n > 300000) return { ok: false, message: 'AI_TIMEOUT_MS must be a whole number from 5000 to 300000.' };
        return { ok: true, value: n };
    }
    if (key === 'AI_LIVE_PROVIDER') {
        if (!isAiProvider(value)) return { ok: false, message: `AI_LIVE_PROVIDER must be one of ${AI_PROVIDERS.join(', ')}.` };
        return { ok: true, value: String(value).toLowerCase() };
    }
    if (/^(NVIDIA_MODEL_[A-Z]+_(PRIMARY|SECONDARY)|GROQ_MODEL(_PRIMARY|_SECONDARY)?|[A-Z]+_MODEL)$/.test(key)) {
        if (typeof value !== 'string' || !MODEL_NAME.test(value.trim())) return { ok: false, message: `${key}: a model name (letters, digits, . - / : _).` };
        return { ok: true, value: value.trim() };
    }
    if (/_URL$/.test(key)) {
        // an address the server will call: http(s) only, no user:password in it
        const v = typeof value === 'string' ? value.trim() : '';
        if (v === '') return { ok: true, value: '' };
        let u: URL | null = null;
        try { u = new URL(v); } catch { u = null; }
        if (!u || !/^https?:$/.test(u.protocol) || u.username || u.password || v.length > 300) return { ok: false, message: `${key}: an http(s) address such as https://search.example.org` };
        return { ok: true, value: v.replace(/\/+$/, '') };
    }
    if (typeof value === 'number' || typeof value === 'boolean') return { ok: true, value };
    if (typeof value !== 'string') return { ok: false, message: 'A setting is a text, a number or true/false.' };
    if (value.length > 100000) return { ok: false, message: 'The value is too long (100000 characters at most).' };
    return { ok: true, value: value.trim() };
};

export const aiSettingsController = {
    /** GET /admin/ai/settings — what the AI uses, without any key. */
    getAISettings: async (_req: Request, res: Response) => {
        try {
            res.json({ success: true, ...(await aiOverview()) });
        } catch (err) { fail(res, err, 'read'); }
    },

    /** GET /admin/ai/keys — the same status (kept for older screens). */
    getAIKeysStatus: async (_req: Request, res: Response) => {
        try {
            res.json({ success: true, keys: (await aiOverview()).providers });
        } catch (err) { fail(res, err, 'read keys'); }
    },

    /**
     * POST /admin/ai/settings  { provider, key?, removeKey?, isActive?, isLive? }
     * Answers with the provider as the AI now sees it.
     */
    updateAISettings: async (req: Request, res: Response) => {
        try {
            const body = req.body || {};
            const provider = String(body.provider || '').toUpperCase();
            if (!isAiProvider(provider)) return bad(res, `provider must be one of ${AI_PROVIDERS.join(', ')}.`, 'provider');
            const P = provider as AiProviderId;
            const hasKey = typeof body.key === 'string' && body.key.trim() !== '';
            if (body.key !== undefined && typeof body.key !== 'string') return bad(res, 'key must be text.', 'key');
            if (hasKey) {
                const key = body.key.trim();
                if (key.length < 8 || key.length > 500 || /\s/.test(key)) return bad(res, 'The key looks wrong: 8 to 500 characters, no spaces.', 'key');
            }
            if (body.isActive !== undefined && typeof body.isActive !== 'boolean') return bad(res, 'isActive must be true or false.', 'isActive');
            if (body.isLive !== undefined && body.isLive !== true) return bad(res, 'isLive can only be true (choose another provider to change it).', 'isLive');
            if (!hasKey && body.removeKey !== true && body.isActive === undefined && body.isLive === undefined) {
                return bad(res, 'Nothing to change: send key, removeKey, isActive or isLive.');
            }

            const now = new Date();
            if (hasKey) {
                const sealed = sealAiKey(body.key.trim()); // 501 when the .env has no sealing key
                await SystemSettings.findOneAndUpdate(
                    { key: `AI_${P}_KEY` },
                    { value: sealed, description: `${AI_PROVIDER_LABELS[P]} API key (sealed)`, updatedAt: now },
                    { upsert: true },
                );
            } else if (body.removeKey === true) {
                await SystemSettings.deleteOne({ key: `AI_${P}_KEY` });
            }
            if (typeof body.isActive === 'boolean') {
                await SystemSettings.findOneAndUpdate(
                    { key: `AI_${P}_ACTIVE` },
                    { value: body.isActive, description: `${AI_PROVIDER_LABELS[P]} switched ${body.isActive ? 'ON' : 'OFF'}`, updatedAt: now },
                    { upsert: true },
                );
            }
            if (body.isLive === true) {
                await SystemSettings.findOneAndUpdate(
                    { key: 'AI_LIVE_PROVIDER' },
                    { value: P.toLowerCase(), description: 'The provider tried first', updatedAt: now },
                    { upsert: true },
                );
            }
            res.json({ success: true, provider: await providerRow(P) });
        } catch (err) { fail(res, err, 'save'); }
    },

    /**
     * POST /admin/ai/settings/test  { provider }
     * Asks the provider itself whether it accepts the key the AI would use (even when switched OFF).
     */
    testAIProvider: async (req: Request, res: Response) => {
        try {
            const provider = String(req.body?.provider || '').toUpperCase();
            if (!isAiProvider(provider)) return bad(res, `provider must be one of ${AI_PROVIDERS.join(', ')}.`, 'provider');
            const P = provider as AiProviderId;
            const state = await getAiKeyState(P);
            if (!state.key) {
                const why = state.source === 'unreadable'
                    ? 'The saved key cannot be opened (TOKEN_ENC_KEY changed?). Type the key again.'
                    : 'There is no key for this provider (admin panel or .env).';
                return res.status(400).json({ success: false, error: 'NO_KEY', message: why });
            }
            const k = state.key;
            const t = 15000;
            let call: Promise<any>;
            switch (P) {
                case 'GROQ': call = axios.get('https://api.groq.com/openai/v1/models', { headers: { Authorization: `Bearer ${k}` }, timeout: t }); break;
                case 'OPENAI': call = axios.get('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${k}` }, timeout: t }); break;
                case 'OPENROUTER': call = axios.get('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${k}` }, timeout: t }); break;
                case 'ANTHROPIC': call = axios.get('https://api.anthropic.com/v1/models', { headers: { 'x-api-key': k, 'anthropic-version': '2023-06-01' }, timeout: t }); break;
                case 'GEMINI': call = axios.get('https://generativelanguage.googleapis.com/v1beta/models', { params: { key: k }, timeout: t }); break;
                case 'NVIDIA': {
                    // a tiny question on a model NVIDIA still serves (a retired model answers 410,
                    // which said nothing about the key)
                    const r = await checkNvidiaKey(k);
                    const ok = r.status === 200;
                    const why = ok ? `accepted the key; model in use: ${r.model}`
                        : r.status === 401 || r.status === 403 ? 'refused the key'
                        : r.status === 429 ? 'accepted the key but the limit is used up right now'
                        : r.status === 404 || r.status === 410 ? 'has none of the tried models for this key any more: choose another NVIDIA model'
                        : r.status ? `answered ${r.status}` : 'could not be reached';
                    return res.json({ success: true, ok: ok || r.status === 429, httpStatus: r.status, source: state.source, model: r.model, message: `${AI_PROVIDER_LABELS[P]} ${why}.` });
                }
                case 'BLUESMINDS':
                    call = axios.post('https://api.bluesminds.com/v1/chat/completions',
                        { model: 'meta-llama/Meta-Llama-3-8B-Instruct', messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 },
                        { headers: { Authorization: `Bearer ${k}` }, timeout: t });
                    break;
            }
            try {
                const r = await call!;
                return res.json({ success: true, ok: true, httpStatus: r.status, source: state.source, message: `${AI_PROVIDER_LABELS[P]} accepted the key (…${keyHint(k)}).` });
            } catch (e: any) {
                const st = e?.response?.status || 0;
                const why = st === 401 || st === 403 ? 'refused the key'
                    : st === 429 ? 'accepted the key but the limit is used up right now'
                    : st ? `answered ${st}` : 'could not be reached';
                return res.json({ success: true, ok: st === 429, httpStatus: st, source: state.source, message: `${AI_PROVIDER_LABELS[P]} ${why}.` });
            }
        } catch (err) { fail(res, err, 'test'); }
    },

    /** GET /admin/ai/sources — the live search sources the chat can use (never the key itself). */
    getLiveSources: async (_req: Request, res: Response) => {
        try {
            const docs: any[] = await SystemSettings.find({ key: { $in: [...LIVE_SOURCE_SETTINGS] } }).lean();
            const sources = LIVE_SOURCE_SETTINGS.map((name) => {
                const doc = docs.find((d) => d.key === name);
                const secret = isSecretSettingName(name);
                const saved = doc && doc.value !== '' && doc.value !== null && doc.value !== undefined;
                const plain = !saved ? '' : isSealedAiKey(doc.value) ? openAiKey(doc.value) : String(doc.value);
                const env = String(process.env[name] || '').trim();
                const value = saved ? plain : env;
                return {
                    name,
                    secret,
                    source: saved ? (plain ? 'admin' : 'unreadable') : env ? 'env' : 'none',
                    connected: Boolean(value),
                    // a key shows only its last four characters; an address is not a secret
                    shown: !value ? '' : secret ? `…${keyHint(value)}` : value,
                };
            });
            const mode = sources.find((s) => s.name === 'BRAVE_SEARCH_API_KEY' && s.connected) ? 'brave'
                : sources.find((s) => s.name === 'TAVILY_API_KEY' && s.connected) ? 'tavily'
                : sources.find((s) => s.name === 'SEARXNG_URL' && s.connected) ? 'searxng' : 'basic';
            res.json({ success: true, sources, webSearch: mode, canSaveKeys: canSealAiKeys() });
        } catch (err) { fail(res, err, 'read sources'); }
    },

    /** POST /admin/ai/sources/test  { name } — a real search through that source. */
    testLiveSource: async (req: Request, res: Response) => {
        try {
            const name = String(req.body?.name || '');
            if (!(LIVE_SOURCE_SETTINGS as readonly string[]).includes(name)) return bad(res, `name must be one of ${LIVE_SOURCE_SETTINGS.join(', ')}.`, 'name');
            const r = await testLiveSource(name as LiveSourceSetting);
            res.json({ success: true, ...r });
        } catch (err) { fail(res, err, 'test source'); }
    },

    /** GET /admin/settings — the settings of the platform; a secret shows only "saved …1234". */
    getSystemSettings: async (_req: Request, res: Response) => {
        try {
            const docs: any[] = await SystemSettings.find({}).sort({ key: 1 }).lean();
            const settings = docs
                .filter((d) => d.value === null || ['string', 'number', 'boolean'].includes(typeof d.value))
                .map((d) => {
                    const secret = isSecretSettingName(String(d.key)) || isSealedAiKey(d.value);
                    if (!secret) return { key: d.key, value: d.value, description: d.description || '', updatedAt: d.updatedAt, secret: false };
                    // a sealed value is opened only to show its last four characters
                    const plain = isSealedAiKey(d.value) ? openAiKey(d.value) : String(d.value || '');
                    return {
                        key: d.key, value: '', description: d.description || '', updatedAt: d.updatedAt, secret: true,
                        saved: Boolean(d.value), readable: Boolean(plain), last4: keyHint(plain),
                    };
                });
            res.json({ success: true, settings });
        } catch (err) { fail(res, err, 'read settings'); }
    },

    /**
     * POST /admin/settings  { key, value, description? }
     * A secret (…_KEY, …_SECRET, …_TOKEN, …_PASSWORD) is sealed; an empty secret removes it.
     */
    updateSystemSetting: async (req: Request, res: Response) => {
        try {
            const checked = prepareSetting(req.body?.key, req.body?.value, req.body?.description, 'remove');
            if (!checked.ok) { const e = checked as Bad; return bad(res, e.message, e.field); }
            res.json({ success: true, setting: await applySetting(checked as Prepared) });
        } catch (err) { fail(res, err, 'save setting'); }
    },

    /**
     * POST /admin/settings/batch  { settings: [{ key, value, description? }] }
     * Every row is checked first; when one is wrong nothing is saved. In a batch an empty secret
     * keeps the saved one (the screens never get a secret back, so they send it empty).
     */
    updateSystemSettingsBatch: async (req: Request, res: Response) => {
        try {
            const rows = req.body?.settings;
            if (!Array.isArray(rows) || rows.length === 0 || rows.length > 100) return bad(res, 'settings: a list of 1 to 100 { key, value }.', 'settings');
            const prepared: Prepared[] = [];
            for (let i = 0; i < rows.length; i++) {
                const c = prepareSetting(rows[i]?.key, rows[i]?.value, rows[i]?.description, 'keep');
                if (!c.ok) { const e = c as Bad; return bad(res, `settings[${i}] (${String(rows[i]?.key || '')}): ${e.message}`, `settings[${i}].${e.field}`); }
                prepared.push(c as Prepared);
            }
            const saved = [];
            for (const c of prepared) saved.push(await applySetting(c));
            res.json({ success: true, settings: saved });
        } catch (err) { fail(res, err, 'save settings'); }
    },
};

// ── one setting: checked, then written ──────────────────────────────────────────
type Bad = { ok: false; message: string; field: string };
type Prepared = { ok: true; key: string; secret: boolean; action: 'set' | 'remove' | 'keep'; value: any; description?: string };

const prepareSetting = (
    rawKey: any, value: any, rawDescription: any, emptySecret: 'remove' | 'keep',
): Prepared | Bad => {
    const key = String(rawKey || '').trim();
    if (!SETTING_NAME.test(key)) return { ok: false, message: 'key: capital letters, digits and _ (e.g. AI_TIMEOUT_MS).', field: 'key' };
    if (key === 'FEATURE_MODEL_MAPPINGS') return { ok: false, message: 'The feature mapping is saved on its own page.', field: 'key' };
    if (value === undefined) return { ok: false, message: 'value is required.', field: 'value' };
    if (rawDescription !== undefined && (typeof rawDescription !== 'string' || rawDescription.length > 300)) {
        return { ok: false, message: 'description: text, 300 characters at most.', field: 'description' };
    }
    const description = typeof rawDescription === 'string' ? rawDescription.trim() : undefined;

    if (isSecretSettingName(key)) {
        if (typeof value !== 'string') return { ok: false, message: 'A secret is text.', field: 'value' };
        const v = value.trim();
        if (!v) return { ok: true, key, secret: true, action: emptySecret, value: '', description };
        if (/\s/.test(v) || v.length > 500) return { ok: false, message: 'A secret has no spaces and 500 characters at most.', field: 'value' };
        if (!canSealAiKeys()) return { ok: false, message: new SealingNotConfiguredError().message, field: 'value' };
        return { ok: true, key, secret: true, action: 'set', value: v, description };
    }
    const checked = checkSetting(key, value);
    if (!checked.ok) return { ok: false, message: (checked as { message: string }).message, field: 'value' };
    return { ok: true, key, secret: false, action: 'set', value: (checked as { value: any }).value, description };
};

const applySetting = async (c: Prepared) => {
    if (c.secret) {
        if (c.action === 'remove') {
            await SystemSettings.deleteOne({ key: c.key });
            return { key: c.key, secret: true, saved: false, last4: '' };
        }
        if (c.action === 'keep') {
            const row: any = await SystemSettings.findOne({ key: c.key }).lean();
            const plain = row && isSealedAiKey(row.value) ? openAiKey(row.value) : '';
            return { key: c.key, secret: true, saved: Boolean(row), readable: Boolean(plain), last4: keyHint(plain) };
        }
        await SystemSettings.findOneAndUpdate(
            { key: c.key },
            { value: sealAiKey(c.value), ...(c.description !== undefined ? { description: c.description } : {}), updatedAt: new Date() },
            { upsert: true },
        );
        return { key: c.key, secret: true, saved: true, readable: true, last4: keyHint(c.value) };
    }
    await SystemSettings.findOneAndUpdate(
        { key: c.key },
        { value: c.value, ...(c.description !== undefined ? { description: c.description } : {}), updatedAt: new Date() },
        { upsert: true },
    );
    return { key: c.key, value: c.value, secret: false };
};
