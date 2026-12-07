// Decides, per question, what kind of answer is wanted and which free sources to read first.
// A small fast model reads the question (plus the last turns, for "and its price?") and returns a
// plan as JSON. The war-room mode stays, but it is chosen by the meaning of the question — not by
// words like "mera" or "ranking". When the model cannot be reached, a plain rule-based plan is used.

import { askModel, ChatMessage } from './llm';
import { nowInIndia, isSmallTalk } from '../liveFacts';
import { evaluate } from './calc';

export type Surface = 'builder' | 'minerva';
export type Mode =
    | 'smalltalk' | 'general' | 'teacher' | 'advisor' | 'war_room' | 'news' | 'market'
    | 'weather' | 'fx' | 'planner' | 'coding' | 'writing' | 'project_spec';
export type ToolName = 'news' | 'web' | 'wiki' | 'stock' | 'fx' | 'weather' | 'youtube' | 'arxiv' | 'disaster' | 'satellite' | 'map';

export interface RoutePlan {
    mode: Mode;
    tools: ToolName[];
    search_query: string;     // for web / wiki / youtube / arxiv
    news_topic: string;       // TOP | WORLD | NATION | BUSINESS | TECHNOLOGY | SCIENCE | HEALTH | SPORTS | ENTERTAINMENT | free text
    stock_queries: string[];  // company / index / commodity names
    fx: { from: string; to: string } | null;
    place: string;            // for weather
    language: string;         // the language to answer in, e.g. "English", "Hinglish", "Hindi", "Gujarati"
    effort: 'low' | 'medium' | 'high';
    subject: string;          // study subject (teacher) or domain
    topic: string;            // short topic name
    ask_back: string;         // a clarifying question, only when the answer truly depends on it
    followups: string[];      // 3 short next questions the user may tap
    calc: string[];           // calculations the server works out exactly (calc.ts)
    source: 'model' | 'rules';
}

const MODES: Mode[] = ['smalltalk', 'general', 'teacher', 'advisor', 'war_room', 'news', 'market', 'weather', 'fx', 'planner', 'coding', 'writing', 'project_spec'];
const TOOLS: ToolName[] = ['news', 'web', 'wiki', 'stock', 'fx', 'weather', 'youtube', 'arxiv', 'disaster', 'satellite', 'map'];

const ROUTER_PROMPT = (surface: Surface, now: string) => `You route questions for an AI assistant (${surface === 'minerva' ? 'Minerva, a 24/7 personal teacher' : 'FutureBuilder, a senior business / career / life mentor'}).
Current time in India: ${now}.
Read the LAST user message (earlier turns only give context) and return ONLY a JSON object:
{
 "mode": one of ${JSON.stringify(MODES)},
 "tools": subset of ${JSON.stringify(TOOLS)} (empty when no live or looked-up data is needed),
 "search_query": "best web/wiki/youtube search text in English, '' if none",
 "news_topic": "TOP|WORLD|NATION|BUSINESS|TECHNOLOGY|SCIENCE|HEALTH|SPORTS|ENTERTAINMENT or a short search phrase, '' if no news",
 "stock_queries": ["company / index / commodity / crypto names whose live price is needed"],
 "fx": {"from":"USD","to":"INR"} or null,
 "place": "the city/town/country for weather, disaster, satellite or map, '' if none",
 "language": "the language/style to answer in: English, Hinglish (Hindi in Latin letters), Hindi, Gujarati, ...",
 "effort": "low|medium|high (high = multi-step maths/logic/code/strategy)",
 "subject": "subject or domain, '' if none",
 "topic": "short topic name",
 "ask_back": "one short clarifying question ONLY if a correct answer is impossible without it, else ''",
 "followups": ["3 short follow-up questions the user may want next, in the answer language"],
 "calc": ["every exact calculation the answer needs, as plain expressions the server will work out: numbers without commas, + - * / ^ ( ), and sqrt, round(x,d), pct(p,x), emi(P, yearly%, months), si(P, %, years), ci(P, %, years[, times/yr]), amount(P, %, years[, times/yr]), sip(monthly, yearly%, years), gst(amount, %), cagr(start, end, years), ncr, npr, fact, gcd, lcm, ln, log, sin/cos/tan (degrees). [] if none"]
}
Mode guide:
- smalltalk: greetings, thanks, how are you.
- teacher: learning/explaining any study topic, homework, exam prep, maths, science, history, languages.
- advisor: business, startup, career, marketing, sales, finance, management, product, hiring, strategy advice.
- war_room: ONLY when the user wants to beat/outrank/analyse named competitors or attack a market (competitive battle plan).
- news: current events / headlines / "aaj ki khabar" / what happened.
- market: stock, index, commodity, crypto prices or market moves.
- weather / fx: weather or currency rate questions.
- planner: daily routine, timetable, schedule, habit or study plan.
- coding: any request for code, a script, a SQL query, a regex, a formula in Excel, fixing an error message, or how to use a programming library/framework.
- writing: emails, posts, ads copy, captions, letters, resumes.
- project_spec: the user wants an app/software project planned or built.
- general: anything else (facts, how-to, opinions, comparisons, products).
Tool guide:
- news for current events (set news_topic). stock (+stock_queries) for any live price. fx for currency. weather (+place).
- web for facts that change or that you may not know: recent launches, prices of products, laws/rates/schemes, people in office, company facts, "latest", "2025/2026", local businesses, comparisons of current products.
- wiki for any fact question with one right answer about a named person/place/thing/event/symbol (who/what/which/when/where, capitals, national symbols, inventors, founders, dates in history). search_query = the English Wikipedia article to read (e.g. "National symbols of India", "Photosynthesis").
- youtube only if the user asks for a video, or for a teacher answer on a concept where a video helps.
- arxiv only for research papers.
- disaster for earthquakes, wildfires, cyclones/storms, floods, volcanoes happening now or recently (USGS + NASA). Set place when one is named.
- satellite when the user wants to SEE a place from space / a satellite picture / clouds, smoke or floods over a place (NASA). Set place.
- map for where a place, landmark or address is, or what is at a place (OpenStreetMap). search_query = the place name.
- Timeless knowledge (maths, grammar, coding, how-to, advice) needs no tool; arithmetic goes in calc.
Language: if the user writes Hindi words in Latin letters (e.g. "kya", "kaise", "batao", "mera"), answer language is Hinglish. Devanagari → Hindi. Gujarati script → Gujarati. Otherwise English.`;

const safeParse = (s: string): any => {
    try { return JSON.parse(s); } catch { /* fall through */ }
    const m = s.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch { /* ignore */ } }
    return null;
};

const str = (v: any, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const HINGLISH = /\b(kya|kaise|kaisa|kese|kyu|kyun|kaun|kon|batao|bata|samjhao|samjha|mera|meri|mere|mujhe|muje|hai|hain|hu|hoon|karo|kar|karna|chahiye|chiye|aaj|aj|abhi|kitna|kitne|kab|kaha|kahan|yaar|bhai|accha|acha|nahi|nhi|ky|haan|bhi|sab|koi|kuch|kutch|wala|vala|ke|ki|ka|ko|se|mein|aur|lekin)\b/gi;

export const detectLanguage = (msg: string): string => {
    if (/[઀-૿]/.test(msg)) return 'Gujarati';
    if (/[ऀ-ॿ]/.test(msg)) return 'Hindi';
    const hits = (msg.match(HINGLISH) || []).length;
    const words = msg.split(/\s+/).filter(Boolean).length || 1;
    return hits >= 2 || (hits >= 1 && words <= 4) ? 'Hinglish' : 'English';
};

/** "17 x 23", "what is 15% of 2400?", "2^10 kitna hota hai" → the expression, else ''. */
export const bareExpression = (msg: string): string => {
    let t = String(msg || '').toLowerCase()
        .replace(/\b(what is|what's|calculate|compute|solve|find|how much is|kitna hota hai|kitna hai|kitna|kya hai|kya hoga|hota hai|batao|equals?)\b/g, ' ')
        .replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*(\d[\d,]*(?:\.\d+)?)/g, 'pct($1,$2)')
        .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
        .replace(/\s+x\s+/g, ' * ').replace(/[?=!]/g, ' ').trim();
    if (!/\d/.test(t) || !/[-+*/^×÷]|pct\(|sqrt\(/.test(t) || t.length > 120) return '';
    if (/[a-wyz]/.test(t.replace(/\b(pct|sqrt|emi|sip|gst)\b/g, ''))) return '';
    try { evaluate(t); return t; } catch { return ''; }
};

/** The plan used when the router model cannot be reached: plain rules, no guessing of facts. */
export const rulePlan = (msg: string, surface: Surface): RoutePlan => {
    const m = String(msg || '');
    const low = m.toLowerCase();
    const plan: RoutePlan = {
        mode: surface === 'minerva' ? 'teacher' : 'general', tools: [], search_query: m.slice(0, 120), news_topic: '',
        stock_queries: [], fx: null, place: '', language: detectLanguage(m), effort: 'medium', subject: '', topic: m.slice(0, 60),
        ask_back: '', followups: [], source: 'rules', calc: [],
    };
    const bare = bareExpression(m);
    if (bare) return { ...plan, mode: surface === 'minerva' ? 'teacher' : 'general', subject: 'maths', calc: [bare], effort: 'low' };
    if (isSmallTalk(m)) return { ...plan, mode: 'smalltalk', search_query: '', effort: 'low' };
    if (/\b(news|khabar|khabre|khabrein|samachar|headlines?)\b/i.test(low)) {
        plan.mode = 'news'; plan.tools = ['news'];
        plan.news_topic = /\b(market|share|stock|sensex|nifty|business|economy)\b/.test(low) ? 'BUSINESS'
            : /\b(tech|technology|ai)\b/.test(low) ? 'TECHNOLOGY' : /\b(sport|cricket|football)\b/.test(low) ? 'SPORTS'
            : /\b(world|international|duniya)\b/.test(low) ? 'WORLD' : 'TOP';
        return plan;
    }
    if (/\b(weather|mausam|temperature|baarish|barish|rain)\b/.test(low)) {
        const place = m.match(/\b(?:in|at|of|ka|ki|me|mein)\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/)?.[1] || m.match(/([A-Z][a-z]{2,})/)?.[1] || '';
        return { ...plan, mode: 'weather', tools: place ? ['weather'] : [], place, ask_back: place ? '' : 'Which city?' };
    }
    const fx = m.toUpperCase().match(/\b(USD|EUR|GBP|JPY|AED|AUD|CAD|SGD|CHF|CNY|INR)\b.*\b(USD|EUR|GBP|JPY|AED|AUD|CAD|SGD|CHF|CNY|INR)\b/);
    if (fx || /\b(dollar|euro|pound)\s*(rate|ka rate|to rupee|in rupees?)/.test(low)) {
        return { ...plan, mode: 'fx', tools: ['fx'], fx: fx ? { from: fx[1], to: fx[2] } : { from: /euro/.test(low) ? 'EUR' : /pound/.test(low) ? 'GBP' : 'USD', to: 'INR' } };
    }
    if (/\b(share price|stock price|price of .* share|nifty|sensex|bitcoin|gold rate|gold price|silver rate|crude)\b/.test(low)) {
        const name = m.replace(/\b(share|stock|price|rate|today|aaj|ka|ki|ke|kya|hai|he|what|is|the|of|current|live|now|abhi)\b/gi, ' ').replace(/[?!.]/g, ' ').replace(/\s+/g, ' ').trim();
        return { ...plan, mode: 'market', tools: ['stock'], stock_queries: name ? [name] : [] };
    }
    // a place is a capitalised name; common sentence words ("Are", "Mere", "Show") are not places
    const notPlace = (w: string) => PLACE_STOP.has(w.split(/\s/)[0].toLowerCase());
    const afterWord = m.match(/\b(?:in|at|of|near|ka|ki|ke|me|mein|par)\s+([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+)?)/)?.[1] || '';
    const placeIn = (afterWord && !notPlace(afterWord) ? afterWord : '')
        || [...m.matchAll(/\b([A-Z][a-z]{2,}(?:\s[A-Z][a-z]{2,})?)\b/g)].map(x => x[1]).map(x => notPlace(x) && x.includes(' ') ? x.split(' ')[1] : x).find(x => !notPlace(x)) || '';
    if (/\b(satellite|setelite|sattelite|from space|space se)\b/i.test(low)) return { ...plan, tools: placeIn ? ['satellite'] : [], place: placeIn, ask_back: placeIn || TOO_SMALL_FOR_SATELLITE.test(m) ? '' : 'Which place should I show?' };
    if (/\b(earthquakes?|bhukamp|bhookamp|tremors?|wildfires?|forest fires?|cyclones?|toofan|tufan|floods?|baadh|volcano(es)?|tsunami)\b/i.test(low)) return { ...plan, tools: ['disaster'], place: placeIn };
    if (/\b(where is|kahan hai|kaha hai|kaha he|location of|address of|map of|naksha)\b/i.test(low)) return { ...plan, tools: ['map'], search_query: placeIn || m.slice(0, 80) };
    if (/\b(latest|today|current|recent|2025|2026|abhi|aaj)\b/.test(low)) plan.tools = ['web'];
    return plan;
};

const PLACE_STOP = new Set(('a an the are is was were what which who whom how why when where show tell give find please can could would should do does did any some there this that these those it i me my mine our your you we they he she ' +
    'last latest recent current today now right live new old satellite image photo picture map location earthquake earthquakes volcano cyclone storm news hi hello ' +
    'mere mera meri mujhe hamara hamare kya kaise kab kahan kaha kitne kitni kitna kaun abhi aaj kal ghar bhai sir madam nasa usgs google').split(' '));

// things no daily 375 m satellite picture can show
const TOO_SMALL_FOR_SATELLITE = /\b(cars?|gaadi|gaadiyan|gadi|gadiyan|vehicles?|people|persons?|aadmi|insaan|number plate|parking|ghar ke bahar)\b/i;

const placeFromModel =(p: string, msg: string) => {
    const first = p.split(/[\s,]+/)[0].toLowerCase();
    return first && !PLACE_STOP.has(first) && msg.toLowerCase().includes(first) ? p : '';
};

// who / what / which / when / where questions with one right answer (English + Hinglish)
const FACT_QUESTION = /\b(who (is|was|were|invented|discovered|founded|wrote|built)|which (is|was|country|city|state|river|animal|bird)|when (was|did|is)|where (is|was)|capital of|national (animal|bird|flower|fruit|tree|song|anthem|game|sport|symbol)|founder of|invented|discovered|kaun (hai|tha|thi|the|sa|si)|kis ne|kisne|kab (hua|huyi|hui|tha|bana|bani)|kahan (hai|tha)|rashtriya|rajdhani|ki khoj)\b/i;

const normalise = (j: any, msg: string, surface: Surface): RoutePlan => {
    const base = rulePlan(msg, surface);
    let mode: Mode = MODES.includes(j?.mode) ? j.mode : base.mode;
    // "entertainment news aaj ki" is news even when the model said general
    if (mode === 'general' && ['news', 'fx', 'weather', 'market'].includes(base.mode)) mode = base.mode;
    const tools = (Array.isArray(j?.tools) ? j.tools : []).filter((t: any) => TOOLS.includes(t)) as ToolName[];
    // a live mode always reads its source (the model sometimes names the mode but no tool)
    const need: Partial<Record<Mode, ToolName>> = { news: 'news', fx: 'fx', market: 'stock' };
    if (need[mode] && !tools.includes(need[mode]!)) tools.push(need[mode]!);
    // the earth tools the rules found by their words (earthquake, satellite, where is) are kept: they are the real source
    for (const t of base.tools) if (['disaster', 'satellite', 'map'].includes(t) && !tools.includes(t)) tools.unshift(t);
    if (mode === 'weather' && !tools.includes('weather') && (str(j?.place) || base.place)) tools.push('weather');
    if (mode === 'market' && !(Array.isArray(j?.stock_queries) && j.stock_queries.length) && base.stock_queries.length) j = { ...j, stock_queries: base.stock_queries };
    const fx = j?.fx && typeof j.fx === 'object' && str(j.fx.from) && str(j.fx.to) ? { from: str(j.fx.from, 3).toUpperCase(), to: str(j.fx.to, 3).toUpperCase() } : null;
    const lang = str(j?.language, 30) || base.language;
    const calc = [...new Set([...(Array.isArray(j?.calc) ? j.calc : []).map((c: any) => str(c, 160)).filter(Boolean), ...base.calc])].slice(0, 8);
    // a fact question with one right answer is read from Wikipedia, not from the model's memory
    if (['general', 'teacher'].includes(mode) && !tools.includes('wiki') && !tools.includes('web') && FACT_QUESTION.test(msg) && !calc.length && !/math|code|program/i.test(str(j?.subject))) tools.push('wiki');
    return {
        mode,
        tools: [...new Set(tools)].slice(0, 4),
        search_query: str(j?.search_query, 160) || (tools.includes('map') && base.tools.includes('map') ? base.search_query : '') || (tools.some(t => ['web', 'wiki', 'youtube', 'arxiv'].includes(t)) ? msg.slice(0, 120) : ''),
        news_topic: str(j?.news_topic, 80) || (tools.includes('news') ? 'TOP' : ''),
        stock_queries: (Array.isArray(j?.stock_queries) ? j.stock_queries : []).map((s: any) => str(s, 60)).filter(Boolean).slice(0, 3),
        fx: tools.includes('fx') ? (fx || base.fx || { from: 'USD', to: 'INR' }) : fx,
        // a place the model names must be in the message (it once turned "Are there…" into a city)
        place: placeFromModel(str(j?.place, 60), msg) || base.place,
        // the script of the message is a fact; the model only decides between English and Hinglish
        // (a message in Latin letters gets a script language only when the user asked for it by name)
        language: base.language === 'Hindi' || base.language === 'Gujarati' ? base.language
            : /^(hindi|gujarati)$/i.test(lang) && !new RegExp(`\\b${lang}\\b`, 'i').test(msg) ? (/gujarati/i.test(lang) ? 'Gujarati written in Latin letters' : 'Hinglish')
            : lang,
        effort: ['low', 'medium', 'high'].includes(j?.effort) ? j.effort : 'medium',
        subject: str(j?.subject, 60),
        topic: str(j?.topic, 80) || msg.slice(0, 60),
        // "how many cars outside my house (satellite)": no address can make that possible, so nothing is asked
        ask_back: (/satellite|setelite|sattelite|space se/i.test(msg) && TOO_SMALL_FOR_SATELLITE.test(msg) ? '' : str(j?.ask_back, 200)) || (mode === 'weather' && !(str(j?.place) || base.place) ? 'Which city or town should I check?' : ''),
        followups: (Array.isArray(j?.followups) ? j.followups : []).map((s: any) => str(s, 70)).filter(Boolean).slice(0, 3),
        source: 'model',
        calc,
    };
};

/** For the tests: the plan made from a router answer. */
export const planFromRouterAnswer = normalise;

export const routeQuestion = async (msg: string, history: { role: string; content: string }[], surface: Surface): Promise<RoutePlan> => {
    if (isSmallTalk(msg)) return rulePlan(msg, surface);
    const recent = history.slice(-4).map(h => `${h.role === 'user' ? 'User' : 'Assistant'}: ${String(h.content || '').slice(0, 300)}`).join('\n');
    const messages: ChatMessage[] = [
        { role: 'system', content: ROUTER_PROMPT(surface, nowInIndia()) },
        { role: 'user', content: `${recent ? `Earlier turns:\n${recent}\n\n` : ''}LAST user message:\n${String(msg).slice(0, 1500)}` },
    ];
    try {
        const r = await askModel(messages, { tier: 'router', json: true, maxTokens: 600, temperature: 0, effort: 'low' });
        const j = safeParse(r.text);
        if (!j) return rulePlan(msg, surface);
        return normalise(j, msg, surface);
    } catch {
        return rulePlan(msg, surface);
    }
};
