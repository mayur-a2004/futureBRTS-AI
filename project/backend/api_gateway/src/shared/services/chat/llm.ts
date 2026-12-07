// One way for the chat to talk to a model.
//
// Why this file exists: the free Groq tier gives each model only ~8,000 tokens per minute and
// 1,000 requests per day. The old chat sent 6–10k-token prompts with a 2,048-token cap on a
// reasoning model, so answers came back cut in half or not at all. Here:
//  - each Groq model's own limit is read from the answer headers and the next call picks a model
//    that still has room (or waits a few seconds when room comes back soon);
//  - a gpt-oss model thinks with reasoning_effort "low" unless the question is hard, and the
//    thinking is sent to the screen as "think" tokens, never inside the answer;
//  - an answer that stopped at the token limit is continued (up to 2 times) instead of shown cut;
//  - when every Groq model is busy, the other providers that have a key are tried in the order
//    the admin panel shows (Gemini, OpenAI-compatible ones, Anthropic).
// Keys come from the admin panel / .env through getAiKey(); none is ever logged.

import { getAiKey, getActiveAiProvider, isAiSwitchedOn, getAiTimeoutMs, getDynamicConfig } from '../../utils/dynamicConfig';
import { aiProviderOrder } from '../../utils/aiKeys';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: any };

export interface LlmOptions {
    tier: 'router' | 'answer';
    maxTokens?: number;
    temperature?: number;
    json?: boolean;
    effort?: 'low' | 'medium' | 'high';
    onToken?: (t: string) => void;   // answer text as it arrives
    onThink?: (t: string) => void;   // model thinking as it arrives (shown folded on screen)
    strong?: boolean;                // only the strongest models (teaching, maths, code): no weak fallback
}

export interface LlmResult {
    text: string;
    model: string;
    provider: string;
    continued: number;      // how many times a cut answer was continued
    finish: string;         // 'stop' | 'length' | ...
}

export class LlmUnavailableError extends Error {
    status = 503; statusCode = 503; code = 'AI_UNAVAILABLE';
    constructor(message = 'AI is not connected right now: no AI provider answered. Please try again later.') {
        super(message); this.name = 'AiUnavailableError';
    }
}

// ── Groq models and their live room ─────────────────────────────────────────────────────────
// (GROQ_BASE_URL / NVIDIA_BASE_URL: only the tests point them at a local stand-in)
const GROQ_URL = `${String(process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '')}/chat/completions`;
const DEFAULT_ANSWER_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
const DEFAULT_ROUTER_MODELS = ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'];

// Free-tier output-tokens-per-minute limit of a model (max_tokens above it is refused at once).
const OUTPUT_CAP: Record<string, number> = { 'qwen/qwen3.8-27b': 900 };

type Room = { tokens: number; tokensResetAt: number; requests: number; requestsResetAt: number; blockedUntil: number };
const room = new Map<string, Room>();

const parseDuration = (v: string | null): number => {
    // Groq sends "1m26.4s", "4.16s", "250ms"
    if (!v) return 0;
    let ms = 0;
    const re = /(\d+(?:\.\d+)?)(ms|h|m|s)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(v))) {
        const n = parseFloat(m[1]);
        ms += m[2] === 'h' ? n * 3600000 : m[2] === 'm' ? n * 60000 : m[2] === 's' ? n * 1000 : n;
    }
    return ms;
};

const readRoom = (model: string, headers: Headers) => {
    const now = Date.now();
    const r: Room = room.get(model) || { tokens: 8000, tokensResetAt: 0, requests: 1000, requestsResetAt: 0, blockedUntil: 0 };
    const tok = headers.get('x-ratelimit-remaining-tokens');
    const req = headers.get('x-ratelimit-remaining-requests');
    if (tok !== null) { r.tokens = Number(tok); r.tokensResetAt = now + parseDuration(headers.get('x-ratelimit-reset-tokens')); }
    if (req !== null) { r.requests = Number(req); r.requestsResetAt = now + parseDuration(headers.get('x-ratelimit-reset-requests')); }
    room.set(model, r);
};

const estimateTokens = (messages: ChatMessage[], maxTokens: number) =>
    Math.ceil(JSON.stringify(messages.map(m => m.content)).length / 3.6) + Math.min(maxTokens, 1500);

/** How long until this model has room for the call (0 = now, Infinity = not today). */
const waitFor = (model: string, need: number): number => {
    const r = room.get(model);
    if (!r) return 0;
    const now = Date.now();
    if (r.blockedUntil > now) return r.blockedUntil - now;
    if (r.requests <= 0 && r.requestsResetAt > now) return r.requestsResetAt - now > 120000 ? Infinity : r.requestsResetAt - now;
    if (r.tokens < need && r.tokensResetAt > now) return r.tokensResetAt - now;
    return 0;
};

const groqModels = async (tier: 'router' | 'answer'): Promise<string[]> => {
    const list = [...(tier === 'router' ? DEFAULT_ROUTER_MODELS : DEFAULT_ANSWER_MODELS)];
    if (tier === 'answer') {
        const primary = await getDynamicConfig('GROQ_MODEL_PRIMARY');
        if (primary && typeof primary === 'string' && !list.includes(primary)) list.unshift(primary);
        else if (primary && typeof primary === 'string') { list.splice(list.indexOf(primary), 1); list.unshift(primary); }
    }
    return list;
};

const isGptOss = (model: string) => model.startsWith('openai/gpt-oss');
// models that make too many factual / arithmetic slips to teach with (used only for easy answers)
const WEAK_MODELS = new Set(['qwen/qwen3.8-27b']);

// ── one call to an OpenAI-compatible endpoint (stream or not) ─────────────────────────────────
interface CallSpec { url: string; key: string; model: string; extra?: Record<string, any>; provider: string; headers?: Record<string, string> }

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

const callOpenAiCompatible = async (
    spec: CallSpec, messages: ChatMessage[], o: LlmOptions, timeoutMs: number,
): Promise<{ text: string; finish: string; status: number; headers: Headers | null; error?: string }> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const stream = Boolean(o.onToken || o.onThink);
    try {
        const body: any = {
            model: spec.model,
            messages,
            temperature: o.temperature ?? (o.tier === 'router' ? 0 : 0.4),
            max_tokens: o.maxTokens ?? (o.tier === 'router' ? 700 : 3000),
            stream,
            ...(o.json ? { response_format: { type: 'json_object' } } : {}),
            ...(spec.extra || {}),
        };
        const res = await fetch(spec.url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${spec.key}`, 'Content-Type': 'application/json', ...(spec.headers || {}) },
            body: JSON.stringify(body),
            signal: ctrl.signal,
        });
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            return { text: '', finish: 'error', status: res.status, headers: res.headers, error: errText.slice(0, 300) };
        }
        if (!stream) {
            const j: any = await res.json();
            const choice = j?.choices?.[0] || {};
            return { text: String(choice?.message?.content || ''), finish: String(choice?.finish_reason || 'stop'), status: res.status, headers: res.headers };
        }
        // Server-sent events: "data: {...}" lines
        let text = '';
        let finish = 'stop';
        let buf = '';
        const reader = (res.body as any).getReader();
        const dec = new TextDecoder();
        for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            const lines = buf.split('\n');
            buf = lines.pop() || '';
            for (const raw of lines) {
                const line = raw.trim();
                if (!line.startsWith('data:')) continue;
                const data = line.slice(5).trim();
                if (!data || data === '[DONE]') continue;
                try {
                    const j = JSON.parse(data);
                    const ch = j?.choices?.[0];
                    const d = ch?.delta || {};
                    if (d.reasoning && o.onThink) o.onThink(String(d.reasoning));
                    if (d.content) { text += d.content; o.onToken?.(String(d.content)); }
                    if (ch?.finish_reason) finish = String(ch.finish_reason);
                } catch { /* a broken line: skip */ }
            }
        }
        return { text, finish, status: res.status, headers: res.headers };
    } catch (e: any) {
        return { text: '', finish: 'error', status: 0, headers: null, error: e?.name === 'AbortError' ? 'timeout' : String(e?.message || e) };
    } finally {
        clearTimeout(timer);
    }
};

// ── Gemini (free key from Google AI Studio) ──────────────────────────────────────────────────
const toGeminiParts = (content: any): any[] => {
    if (typeof content === 'string') return [{ text: content }];
    if (Array.isArray(content)) {
        return content.map((p: any) => {
            if (p?.type === 'text') return { text: p.text || '' };
            if (p?.type === 'image_url') {
                const m = String(p.image_url?.url || '').match(/^data:([^;]+);base64,(.+)$/);
                return m ? { inlineData: { mimeType: m[1], data: m[2] } } : { text: '' };
            }
            return { text: String(p ?? '') };
        });
    }
    return [{ text: String(content ?? '') }];
};

const callGemini = async (key: string, messages: ChatMessage[], o: LlmOptions, timeoutMs: number) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const sys = messages.filter(m => m.role === 'system').map(m => String(m.content)).join('\n\n');
        const contents = messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: toGeminiParts(m.content) }));
        const body: any = {
            contents,
            generationConfig: {
                temperature: o.temperature ?? (o.tier === 'router' ? 0 : 0.4),
                maxOutputTokens: o.maxTokens ?? (o.tier === 'router' ? 700 : 3000),
                ...(o.json ? { responseMimeType: 'application/json' } : {}),
            },
            ...(sys ? { system_instruction: { parts: [{ text: sys }] } } : {}),
        };
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: ctrl.signal,
        });
        if (!res.ok) return { text: '', finish: 'error', status: res.status };
        const j: any = await res.json();
        const cand = j?.candidates?.[0];
        const text = (cand?.content?.parts || []).map((p: any) => p.text || '').join('');
        const finish = cand?.finishReason === 'MAX_TOKENS' ? 'length' : 'stop';
        if (text) o.onToken?.(text);
        return { text, finish, status: res.status };
    } catch {
        return { text: '', finish: 'error', status: 0 };
    } finally { clearTimeout(timer); }
};

const callAnthropic = async (key: string, messages: ChatMessage[], o: LlmOptions, timeoutMs: number) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const model = String(await getDynamicConfig('ANTHROPIC_MODEL', 'claude-haiku-5-5'));
        const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
            body: JSON.stringify({
                model,
                max_tokens: o.maxTokens ?? 3000,
                system: messages.filter(m => m.role === 'system').map(m => String(m.content)).join('\n\n') || undefined,
                messages: messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) })),
                temperature: o.temperature ?? 0.4,
            }),
            signal: ctrl.signal,
        });
        if (!res.ok) return { text: '', finish: 'error', status: res.status };
        const j: any = await res.json();
        const text = (j?.content || []).map((p: any) => p.text || '').join('');
        if (text) o.onToken?.(text);
        return { text, finish: j?.stop_reason === 'max_tokens' ? 'length' : 'stop', status: res.status };
    } catch { return { text: '', finish: 'error', status: 0 }; } finally { clearTimeout(timer); }
};

const hasImage = (messages: ChatMessage[]) => messages.some(m => Array.isArray(m.content) && m.content.some((p: any) => p?.type === 'image_url'));

// ── NVIDIA: the chosen model, else a model of the key's own catalogue that still answers ───────
// NVIDIA retires free models often (410 "end of life"). A retired / not-allowed model (404, 410) is
// skipped for 6 hours and the next chat model of GET /v1/models is tried; the one that answered is
// tried first next time. The admin screen shows which model is really used (nvidiaState()).
const nvidiaBase = () => String(process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '');
const NV_DEAD_MS = 6 * 60 * 60 * 1000;
const NV_NOT_CHAT = /embed|rerank|guard|safety|clip|parse|retriev|reward|pii|ocr|cosmos|translate|riva|asr|tts|audio|detector|topic-control|content-safety|starcoder|calibration|-vl-|vlm|decider/i;
const nvDead = new Map<string, { until: number; status: number }>();
// a model that timed out / answered empty / failed rests 10 min (the next model is tried at once)
const NV_REST_MS = 10 * 60 * 1000;
const nvRest = new Map<string, number>();
// the free tier limits requests a minute for the whole key: after a 429 nothing is sent before this
let nvBlockedUntil = 0;
let nvGood = '';
let nvCatalogue: { at: number; ids: string[] } | null = null;

const nvidiaCatalogue = async (key: string): Promise<string[]> => {
    if (nvCatalogue && Date.now() - nvCatalogue.at < NV_DEAD_MS) return nvCatalogue.ids;
    try {
        const r = await fetch(`${nvidiaBase()}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
        if (!r.ok) return nvCatalogue?.ids || [];
        const j: any = await r.json();
        const ids = (j?.data || []).map((m: any) => String(m?.id || '')).filter((id: string) => id && !NV_NOT_CHAT.test(id));
        nvCatalogue = { at: Date.now(), ids };
        return ids;
    } catch {
        return nvCatalogue?.ids || [];
    }
};

const nvidiaCandidates = async (key: string): Promise<string[]> => {
    const chosen = String(await getDynamicConfig('NVIDIA_MODEL_CHAT_PRIMARY') || '').trim();
    const second = String(await getDynamicConfig('NVIDIA_MODEL_CHAT_SECONDARY') || '').trim();
    const list = [nvGood, chosen, second].filter(Boolean);
    const now = Date.now();
    const alive = (m: string) => !((nvDead.get(m)?.until || 0) > now) && !((nvRest.get(m) || 0) > now);
    // the catalogue is read only when the admin's own models are not usable
    if (!list.some(alive)) list.push(...await nvidiaCatalogue(key));
    return [...new Set(list)].filter(alive);
};

/** How long to wait before NVIDIA takes a request again (0 = now). */
export const nvidiaWait = () => Math.max(0, nvBlockedUntil - Date.now());

/** One NVIDIA answer: tries up to 3 models; a retired one is skipped for 6 h, a slow / empty one rests. */
const runNvidia = async (key: string, msgs: ChatMessage[], o: LlmOptions, timeoutMs: number) => {
    const tried: string[] = [];
    let last: { text: string; finish: string; status: number; headers: Headers | null; error?: string; model?: string } = { text: '', finish: 'error', status: 0, headers: null, error: 'no NVIDIA model' };
    for (let pass = 0; pass < 2 && tried.length < 3; pass++) {
        for (const model of await nvidiaCandidates(key)) {
            if (tried.includes(model) || tried.length >= 3) continue;
            // the key's minute limit: wait a little, or let the caller try another provider
            const w = nvidiaWait();
            if (w > 15000) return { text: '', finish: 'busy', status: 429, headers: null, error: 'NVIDIA minute limit', model };
            if (w > 0) await sleep(w + 250);
            tried.push(model);
            let sent = false;
            const oo: LlmOptions = o.onToken ? { ...o, onToken: (t: string) => { sent = true; o.onToken!(t); } } : o;
            const r = await callOpenAiCompatible({ url: `${nvidiaBase()}/chat/completions`, key, model, provider: 'nvidia' }, msgs, oo, timeoutMs);
            if (r.text.trim()) { nvGood = model; return { ...r, model }; }
            if (sent) return { ...r, model }; // part of an answer was shown: never mix in another model
            if (r.status === 404 || r.status === 410) {
                nvDead.set(model, { until: Date.now() + NV_DEAD_MS, status: r.status });
                if (nvGood === model) nvGood = '';
                console.warn(`[AI] NVIDIA model ${model} is not available (${r.status}); trying another`);
                last = { ...r, model };
                continue;
            }
            if (r.status === 429) {
                const ra = Number(r.headers?.get('retry-after') || 0) * 1000;
                nvBlockedUntil = Date.now() + (ra > 0 ? Math.min(ra, 120000) : 10000);
                console.warn(`[AI] NVIDIA minute limit reached; next try in ${Math.round(nvidiaWait() / 1000)} s`);
                return { ...r, model };
            }
            if (r.status === 401 || r.status === 403) {
                console.warn(`[AI] NVIDIA refused the key (${r.status})`);
                return { ...r, model };
            }
            // timeout, server error or an empty answer: this model rests, the next one is tried now
            nvRest.set(model, Date.now() + NV_REST_MS);
            if (nvGood === model) nvGood = '';
            console.warn(`[AI] NVIDIA model ${model} gave no answer (${r.status || r.error || 'empty'}); trying another`);
            last = { ...r, model };
        }
    }
    return last;
};

/** The chat models this key may use (from NVIDIA itself, cached 6 h), for the admin's model list. */
export const nvidiaChatCatalogue = (key: string) => nvidiaCatalogue(key);

/** What the admin screen shows about NVIDIA (no key). */
export const nvidiaState = () => ({
    using: nvGood,
    retired: [...nvDead.entries()].filter(([, v]) => v.until > Date.now()).map(([model, v]) => ({ model, status: v.status })),
    resting: [...nvRest.entries()].filter(([, until]) => until > Date.now()).map(([model]) => model),
});

/** The admin "test key" button: a 1-token question on a model that is still served. */
export const checkNvidiaKey = async (key: string) => {
    const r = await runNvidia(key, [{ role: 'user', content: 'Reply with OK.' }], { tier: 'router', maxTokens: 400 } as LlmOptions, 20000);
    return { status: r.status, model: r.model || '', answered: Boolean(r.text.trim()) || r.status === 200 };
};

// ── a single attempt on one provider/model ───────────────────────────────────────────────────
type Attempt = { provider: string; model: string; run: (msgs: ChatMessage[], o: LlmOptions) => Promise<{ text: string; finish: string; status: number; model?: string }> };

const buildAttempts = async (o: LlmOptions, messages: ChatMessage[], timeoutMs: number): Promise<Attempt[]> => {
    const image = hasImage(messages);
    const live = String(await getActiveAiProvider() || 'groq');
    const order = aiProviderOrder(live, image);
    const attempts: Attempt[] = [];
    for (const p of order) {
        const key = await getAiKey(p);
        if (!key) continue;
        if (p === 'GROQ' && !image) {
            for (const model of (await groqModels(o.tier)).filter(m => !(o.strong && o.tier === 'answer' && WEAK_MODELS.has(m)))) {
                attempts.push({
                    provider: 'groq', model,
                    run: async (msgs, oo) => {
                        const need = estimateTokens(msgs, oo.maxTokens ?? 3000);
                        const w = waitFor(model, need);
                        if (w === Infinity || w > 15000) return { text: '', finish: 'busy', status: 429 };
                        if (w > 0) await sleep(w + 250);
                        const extra: any = {};
                        if (isGptOss(model)) {
                            extra.reasoning_effort = oo.effort || 'low';
                            // the thinking is streamed apart from the answer (delta.reasoning)
                            if (oo.onToken || oo.onThink) extra.include_reasoning = true; else extra.include_reasoning = false;
                        }
                        // some models allow few output tokens a minute (qwen: 1,000); a longer answer
                        // is continued in the next call instead of being refused
                        const cap = OUTPUT_CAP[model];
                        const oc = cap && (oo.maxTokens ?? 3000) > cap ? { ...oo, maxTokens: cap } : oo;
                        const r = await callOpenAiCompatible({ url: GROQ_URL, key, model, provider: 'groq', extra }, msgs, oc, timeoutMs);
                        if (r.headers) readRoom(model, r.headers);
                        if (r.status === 429) {
                            // per-minute limits send retry-after; the daily limit (TPD) only says
                            // "Please try again in 4m1.05s" in the message
                            const ra = Number(r.headers?.get('retry-after') || 0) * 1000;
                            const said = /try again in ([\dhms.]+)/i.exec(r.error || '');
                            const rm = room.get(model) || { tokens: 0, tokensResetAt: 0, requests: 0, requestsResetAt: 0, blockedUntil: 0 };
                            rm.blockedUntil = Date.now() + (ra || (said ? parseDuration(said[1]) : 0) || 20000);
                            room.set(model, rm);
                            if (/tokens per day|TPD/i.test(r.error || '')) console.warn(`[AI] ${model}: free daily token limit reached; next try in ${Math.round((rm.blockedUntil - Date.now()) / 1000)} s`);
                        }
                        return r;
                    },
                });
            }
        } else if (p === 'GEMINI') {
            attempts.push({ provider: 'gemini', model: 'gemini-2.5-flash', run: (msgs, oo) => callGemini(key, msgs, oo, timeoutMs) });
        } else if (p === 'OPENAI') {
            const model = String(await getDynamicConfig('OPENAI_MODEL', 'gpt-4o-mini'));
            attempts.push({ provider: 'openai', model, run: (msgs, oo) => callOpenAiCompatible({ url: 'https://api.openai.com/v1/chat/completions', key, model, provider: 'openai' }, msgs, oo, timeoutMs) });
        } else if (p === 'OPENROUTER' && !image) {
            const model = String(await getDynamicConfig('OPENROUTER_MODEL', 'meta-llama/llama-3.3-70b-instruct:free'));
            attempts.push({ provider: 'openrouter', model, run: (msgs, oo) => callOpenAiCompatible({ url: 'https://openrouter.ai/api/v1/chat/completions', key, model, provider: 'openrouter' }, msgs, oo, timeoutMs) });
        } else if (p === 'NVIDIA' && !image) {
            attempts.push({ provider: 'nvidia', model: 'nvidia', run: (msgs, oo) => runNvidia(key, msgs, oo, timeoutMs) });
        } else if (p === 'ANTHROPIC') {
            attempts.push({ provider: 'anthropic', model: 'anthropic', run: (msgs, oo) => callAnthropic(key, msgs, oo, timeoutMs) });
        }
    }
    return attempts;
};

/**
 * Ask a model. Tries each usable provider/model once (plus a short wait for room on Groq),
 * continues an answer cut at the token limit, and throws LlmUnavailableError when none answered.
 */
export const askModel = async (messages: ChatMessage[], o: LlmOptions): Promise<LlmResult> => {
    if (!(await isAiSwitchedOn())) throw new LlmUnavailableError('AI is switched off in the admin panel.');
    const timeoutMs = Math.max(20000, await getAiTimeoutMs());
    const attempts = await buildAttempts(o, messages, timeoutMs);
    if (!attempts.length) throw new LlmUnavailableError('AI is not connected: no AI provider key is set.');

    // The free tier refills each model's minute budget continuously: when every model is busy,
    // wait for the first one that has room again (up to ~60 s in total) instead of failing.
    let waited = 0;
    let busy = false; // a model said "limit reached" (as opposed to no model answering at all)
    for (let round = 0; round < 4; round++) {
        for (const a of attempts) {
            let sentAny = false;
            const oo: LlmOptions = { ...o, onToken: o.onToken ? (t: string) => { sentAny = true; o.onToken!(t); } : undefined };
            const first = await a.run(messages, oo);
            if ((first as any).status === 429) busy = true;
            if (!first.text.trim()) {
                if (sentAny) throw new LlmUnavailableError('The answer stopped before it finished. Please ask again.');
                continue;
            }
            let text = first.text;
            let finish = first.finish;
            let continued = 0;
            // an answer cut at the token limit is continued from where it stopped
            while (finish === 'length' && continued < 2 && o.tier === 'answer') {
                continued++;
                const more = await a.run([
                    ...messages,
                    { role: 'assistant', content: text },
                    { role: 'user', content: 'Continue exactly where you stopped. Do not repeat anything already written and do not add a new introduction.' },
                ], oo);
                if (!more.text) break;
                text += more.text;
                finish = more.finish;
            }
            return { text, model: (first as any).model || a.model, provider: a.provider, continued, finish };
        }
        const groq = attempts.filter(a => a.provider === 'groq').map(a => waitFor(a.model, estimateTokens(messages, o.maxTokens ?? 3000))).filter(w => w !== Infinity);
        // NVIDIA's minute limit refills too: its wait counts like a Groq model's
        if (attempts.some(a => a.provider === 'nvidia')) groq.push(nvidiaWait());
        const next = groq.length ? Math.max(2000, Math.min(...groq) + 500) : 4000;
        if (waited + next > 60000) break;
        await sleep(next);
        waited += next;
    }
    throw new LlmUnavailableError(busy
        ? 'The free AI limit is used up for the moment. Please try again in a few minutes.'
        : undefined);
};

/** The room left on each Groq model (for the admin panel / tests). */
export const groqRoom = () => Object.fromEntries([...room.entries()].map(([k, v]) => [k, { ...v }]));
