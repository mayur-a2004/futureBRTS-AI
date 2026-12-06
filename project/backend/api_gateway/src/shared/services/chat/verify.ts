// Checks an answer against what was really fetched before it is shown:
//  - figures that look like live facts (prices, %, crore, ratings, market sizes…) must appear in the
//    sources, the user's own words or the clock; otherwise they are flagged (and a repair is asked);
//  - [n] citations must point at a real source; links must be a fetched source or a stable,
//    well-known site — an invented link is turned into plain text;
//  - the suggestions line is always there (from the router's follow-ups when the model forgot it).

import type { RoutePlan } from './router';

export interface Evidence {
    text: string;                                   // all source text + live data
    urls: string[];                                 // all fetched URLs
    sourceCount: number;
    userText: string;                               // the user's message + recent turns
}

const NUM_RE = /(?:₹|rs\.?\s?|inr\s?|\$|usd\s?|€|£)?\s?\d[\d,]*(?:\.\d+)?\s?(?:%|percent|crore|cr\b|lakh|lac\b|k\b|million|mn\b|billion|bn\b|trillion|°c)?/gi;

const toNumber = (raw: string): { value: number; decimals: number } | null => {
    const m = raw.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    if (!m) return null;
    const value = Number(m[0]);
    const decimals = (m[0].split('.')[1] || '').length;
    return Number.isFinite(value) ? { value, decimals } : null;
};

const numbersIn = (text: string): number[] => {
    const out: number[] = [];
    for (const m of String(text || '').replace(/,/g, '').matchAll(/\d+(?:\.\d+)?/g)) out.push(Number(m[0]));
    return out;
};

const isClaimFigure = (raw: string) => /₹|rs\.?|inr|\$|usd|€|£|%|percent|crore|\bcr\b|lakh|\blac\b|million|\bmn\b|billion|\bbn\b|trillion|°c/i.test(raw);

const CLAIM_WORDS = /\b(market size|market is worth|is worth|revenue|turnover|valuation|valued at|cagr|market share|growing at|growth rate|funding|raised|net profit|profit of|rating of|rated|reviews|inflation|repo rate|gdp|population|trading at|closed at|stood at|reported|according to)\b/i;
const ESTIMATE_WORDS = /\b(estimate|estimated|approx|approximately|around|roughly|assume|assuming|example|e\.g\.|for instance|such as|like|budget|target|aim|goal|kpi|suppose|say|test with|start with|spend|invest|price it|charge|plan for|set aside|offer|discount|off|jaise|jaisa|maan lo|maano|udaharan|misaal|lagbhag|andaz|andaaz|takriban|kam se kam|at least|up to|upto|top|bottom|within|threshold|aim for|lakshya)\b|[≥≤]|>=|<=|लगभग|जैसे|लक्ष्य/i;

/** Figures in the answer that look like checkable facts but are not in the evidence. */
export const unsupportedFigures = (answer: string, ev: Evidence, plan: RoutePlan): string[] => {
    const liveModes = ['news', 'market', 'weather', 'fx'];
    const usedTools = ev.sourceCount > 0;
    const checkAll = liveModes.includes(plan.mode);
    if (!checkAll && !['advisor', 'war_room', 'general'].includes(plan.mode)) return [];
    if (plan.mode === 'fx') return []; // conversions are computed from the given rate

    const evidenceNums = [...numbersIn(ev.text), ...numbersIn(ev.userText)];
    const bad: string[] = [];
    // check sentence by sentence so the context words can be read
    const body = answer.replace(/\|\|SUGGESTIONS_JSON\|\|[\s\S]*$/, '');
    const sentences = body.split(/(?<=[.!?।])\s+|\n+/);
    for (const s of sentences) {
        const isClaimSentence = CLAIM_WORDS.test(s);
        const isEstimate = ESTIMATE_WORDS.test(s);
        for (const m of s.matchAll(NUM_RE)) {
            const raw = m[0].trim();
            const n = toNumber(raw);
            if (!n) continue;
            if (/^\[?\d+\]?$/.test(raw) && n.value < 50) continue;           // list numbers, [3], small counts
            if (n.value >= 1900 && n.value <= 2100 && !isClaimFigure(raw)) continue; // years
            if (/\d{1,2}:\d{2}/.test(s.slice(Math.max(0, (m.index || 0) - 3), (m.index || 0) + raw.length + 3))) continue; // times
            const claim = isClaimFigure(raw) || (n.value >= 1000 && isClaimSentence);
            if (!claim) continue;
            if (!checkAll) {
                // advice answers: only market-size style claims, and not what is clearly an estimate/plan
                if (!isClaimSentence || isEstimate) continue;
                if (!usedTools && !isClaimSentence) continue;
            }
            const ok = evidenceNums.some(e => {
                if (n.decimals > 0) return Number(e.toFixed(n.decimals)) === n.value || Math.abs(e - n.value) < Math.pow(10, -n.decimals);
                return Math.abs(e - n.value) <= Math.max(0.6, Math.abs(e) * 0.006); // rounding "₹1,235" of 1234.6
            });
            if (!ok) bad.push(raw);
        }
    }
    return [...new Set(bad)].slice(0, 12);
};

// stable sites a teacher/mentor may link without a fetched source
const STABLE_HOSTS = /(^|\.)(wikipedia\.org|wikimedia\.org|youtube\.com|youtu\.be|gov\.in|nic\.in|ncert\.nic\.in|india\.gov\.in|rbi\.org\.in|sebi\.gov\.in|nseindia\.com|bseindia\.com|khanacademy\.org|developer\.mozilla\.org|python\.org|nodejs\.org|react\.dev|reactjs\.org|w3\.org|who\.int|un\.org|imf\.org|worldbank\.org|britannica\.com|nasa\.gov|github\.com|google\.com|support\.google\.com|facebook\.com\/ads\/library|mca\.gov\.in|gst\.gov\.in|incometax\.gov\.in|udyamregistration\.gov\.in|startupindia\.gov\.in|arxiv\.org|nptel\.ac\.in|swayam\.gov\.in|coursera\.org|edx\.org|docs\.python\.org|typescriptlang\.org|npmjs\.com|mongodb\.com|postgresql\.org)$/i;

const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** Removes citations to sources that do not exist and links that were not fetched / not stable. */
export const cleanLinksAndCitations = (answer: string, ev: Evidence): { text: string; removedLinks: number; removedCites: number } => {
    let removedLinks = 0;
    let removedCites = 0;
    const known = new Set(ev.urls.map(u => u.replace(/\/$/, '')));
    let text = answer.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (all, label, url) => {
        const clean = String(url).replace(/\/$/, '');
        if (known.has(clean)) return all;
        const host = hostOf(clean);
        // a stable site is kept only at its plain home/search page or a Wikipedia article
        if (host && STABLE_HOSTS.test(host)) return all;
        removedLinks++;
        return label;
    });
    // bare URLs that were never fetched
    text = text.replace(/(^|[\s(])(https?:\/\/[^\s)<>\]]+)/g, (all, pre, url) => {
        const clean = String(url).replace(/[.,;:]+$/, '').replace(/\/$/, '');
        if (known.has(clean) || STABLE_HOSTS.test(hostOf(clean))) return all;
        removedLinks++;
        return pre;
    });
    text = text.replace(/\[(\d{1,2})\](?!\()/g, (all, n) => {
        const k = Number(n);
        if (k >= 1 && k <= ev.sourceCount) return all;
        removedCites++;
        return '';
    });
    return { text, removedLinks, removedCites };
};

/** Splits the answer into body + suggestions; fills the suggestions from the plan if missing. */
export const splitSuggestions = (answer: string, plan: RoutePlan): { body: string; suggestions: string[] } => {
    const m = answer.match(/\|\|SUGGESTIONS_JSON\|\|\s*(\[[\s\S]*?\])/);
    let suggestions: string[] = [];
    let body = answer;
    if (m) {
        try { suggestions = JSON.parse(m[1]); } catch { suggestions = []; }
        body = answer.slice(0, m.index).trimEnd();
    } else {
        body = answer.replace(/\|\|SUGGESTIONS_JSON\|\|[\s\S]*$/, '').trimEnd();
    }
    suggestions = suggestions.map(s => String(s).trim()).filter(Boolean).slice(0, 4);
    if (!suggestions.length) suggestions = plan.followups.slice(0, 3);
    return { body, suggestions };
};

/** Cut-off signs: an answer that ends mid-sentence, in an open table/code block. */
export const looksCut = (body: string): boolean => {
    const t = body.trim().replace(/(\n\s*(-{3,}|\*{3,}|_{3,})\s*)+$/, '').trim();
    if (!t) return true;
    if ((t.match(/```/g) || []).length % 2 === 1) return true;
    const last = t.split('\n').pop() || '';
    if (/^\|/.test(last) && !/\|\s*$/.test(last)) return true;
    return /[,:(\-–]$/.test(t) || /\b(and|or|the|a|to|of|ke|ki|aur)$/i.test(t);
};
