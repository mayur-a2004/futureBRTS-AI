// The chat core used by Builder and Minerva:
//   route (model decides the mode + tools) → read the free sources → one clean prompt →
//   answer (continued if cut) → check figures, links and citations (one repair when needed) →
//   sources list + suggestions.
// Answers that rest on live data are checked before they are shown; other answers stream.

import { askModel, ChatMessage, LlmUnavailableError } from './llm';
import { routeQuestion, rulePlan, RoutePlan, Surface, Mode, detectLanguage } from './router';
import { newsTool, webTool, wikiTool, stockTool, fxTool, weatherTool, youtubeTool, arxivTool, ToolResult } from './tools';
import { disasterTool, satelliteTool, mapTool, gdeltTool } from './earth';
import { buildSystemPrompt, UserProfile } from './prompts';
import { unsupportedFigures, cleanLinksAndCitations, splitSuggestions, looksCut, Evidence } from './verify';
import { nowInIndia, dateTimeAnswer } from '../liveFacts';
import { runCalculations, wrongArithmetic } from './calc';
import { bookTool } from '../../../modules/minerva/textbooks';

export { LlmUnavailableError } from './llm';
export type { UserProfile } from './prompts';
export type { RoutePlan } from './router';

export interface ChatInput {
    surface: Surface;
    message: string;
    history?: { role: string; content: string }[];
    profile?: UserProfile;
    attachmentText?: string;          // text read from an attached file
    imageDataUrl?: string;            // data:image/...;base64,...
    forcedMode?: Mode;                // e.g. 'project_spec' for the project builder flow
    extraInstruction?: string;        // a task-specific instruction from the caller
    onToken?: (t: string) => void;    // answer text for the screen
    onThink?: (t: string) => void;    // progress / thinking for the folded panel
}

export interface ChatOutput {
    text: string;                     // body + sources + ||SUGGESTIONS_JSON|| line (old contract)
    body: string;                     // the answer as shown
    suggestions: string[];
    plan: RoutePlan;
    sources: { n: number; title: string; url: string; source?: string; date?: string }[];
    tools: { tool: string; ok: boolean; count: number; note?: string; data?: any }[];
    model: string;
    provider: string;
    flagged: string[];                // figures that could not be verified (after repair)
    repaired: boolean;
    continued: number;
    ms: number;
}

const LIVE_MODES: Mode[] = ['news', 'market', 'weather', 'fx', 'war_room', 'advisor'];

const runTools = async (plan: RoutePlan, message: string, think?: (t: string) => void): Promise<ToolResult[]> => {
    const jobs: Promise<ToolResult>[] = [];
    const say = (s: string) => think?.(`${s}\n`);
    for (const t of plan.tools) {
        if (t === 'news') {
            const topic = plan.news_topic || 'TOP';
            say(`[NEWS] Google News: ${topic}`);
            // a search phrase Google News does not cover is asked to GDELT (world news, many languages)
            jobs.push(newsTool(topic).then(r => (r.ok || /^[A-Z]+$/.test(topic)) ? r : gdeltTool(topic).then(g => g.ok ? { ...g, tool: 'news' } : r)));
        }
        if (t === 'web') { say(`[SEARCH] Web: ${plan.search_query || message.slice(0, 80)}`); jobs.push(webTool(plan.search_query || message.slice(0, 120))); }
        if (t === 'wiki') { say(`[WIKI] Wikipedia: ${plan.search_query || plan.topic}`); jobs.push(wikiTool(plan.search_query || plan.topic, 'en', `${plan.topic} ${message}`)); }
        if (t === 'stock') {
            const qs = plan.stock_queries.length ? plan.stock_queries : [plan.topic];
            for (const q of qs) { say(`[MARKET] Yahoo Finance: ${q}`); jobs.push(stockTool(q)); }
        }
        if (t === 'fx' && plan.fx) { say(`[FX] ${plan.fx.from} → ${plan.fx.to}`); jobs.push(fxTool(plan.fx.from, plan.fx.to)); }
        if (t === 'weather') { say(`[WEATHER] ${plan.place || '(no place)'}`); jobs.push(weatherTool(plan.place)); }
        if (t === 'youtube') { say(`[VIDEO] YouTube: ${plan.search_query || plan.topic}`); jobs.push(youtubeTool(plan.search_query || plan.topic)); }
        if (t === 'arxiv') { say(`[PAPERS] arXiv: ${plan.search_query || plan.topic}`); jobs.push(arxivTool(plan.search_query || plan.topic)); }
        if (t === 'disaster') { say(`[EARTH] USGS / NASA EONET${plan.place ? `: ${plan.place}` : ''}`); jobs.push(disasterTool(message, plan.place)); }
        if (t === 'satellite') { say(`[SATELLITE] NASA: ${plan.place || '(no place)'}`); jobs.push(satelliteTool(plan.place)); }
        if (t === 'map') { say(`[MAP] OpenStreetMap: ${plan.search_query || plan.place}`); jobs.push(mapTool(plan.search_query || plan.place)); }
    }
    const settled = await Promise.allSettled(jobs);
    const out = settled.map((s, i) => s.status === 'fulfilled' ? s.value : { tool: plan.tools[i] || 'tool', ok: false, items: [], note: 'failed' } as ToolResult);
    for (const r of out) say(r.ok ? `[READ] ${r.tool}: ${r.items.length} result(s)` : `[MISSING] ${r.tool}: ${r.note || 'no result'}`);
    return out;
};

const trimHistory = (history: { role: string; content: string }[]): ChatMessage[] => {
    const out: ChatMessage[] = [];
    let budget = 7000;
    for (const h of [...history].reverse().slice(0, 8)) {
        const role = h.role === 'user' || h.role === 'student' ? 'user' : 'assistant';
        let c = String(h.content || '').replace(/\|\|SUGGESTIONS_JSON\|\|[\s\S]*$/, '').trim();
        if (!c) continue;
        if (c.length > 1800) c = c.slice(0, 1800) + ' …';
        budget -= c.length;
        if (budget < 0) break;
        out.unshift({ role, content: c });
    }
    // the conversation must start with the user for some providers
    while (out.length && out[0].role !== 'user') out.shift();
    return out;
};

const sourcesFooter = (body: string, list: ChatOutput['sources']): string => {
    if (!list.length) return '';
    const cited = new Set<number>();
    for (const m of body.matchAll(/\[(\d{1,2})\](?!\()/g)) cited.add(Number(m[1]));
    const shown = cited.size ? list.filter(s => cited.has(s.n)) : list.slice(0, 5);
    if (!shown.length) return '';
    const fmtDate = (d?: string) => {
        if (!d) return '';
        const t = Date.parse(d);
        return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : d.slice(0, 10);
    };
    const lines = shown.map(s => `[${s.n}] [${s.title.replace(/[[\]]/g, '')}](${s.url})${s.source ? ` — ${s.source}` : ''}${s.date ? `, ${fmtDate(s.date)}` : ''}`);
    return `\n\n---\n**${cited.size ? 'Sources' : 'Sources checked'}** (fetched ${nowInIndia()}):\n${lines.join('  \n')}`;
};

const emitInChunks = (text: string, onToken?: (t: string) => void) => {
    if (!onToken) return;
    // send in small pieces so the screen still "types" the checked answer
    const parts = text.match(/[\s\S]{1,60}/g) || [];
    for (const p of parts) onToken(p);
};

export const answerChat = async (input: ChatInput): Promise<ChatOutput> => {
    const started = Date.now();
    const history = input.history || [];
    const profile = input.profile || {};
    const message = String(input.message || '').trim();

    // 0. a plain date/time question: from the server clock, no model (always right)
    if (!input.imageDataUrl && !input.forcedMode && !input.attachmentText) {
        const lang = detectLanguage(message);
        const dt = dateTimeAnswer(message, lang);
        if (dt) {
            const p0: RoutePlan = { ...rulePlan(message, input.surface), mode: 'general', tools: [], language: lang, topic: 'date and time' };
            const suggestions = lang === 'Hinglish' ? ['Aaj ki top news batao', 'Mera aaj ka plan banao', 'Aaj ka mausam kaisa hai?']
                : lang === 'Hindi' ? ['आज की मुख्य खबरें', 'मेरा आज का प्लान बनाओ', 'आज मौसम कैसा है?']
                : lang === 'Gujarati' ? ['આજના મુખ્ય સમાચાર', 'મારો આજનો પ્લાન બનાવો', 'આજે હવામાન કેવું છે?']
                : ["Today's top news", 'Plan my day', "What's the weather today?"];
            input.onThink?.('[CLOCK] answered from the server clock\n');
            input.onToken?.(dt);
            return {
                text: `${dt}\n\n||SUGGESTIONS_JSON|| ${JSON.stringify(suggestions)}`, body: dt, suggestions, plan: p0, sources: [], tools: [],
                model: 'server-clock', provider: 'none', flagged: [], repaired: false, continued: 0, ms: Date.now() - started,
            };
        }
    }

    // 1. plan
    let plan: RoutePlan;
    if (input.forcedMode) {
        plan = { ...rulePlan(message, input.surface), mode: input.forcedMode, tools: [], effort: 'medium' };
    } else if (input.imageDataUrl) {
        plan = { ...rulePlan(message, input.surface), mode: input.surface === 'minerva' ? 'teacher' : 'general', tools: [] };
    } else {
        plan = await routeQuestion(message, history, input.surface);
    }
    if (!plan.language) plan.language = detectLanguage(message);
    input.onThink?.(`[PLAN] mode=${plan.mode}${plan.tools.length ? ` tools=${plan.tools.join(',')}` : ''} language=${plan.language}\n`);

    // 2. read the sources; the server works out the calculations itself
    const results = plan.tools.length ? await runTools(plan, message, input.onThink) : [];
    // Minerva teaches from the official textbooks the admin uploaded, when a page matches
    if (input.surface === 'minerva' && plan.mode === 'teacher') {
        try {
            const book = await bookTool(`${plan.search_query || ''} ${plan.topic || ''} ${message}`, profile.grade);
            input.onThink?.(`[BOOK] ${book.ok ? book.items.map(i => i.title).join(' | ') : book.note}\n`);
            if (book.ok) results.unshift(book);
        } catch { /* the textbook search is optional; the answer goes on without it */ }
    }
    if (plan.calc?.length) {
        const lines = runCalculations(plan.calc);
        input.onThink?.(lines.map(l => `[CALC] ${l.text}`).join('\n') + '\n');
        const ok = lines.filter(l => l.ok);
        results.push({ tool: 'calc', ok: ok.length > 0, items: [], facts: ok.map(l => l.text).join('\n'), note: ok.length ? undefined : 'the calculation could not be worked out' });
    }

    // 3. prompt
    const { prompt, sourceList } = buildSystemPrompt(input.surface, plan, profile, results);
    let system = prompt;
    if (plan.ask_back) {
        system += plan.tools.length
            ? `\nIf the answer really depends on it, ask the user (once, at the end): "${plan.ask_back}"`
            // nothing could be looked up without it: ask (in the reply language) instead of guessing
            : `\nThe answer depends on something the user has not said. Ask them (in ${plan.language}): "${plan.ask_back}" — you may add general guidance, but do not guess the missing fact.`;
    }
    if (input.extraInstruction) system += `\n\nTASK INSTRUCTION:\n${input.extraInstruction}`;

    let userContent: any = message;
    if (input.attachmentText && input.attachmentText.trim().length > 5) {
        userContent = `${message}\n\nATTACHED FILE (content read from the file):\n${input.attachmentText.slice(0, 9000)}`;
    }
    if (input.imageDataUrl) {
        userContent = [{ type: 'text', text: typeof userContent === 'string' ? (userContent || 'Explain this image step by step.') : message }, { type: 'image_url', image_url: { url: input.imageDataUrl } }];
    }
    const messages: ChatMessage[] = [{ role: 'system', content: system }, ...trimHistory(history), { role: 'user', content: userContent }];

    const maxTokens = plan.mode === 'smalltalk' ? 400 : plan.effort === 'low' ? 1500 : plan.effort === 'high' ? 4500 : 3000;
    // code and maths need the model to think before it writes; small talk and news do not
    const numeric = /math|physics|chemistry|account|statistic|finance/i.test(plan.subject) || Boolean(plan.calc?.length);
    const effort = plan.effort === 'high' || plan.mode === 'coding' || (plan.mode === 'teacher' && numeric) ? 'medium' : 'low';
    // teaching, maths and code are answered only by the strongest models (no weak fallback)
    const strong = plan.mode === 'teacher' || plan.mode === 'coding' || numeric;
    // answers with numbers to check are checked before they are shown
    const checkFirst = LIVE_MODES.includes(plan.mode) || results.some(r => r.ok) || numeric;

    // 4. answer
    const res = await askModel(messages, {
        tier: 'answer', maxTokens, effort, strong, temperature: plan.mode === 'writing' ? 0.7 : 0.35,
        onToken: checkFirst ? undefined : input.onToken,
        onThink: input.onThink,
    });
    // some models write citations as 【1】 or [^1]: one form for the checks and the screen
    let answer = res.text.replace(/【(\d{1,2})(?:†[^】]*)?】/g, '[$1]').replace(/\[\^(\d{1,2})\]/g, '[$1]');

    // 5. check
    const ev: Evidence = {
        text: results.filter(r => r.ok).map(r => `${r.facts || ''}\n${r.items.map(i => `${i.title} ${i.text || ''} ${i.date || ''}`).join('\n')}`).join('\n') + `\n${nowInIndia()}`,
        urls: results.flatMap(r => r.items.map(i => i.url)).filter(Boolean),
        sourceCount: sourceList.length,
        userText: `${message}\n${history.slice(-4).map(h => h.content).join('\n')}\n${input.attachmentText || ''}`,
    };
    let { body, suggestions } = splitSuggestions(answer, plan);
    let flagged = unsupportedFigures(body, ev, plan);
    let wrong = wrongArithmetic(body);
    let repaired = false;
    if (flagged.length || wrong.length) {
        if (flagged.length) input.onThink?.(`[CHECK] ${flagged.length} figure(s) not found in the sources — rewriting without them\n`);
        if (wrong.length) input.onThink?.(`[CHECK] ${wrong.length} calculation(s) wrong — correcting: ${wrong.map(w => `${w.written} → ${w.correct}`).join('; ')}\n`);
        const tasks: string[] = [];
        if (flagged.length) tasks.push(`These figures are NOT in the SOURCES: ${flagged.join(' | ')} — remove each or replace it with a short honest phrase (e.g. "exact figure not verified"). Do not add new figures.`);
        if (wrong.length) tasks.push(`These calculations are wrong (checked by a calculator): ${wrong.map(w => `"${w.written}" must be "${w.correct}"`).join('; ')}. Correct them, and every later step and the final answer that used the wrong value.`);
        try {
            const fix = await askModel([
                { role: 'system', content: `You correct an answer. Rewrite the ANSWER keeping its language, structure and all correct content.\n${tasks.join('\n')}\nChange ONLY what is listed (and what depends on it); leave every other line exactly as it is. Return only the corrected answer.\n\nSOURCES AND LIVE DATA:\n${ev.text.slice(0, 6000)}` },
                { role: 'user', content: body },
            ], { tier: 'answer', maxTokens, effort: wrong.length ? 'medium' : 'low', strong: wrong.length > 0, temperature: 0.1 });
            if (fix.text.trim().length > body.length * 0.4) {
                body = splitSuggestions(fix.text, plan).body;
                repaired = true;
                flagged = unsupportedFigures(body, ev, plan);
                wrong = wrongArithmetic(body);
            }
        } catch { /* keep the first answer, with the notes below */ }
    }
    if (wrong.length) {
        // still wrong after the repair: the server writes the right value itself and says so
        for (const w of wrong) body = body.split(w.written).join(w.correct);
        body += `\n\n> ⚠️ The server's calculator corrected: ${wrong.map(w => w.correct).join('; ')}. Please re-check any later step that used these values.`;
    }
    const cleaned = cleanLinksAndCitations(body, ev);
    body = cleaned.text.trim();
    if (flagged.length) {
        body += `\n\n> ⚠️ These figures could not be checked against a live source just now: ${flagged.join(', ')}. Please verify them before relying on them.`;
    }
    if (looksCut(body)) {
        body += '\n\n> ⚠️ The answer may have been cut short. Ask "continue" to get the rest.';
    }
    const footer = sourcesFooter(body, sourceList);
    const finalBody = body + footer;
    if (checkFirst) emitInChunks(finalBody, input.onToken);
    else if (footer) input.onToken?.(footer);

    const text = `${finalBody}\n\n||SUGGESTIONS_JSON|| ${JSON.stringify(suggestions)}`;
    return {
        text, body: finalBody, suggestions, plan, sources: sourceList,
        tools: results.map(r => ({ tool: r.tool, ok: r.ok, count: r.items.length, note: r.note, data: r.data })),
        model: res.model, provider: res.provider, flagged, repaired, continued: res.continued, ms: Date.now() - started,
    };
};

export const isChatUnavailable = (e: any) => e instanceof LlmUnavailableError || e?.code === 'AI_UNAVAILABLE';
