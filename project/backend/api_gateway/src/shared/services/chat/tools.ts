// The free sources the chat may read before it answers. Every tool returns what it really found
// (title, link, date, text) or { ok: false } — never an invented item. Nothing here needs a paid key.
//   news     Google News RSS (topic or search)
//   web      DuckDuckGo HTML results (+ the text of the top pages)
//   wiki     Wikipedia search + page summary
//   stock    Yahoo Finance search + chart (any listed company, index, commodity, crypto)
//   fx       Frankfurter (European Central Bank reference rates)
//   weather  Open-Meteo geocoding + forecast
//   youtube  YouTube search page (real video ids and titles)
//   arxiv    arXiv API (research papers)

export interface SourceItem {
    title: string;
    url: string;
    source?: string;
    date?: string;      // as the source gives it
    text?: string;      // snippet or extracted text
}

export interface ToolResult {
    tool: string;
    ok: boolean;
    items: SourceItem[];
    facts?: string;     // a compact block of exact values (prices, rates, weather)
    note?: string;      // why nothing came back
    data?: any;         // structured values (for the screen / tests)
}

// An honest client name (Wikimedia and others ask bots to say who they are; we never pose as a browser).
import { getDynamicConfig } from '../../utils/dynamicConfig';
import { fetchPublicPage } from '../files/safeFetch';

const UA = 'FutureBuilderAI/1.0 (chat assistant; reads public pages to answer user questions)';

const getText = async (url: string, ms = 7000, init: RequestInit = {}): Promise<string> => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
        const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, 'Accept-Language': 'en-IN,en;q=0.9', ...(init.headers || {}) }, signal: ctrl.signal });
        if (!res.ok) return '';
        return await res.text();
    } catch { return ''; } finally { clearTimeout(t); }
};

const getJson = async (url: string, ms = 7000): Promise<any> => {
    const txt = await getText(url, ms, { headers: { Accept: 'application/json' } });
    try { return txt ? JSON.parse(txt) : null; } catch { return null; }
};

const decodeEntities = (s: string) => s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));

const stripTags = (html: string) => decodeEntities(html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(nav|footer|header|aside|form)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ').trim();

const cache = new Map<string, { at: number; value: ToolResult }>();
const cached = async (key: string, ttlMs: number, fn: () => Promise<ToolResult>): Promise<ToolResult> => {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    const value = await fn();
    if (value.ok) cache.set(key, { at: Date.now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value as string);
    return value;
};

// ── News ─────────────────────────────────────────────────────────────────────────────────────
const NEWS_TOPICS: Record<string, string> = {
    TOP: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
    WORLD: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en',
    NATION: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en',
    BUSINESS: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en',
    TECHNOLOGY: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en',
    SCIENCE: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-IN&gl=IN&ceid=IN:en',
    HEALTH: 'https://news.google.com/rss/headlines/section/topic/HEALTH?hl=en-IN&gl=IN&ceid=IN:en',
    SPORTS: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-IN&gl=IN&ceid=IN:en',
    ENTERTAINMENT: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-IN&gl=IN&ceid=IN:en',
};

const parseRss = (xml: string): SourceItem[] => {
    const out: SourceItem[] = [];
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    for (const it of items) {
        const pick = (tag: string) => { const m = it.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`)); return m ? decodeEntities(m[1]).trim() : ''; };
        let title = pick('title');
        const source = pick('source');
        if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
        const pub = pick('pubDate');
        const desc = stripTags(pick('description'));
        if (!title) continue;
        out.push({ title, url: pick('link'), source, date: pub ? new Date(pub).toISOString() : '', text: desc && desc !== title ? desc.slice(0, 240) : '' });
    }
    return out;
};

export const newsTool = async (topicOrQuery: string, max = 8, days = 7): Promise<ToolResult> => {
    const key = String(topicOrQuery || 'TOP').trim();
    const upper = key.toUpperCase();
    const url = NEWS_TOPICS[upper] || `https://news.google.com/rss/search?q=${encodeURIComponent(`${key} when:${days}d`)}&hl=en-IN&gl=IN&ceid=IN:en`;
    return cached(`news:${upper}:${days}`, 10 * 60 * 1000, async () => {
        const xml = await getText(url, 8000);
        const items = parseRss(xml)
            .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
            .slice(0, max);
        return items.length
            ? { tool: 'news', ok: true, items, data: { topic: NEWS_TOPICS[upper] ? upper : key } }
            : { tool: 'news', ok: false, items: [], note: 'Google News did not answer' };
    });
};

// ── Web search + page text ───────────────────────────────────────────────────────────────────
// Only official, allowed search endpoints are used (no scraping of search-engine pages):
//   1. Brave Search API   — free tier, key BRAVE_SEARCH_API_KEY (admin panel or .env)
//   2. SearXNG            — your own free instance, SEARXNG_URL (JSON format enabled)
//   3. no search key      — DuckDuckGo Instant Answer API + Google News search RSS (both official, free)
const hostName = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

const braveSearch = async (q: string, key: string, max: number): Promise<SourceItem[]> => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    try {
        const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${max}&country=in&search_lang=en`, {
            headers: { Accept: 'application/json', 'X-Subscription-Token': key }, signal: ctrl.signal,
        });
        if (!res.ok) return [];
        const j: any = await res.json();
        return (j?.web?.results || []).slice(0, max).map((r: any) => ({
            title: stripTags(String(r.title || '')), url: r.url, source: hostName(r.url), date: r.page_age || r.age || '',
            text: stripTags(String(r.description || '')) + (Array.isArray(r.extra_snippets) ? ' ' + r.extra_snippets.map((s: string) => stripTags(s)).join(' ') : ''),
        }));
    } catch { return []; } finally { clearTimeout(t); }
};

/** Tavily search (AI-ready results with page text; free plan: 1,000 searches a month). */
const tavilySearch = async (q: string, key: string, max: number): Promise<SourceItem[]> => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    try {
        const res = await fetch('https://api.tavily.com/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify({ query: q, max_results: max, search_depth: 'basic', include_answer: false }),
            signal: ctrl.signal,
        });
        if (!res.ok) return [];
        const j: any = await res.json();
        return (j?.results || []).slice(0, max).map((r: any) => ({
            title: String(r.title || ''), url: r.url, source: hostName(r.url), date: r.published_date || '', text: String(r.content || ''),
        }));
    } catch { return []; } finally { clearTimeout(t); }
};

const searxSearch = async (q: string, base: string, max: number): Promise<SourceItem[]> => {
    const j = await getJson(`${base.replace(/\/$/, '')}/search?q=${encodeURIComponent(q)}&format=json&language=en-IN`, 9000);
    return (j?.results || []).slice(0, max).map((r: any) => ({
        title: String(r.title || ''), url: r.url, source: hostName(r.url), date: r.publishedDate || '', text: String(r.content || ''),
    }));
};

const ddgInstant = async (q: string): Promise<SourceItem[]> => {
    const j = await getJson(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, 7000);
    const out: SourceItem[] = [];
    if (j?.AbstractText && j?.AbstractURL) out.push({ title: j.Heading || q, url: j.AbstractURL, source: j.AbstractSource || hostName(j.AbstractURL), text: j.AbstractText });
    if (j?.Answer) out.push({ title: `${q} — instant answer`, url: `https://duckduckgo.com/?q=${encodeURIComponent(q)}`, source: 'DuckDuckGo', text: String(j.Answer) });
    for (const r of (j?.Results || []).slice(0, 2)) if (r.FirstURL) out.push({ title: stripTags(r.Result || r.Text || q), url: r.FirstURL, source: hostName(r.FirstURL), text: r.Text || '' });
    return out;
};

let searchKeys: { brave: string; tavily: string; searx: string; at: number } | null = null;
const getSearchKeys = async () => {
    if (searchKeys && Date.now() - searchKeys.at < 60000) return searchKeys;
    let brave = '';
    let tavily = '';
    let searx = '';
    try {
        brave = String(await getDynamicConfig('BRAVE_SEARCH_API_KEY', '') || '');
        tavily = String(await getDynamicConfig('TAVILY_API_KEY', '') || '');
        searx = String(await getDynamicConfig('SEARXNG_URL', '') || '');
    } catch {
        brave = process.env.BRAVE_SEARCH_API_KEY || '';
        tavily = process.env.TAVILY_API_KEY || '';
        searx = process.env.SEARXNG_URL || '';
    }
    searchKeys = { brave, tavily, searx, at: Date.now() };
    return searchKeys;
};

export const webSearchStatus = async () => {
    const k = await getSearchKeys();
    return k.brave ? 'brave' : k.tavily ? 'tavily' : k.searx ? 'searxng' : 'basic';
};

/** The text of a public page (the safe reader: public addresses only, checked on every redirect). */
export const readPage = async (url: string, maxChars = 1800): Promise<string> => {
    if (!/^https?:\/\//i.test(url)) return '';
    try { return (await fetchPublicPage(url, maxChars)).text; } catch { return ''; }
};

// questions whose answer is set by the government, RBI or SEBI
const GOVT_TOPIC = /\b(scheme|yojana|yojna|gst|income tax|tax slab|itr|tds|rbi|repo rate|reverse repo|crr|slr|sebi|law|act|bill|rule|rules|notification|circular|ministry|government|govt|sarkar|sarkari|niyam|kanoon|pension|subsidy|aadhaar|pan card|ration|minimum wage|epf|pf|esic|msme|udyam)\b/i;

export const webTool = async (query: string, max = 6, readTop = 2): Promise<ToolResult> => {
    const q = String(query || '').trim();
    if (!q) return { tool: 'web', ok: false, items: [], note: 'no query' };
    return cached(`web:${q.toLowerCase()}`, 30 * 60 * 1000, async () => {
        const keys = await getSearchKeys();
        let items: SourceItem[] = [];
        let engine = 'basic';
        if (keys.brave) { items = await braveSearch(q, keys.brave, max); engine = 'brave'; }
        // Tavily is the second engine: it answers when Brave is not set, fails or its month is used up
        if (!items.length && keys.tavily) { items = await tavilySearch(q, keys.tavily, max); engine = 'tavily'; }
        if (!items.length && keys.searx) { items = await searxSearch(q, keys.searx, max); engine = 'searxng'; }
        if (!items.length) {
            // no full web search connected: official free answers + recent news on the query
            engine = 'basic';
            // rules, rates and schemes: what the government / RBI published in the last 30 days first
            const official = GOVT_TOPIC.test(q)
                ? newsTool(`${q} (site:gov.in OR site:nic.in OR site:rbi.org.in OR site:sebi.gov.in)`, 4, 30)
                : Promise.resolve({ items: [] as SourceItem[] } as ToolResult);
            const [ia, gov, news] = await Promise.all([ddgInstant(q), official, newsTool(q, 4)]);
            const seen = new Set<string>();
            items = [...ia, ...gov.items, ...news.items].filter(i => !seen.has(i.title) && seen.add(i.title)).slice(0, max);
        }
        if (!items.length) return { tool: 'web', ok: false, items: [], note: engine === 'basic' ? 'full web search is not connected (add a free BRAVE_SEARCH_API_KEY, TAVILY_API_KEY or SEARXNG_URL) and no news/instant answer matched' : 'web search found nothing' };
        // the text of the top pages, so the answer rests on more than a one-line snippet
        if (engine !== 'basic') {
            const pages = await Promise.all(items.slice(0, readTop).map(i => readPage(i.url, 1500)));
            pages.forEach((p, i) => { if (p && p.length > 200) items[i].text = `${items[i].text || ''}\n${p}`.trim(); });
        }
        return { tool: 'web', ok: true, items, data: { engine } };
    });
};

// ── Wikipedia ────────────────────────────────────────────────────────────────────────────────
// words that say nothing about what is asked
const STOP = new Set('what which when where whom whose that this with from into about there their have been were will would could should does kaun hain kisne kahan bharat india indian answer explain tell batao please'.split(' '));

/** The lines of a Wikipedia page (tables included) that match the question, with the line after each. */
const relevantLines = async (title: string, focus: string, lang: string, maxChars = 1200): Promise<string> => {
    const words = [...new Set(String(focus || '').toLowerCase().split(/[^a-zऀ-ॿ]+/).filter(w => w.length >= 4 && !STOP.has(w)))];
    if (!words.length) return '';
    const html = await getText(`https://${lang}.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(title.replace(/ /g, '_'))}`, 8000);
    if (!html) return '';
    const text = html
        .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
        .replace(/<\/(tr|p|li|h[1-6]|caption|div|dd|dt)>/gi, '\n')
        .replace(/<\/t[dh]>/gi, ' | ')
        .replace(/<[^>]+>/g, '')
        .replace(/\[\d+\]/g, '');
    const lines = decodeEntities(text).split('\n').map(s => s.replace(/\s+/g, ' ').replace(/(\s*\|\s*)+$/, '').trim()).filter(s => s.length > 3);
    const low = lines.map(l => l.toLowerCase());
    // a word found on few lines ("gujarat") says more than one found everywhere ("capital")
    const weight = Object.fromEntries(words.map(w => [w, 1 / Math.max(1, low.filter(l => l.includes(w)).length)]));
    const scored = low.map((l, i) => ({ i, s: words.reduce((a, w) => a + (l.includes(w) ? weight[w] : 0), 0) })).filter(x => x.s > 0);
    // the best lines first (until the room is used), then shown in page order
    const best = scored.sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 6).map(x => x.i);
    const picked: { i: number; chunk: string }[] = [];
    const taken = new Set<number>();
    let used = 0;
    for (const i of best) {
        if (taken.has(i)) continue;
        // a table heading row ("National animal") is followed by its value row
        const chunk = [lines[i], lines[i + 1]].filter(Boolean).join(' → ').slice(0, 400);
        if (used + chunk.length > maxChars) continue;
        picked.push({ i, chunk });
        taken.add(i).add(i + 1);
        used += chunk.length;
    }
    return picked.sort((a, b) => a.i - b.i).map(p => p.chunk).join('\n');
};

/** Wikipedia search + summary; with a focus (the question), also the matching lines of the best page. */
export const wikiTool = async (query: string, lang = 'en', focus = ''): Promise<ToolResult> => {
    const q = String(query || '').trim();
    if (!q) return { tool: 'wiki', ok: false, items: [], note: 'no query' };
    return cached(`wiki:${lang}:${q.toLowerCase()}:${focus.toLowerCase().slice(0, 80)}`, 6 * 60 * 60 * 1000, async () => {
        const s = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=2&format=json&origin=*`);
        const hits: any[] = s?.query?.search || [];
        const items: SourceItem[] = [];
        for (const [k, h] of hits.entries()) {
            const sum = await getJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(String(h.title).replace(/ /g, '_'))}`);
            if (!sum?.extract) continue;
            const parts = k === 0 && focus ? await relevantLines(String(h.title), focus, lang) : '';
            items.push({
                title: sum.title,
                url: sum.content_urls?.desktop?.page || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(h.title)}`,
                source: 'Wikipedia',
                date: sum.timestamp || '',
                text: String(sum.extract).slice(0, 900) + (parts ? `\nFrom the page:\n${parts}` : ''),
            });
        }
        return items.length ? { tool: 'wiki', ok: true, items } : { tool: 'wiki', ok: false, items: [], note: 'no Wikipedia page found' };
    });
};

// ── Stock / index / commodity / crypto (Yahoo Finance) ──────────────────────────────────────
const KNOWN_SYMBOLS: Record<string, string> = {
    nifty: '^NSEI', 'nifty 50': '^NSEI', nifty50: '^NSEI', 'bank nifty': '^NSEBANK', banknifty: '^NSEBANK',
    sensex: '^BSESN', 'dow jones': '^DJI', dow: '^DJI', nasdaq: '^IXIC', 's&p 500': '^GSPC', 'sp500': '^GSPC',
    gold: 'GC=F', silver: 'SI=F', 'crude oil': 'CL=F', crude: 'CL=F', brent: 'BZ=F',
    bitcoin: 'BTC-USD', btc: 'BTC-USD', ethereum: 'ETH-USD', eth: 'ETH-USD',
};

const resolveSymbol = async (query: string): Promise<{ symbol: string; name: string } | null> => {
    const q = String(query || '').trim();
    if (!q) return null;
    const low = q.toLowerCase();
    if (KNOWN_SYMBOLS[low]) return { symbol: KNOWN_SYMBOLS[low], name: q };
    if (/^[A-Z0-9^=.\-]{2,15}$/.test(q) && /[.^=-]/.test(q)) return { symbol: q, name: q };
    const j = await getJson(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`);
    const quotes: any[] = (j?.quotes || []).filter((x: any) => x.symbol && ['EQUITY', 'INDEX', 'ETF', 'MUTUALFUND', 'FUTURE', 'CRYPTOCURRENCY', 'CURRENCY'].includes(x.quoteType));
    if (!quotes.length) return null;
    // an Indian user: prefer the NSE listing, then BSE, then the first match
    const best = quotes.find(x => String(x.symbol).endsWith('.NS')) || quotes.find(x => String(x.symbol).endsWith('.BO')) || quotes[0];
    return { symbol: best.symbol, name: best.longname || best.shortname || best.symbol };
};

const fmtNum = (n: number, cur: string) => {
    const s = Number(n).toLocaleString(cur === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
    const sym = cur === 'INR' ? '₹' : cur === 'USD' ? '$' : '';
    return sym ? `${sym}${s}` : `${s} ${cur}`;
};

export const stockTool = async (query: string): Promise<ToolResult> => {
    const r = await resolveSymbol(query);
    if (!r) return { tool: 'stock', ok: false, items: [], note: `no listed symbol found for "${query}"` };
    return cached(`stock:${r.symbol}`, 60 * 1000, async () => {
        const j = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(r.symbol)}?interval=1d&range=5d`);
        const meta = j?.chart?.result?.[0]?.meta;
        if (!meta || typeof meta.regularMarketPrice !== 'number') return { tool: 'stock', ok: false, items: [], note: `no price for ${r.symbol}` };
        const cur = meta.currency || '';
        const price = meta.regularMarketPrice;
        const prev = typeof meta.chartPreviousClose === 'number' ? meta.chartPreviousClose : (typeof meta.previousClose === 'number' ? meta.previousClose : null);
        // chartPreviousClose of a 5-day range is the close 5 days ago: use the last full day instead
        const closes: number[] = (j?.chart?.result?.[0]?.indicators?.quote?.[0]?.close || []).filter((x: any) => typeof x === 'number');
        const lastClose = closes.length >= 2 ? closes[closes.length - 2] : prev;
        const change = lastClose ? price - lastClose : null;
        const pct = lastClose ? (change! / lastClose) * 100 : null;
        const at = meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000) : null;
        const atText = at ? at.toLocaleString('en-IN', { timeZone: meta.exchangeTimezoneName || 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) + ` (${meta.exchangeTimezoneName || ''})` : 'time not given';
        const name = meta.longName || meta.shortName || r.name;
        const lines = [
            `${name} (${meta.symbol}) on ${meta.fullExchangeName || meta.exchangeName || ''}`,
            `Last price: ${fmtNum(price, cur)}${change !== null ? ` | change vs previous close ${change >= 0 ? '+' : ''}${change.toFixed(2)} (${pct! >= 0 ? '+' : ''}${pct!.toFixed(2)}%)` : ''}`,
            lastClose ? `Previous close: ${fmtNum(lastClose, cur)}` : '',
            typeof meta.regularMarketDayHigh === 'number' ? `Day range: ${fmtNum(meta.regularMarketDayLow, cur)} – ${fmtNum(meta.regularMarketDayHigh, cur)}` : '',
            typeof meta.fiftyTwoWeekHigh === 'number' ? `52-week range: ${fmtNum(meta.fiftyTwoWeekLow, cur)} – ${fmtNum(meta.fiftyTwoWeekHigh, cur)}` : '',
            `Price time: ${atText}. Market data from Yahoo Finance can be delayed up to ~15 minutes.`,
        ].filter(Boolean);
        const url = `https://finance.yahoo.com/quote/${encodeURIComponent(meta.symbol)}`;
        return {
            tool: 'stock', ok: true,
            items: [{ title: `${name} — live quote`, url, source: 'Yahoo Finance', date: at ? at.toISOString() : '', text: lines.join('\n') }],
            facts: lines.join('\n'),
            data: { symbol: meta.symbol, name, price, currency: cur, change, changePercent: pct, previousClose: lastClose, time: at?.toISOString() || null },
        };
    });
};

// ── Currency (Frankfurter = ECB reference rates, working days) ───────────────────────────────
export const fxTool = async (from: string, to: string): Promise<ToolResult> => {
    const f = String(from || 'USD').toUpperCase().slice(0, 3);
    const t = String(to || 'INR').toUpperCase().slice(0, 3);
    return cached(`fx:${f}:${t}`, 30 * 60 * 1000, async () => {
        const j = await getJson(`https://api.frankfurter.app/latest?from=${f}&to=${t}`);
        const rate = j?.rates?.[t];
        if (typeof rate !== 'number') {
            const y = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${f}${t}=X?interval=1d&range=1d`);
            const meta = y?.chart?.result?.[0]?.meta;
            if (typeof meta?.regularMarketPrice !== 'number') return { tool: 'fx', ok: false, items: [], note: `no rate for ${f}/${t}` };
            const at = meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000) : null;
            const yline = `1 ${f} = ${meta.regularMarketPrice} ${t} (market rate from Yahoo Finance${at ? `, ${at.toISOString().slice(0, 16).replace('T', ' ')} UTC` : ''}; banks and apps add their own margin)`;
            return {
                tool: 'fx', ok: true, facts: yline,
                items: [{ title: `${f} to ${t} market rate`, url: `https://finance.yahoo.com/quote/${f}${t}=X`, source: 'Yahoo Finance', date: at ? at.toISOString() : '', text: yline }],
                data: { from: f, to: t, rate: meta.regularMarketPrice, date: at ? at.toISOString() : null },
            };
        }
        const line = `1 ${f} = ${rate} ${t} (European Central Bank reference rate of ${j.date}; banks and apps add their own margin)`;
        return {
            tool: 'fx', ok: true, facts: line,
            items: [{ title: `${f} to ${t} reference rate`, url: `https://www.frankfurter.app/`, source: 'Frankfurter / ECB', date: j.date, text: line }],
            data: { from: f, to: t, rate, date: j.date },
        };
    });
};

// ── Weather (Open-Meteo) ─────────────────────────────────────────────────────────────────────
const WEATHER_CODES: Record<number, string> = {
    0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'rime fog',
    51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain',
    71: 'light snow', 73: 'snow', 75: 'heavy snow', 80: 'rain showers', 81: 'heavy rain showers', 82: 'violent rain showers',
    95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with heavy hail',
};

export const weatherTool = async (place: string): Promise<ToolResult> => {
    const p = String(place || '').trim();
    if (!p) return { tool: 'weather', ok: false, items: [], note: 'no place given' };
    return cached(`weather:${p.toLowerCase()}`, 15 * 60 * 1000, async () => {
        const g = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(p)}&count=1&language=en`);
        const loc = g?.results?.[0];
        if (!loc) return { tool: 'weather', ok: false, items: [], note: `place "${p}" not found` };
        const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3`);
        if (!w?.current) return { tool: 'weather', ok: false, items: [], note: 'weather service did not answer' };
        const c = w.current;
        const where = [loc.name, loc.admin1, loc.country].filter(Boolean).join(', ');
        const days = (w.daily?.time || []).map((d: string, i: number) =>
            `${d}: ${w.daily.temperature_2m_min[i]}–${w.daily.temperature_2m_max[i]} °C, ${WEATHER_CODES[w.daily.weather_code[i]] || 'code ' + w.daily.weather_code[i]}, rain chance ${w.daily.precipitation_probability_max?.[i] ?? '—'}%`);
        const lines = [
            `${where} — now (${c.time} local): ${c.temperature_2m} °C (feels ${c.apparent_temperature} °C), ${WEATHER_CODES[c.weather_code] || 'code ' + c.weather_code}, humidity ${c.relative_humidity_2m}%, wind ${c.wind_speed_10m} km/h`,
            ...days,
        ];
        return {
            tool: 'weather', ok: true, facts: lines.join('\n'),
            items: [{ title: `Weather — ${where}`, url: `https://open-meteo.com/`, source: 'Open-Meteo', date: c.time, text: lines.join('\n') }],
            data: { place: where, current: c, daily: w.daily },
        };
    });
};

// ── YouTube ──────────────────────────────────────────────────────────────────────────────────
export const youtubeTool = async (query: string, max = 3): Promise<ToolResult> => {
    const q = String(query || '').trim();
    if (!q) return { tool: 'youtube', ok: false, items: [], note: 'no query' };
    return cached(`yt:${q.toLowerCase()}`, 6 * 60 * 60 * 1000, async () => {
        const html = await getText(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&hl=en`, 7000);
        const items: SourceItem[] = [];
        const seen = new Set<string>();
        const re = /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]*?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(html)) && items.length < max) {
            if (seen.has(m[1])) continue;
            seen.add(m[1]);
            let title = m[2];
            try { title = JSON.parse(`"${m[2]}"`); } catch { /* keep raw */ }
            const after = html.slice(m.index, m.index + 4000);
            const ch = after.match(/"ownerText":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/);
            items.push({ title, url: `https://www.youtube.com/watch?v=${m[1]}`, source: ch ? ch[1] : 'YouTube' });
        }
        return items.length ? { tool: 'youtube', ok: true, items } : { tool: 'youtube', ok: false, items: [], note: 'YouTube did not answer' };
    });
};

// ── arXiv ────────────────────────────────────────────────────────────────────────────────────
export const arxivTool = async (query: string, max = 4): Promise<ToolResult> => {
    const q = String(query || '').trim();
    if (!q) return { tool: 'arxiv', ok: false, items: [], note: 'no query' };
    return cached(`arxiv:${q.toLowerCase()}`, 6 * 60 * 60 * 1000, async () => {
        const xml = await getText(`https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(q)}&max_results=${max}&sortBy=relevance`, 9000);
        const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
        const items = entries.map(e => {
            const pick = (tag: string) => { const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`)); return m ? decodeEntities(m[1]).replace(/\s+/g, ' ').trim() : ''; };
            return { title: pick('title'), url: pick('id'), source: 'arXiv', date: pick('published'), text: pick('summary').slice(0, 600) };
        }).filter(i => i.title);
        return items.length ? { tool: 'arxiv', ok: true, items } : { tool: 'arxiv', ok: false, items: [], note: 'arXiv found nothing' };
    });
};

// ── admin panel: is a search source connected and does it answer? ────────────────────────────
export const LIVE_SOURCE_SETTINGS = ['BRAVE_SEARCH_API_KEY', 'TAVILY_API_KEY', 'SEARXNG_URL'] as const;
export type LiveSourceSetting = typeof LIVE_SOURCE_SETTINGS[number];

/** Asks the source itself with a real search; the key/URL saved in the admin panel (or .env) is used. */
export const testLiveSource = async (name: LiveSourceSetting): Promise<{ ok: boolean; message: string }> => {
    searchKeys = null; // read the setting again: it may have just been saved
    const k = await getSearchKeys();
    if (name === 'BRAVE_SEARCH_API_KEY') {
        if (!k.brave) return { ok: false, message: 'No Brave Search key is saved.' };
        const items = await braveSearch('India', k.brave, 1);
        return items.length ? { ok: true, message: 'Brave Search answered: full web search is on.' } : { ok: false, message: 'Brave Search did not answer with this key (wrong key or its limit is used up).' };
    }
    if (name === 'TAVILY_API_KEY') {
        if (!k.tavily) return { ok: false, message: 'No Tavily key is saved.' };
        const items = await tavilySearch('India', k.tavily, 1);
        return items.length ? { ok: true, message: 'Tavily answered: the second web search engine is on.' } : { ok: false, message: 'Tavily did not answer with this key (wrong key or its limit is used up).' };
    }
    if (!k.searx) return { ok: false, message: 'No SearXNG address is saved.' };
    const items = await searxSearch('India', k.searx, 1);
    return items.length ? { ok: true, message: 'SearXNG answered: full web search is on.' } : { ok: false, message: 'SearXNG did not answer in JSON (is the address right and is format=json allowed in its settings.yml?).' };
};
