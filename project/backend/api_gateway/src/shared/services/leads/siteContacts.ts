// The public contact details a business publishes on its own website.
// Rules: only public addresses (the safe reader), an honest client name, robots.txt is obeyed, at
// most a few pages per site, and every value carries the page it was read on. Nothing is guessed:
// a field that is not on the site stays empty.

import dns from 'dns/promises';
import * as cheerio from 'cheerio';
import { fetchPublicRaw } from '../files/safeFetch';

export const LEAD_UA = 'FutureBuilderAI-LeadReader/1.0 (+https://futurebrts.com; reads public contact pages)';

export interface Found { value: string; page: string }
export interface SiteContacts {
    site: string;
    name: Found | null;
    emails: Found[];
    phones: Found[];
    socials: Found[];
    addresses: Found[];
    pagesRead: string[];
    blockedByRobots: string[];
    errors: string[];
}

type Fetcher = (url: string) => Promise<{ url: string; body: string; type?: string }>;
const defaultFetcher: Fetcher = (url) => fetchPublicRaw(url, { ua: LEAD_UA, timeoutMs: 9000, maxBytes: 2 * 1024 * 1024 });

// ── robots.txt ───────────────────────────────────────────────────────────────────────────────
/** The Disallow paths that apply to us (our own group, else the "*" group). */
export const robotsRules = (txt: string, agent = 'futurebuilderai'): string[] => {
    const groups: { agents: string[]; dis: string[]; allow: string[] }[] = [];
    let cur: { agents: string[]; dis: string[]; allow: string[] } | null = null;
    let lastWasAgent = false;
    for (const raw of String(txt || '').split(/\r?\n/)) {
        const line = raw.replace(/#.*$/, '').trim();
        const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
        if (!m) continue;
        const key = m[1].toLowerCase();
        const val = m[2].trim();
        if (key === 'user-agent') {
            if (!cur || !lastWasAgent) { cur = { agents: [], dis: [], allow: [] }; groups.push(cur); }
            cur.agents.push(val.toLowerCase());
            lastWasAgent = true;
            continue;
        }
        lastWasAgent = false;
        if (!cur) continue;
        if (key === 'disallow' && val) cur.dis.push(val);
        if (key === 'allow' && val) cur.allow.push(val);
    }
    const mine = groups.find(g => g.agents.some(a => a !== '*' && agent.startsWith(a.replace(/[^a-z0-9-]/g, ''))));
    const star = groups.find(g => g.agents.includes('*'));
    const g = mine || star;
    return g ? g.dis.filter(d => !g.allow.includes(d)) : [];
};

export const robotsAllows = (rules: string[], path: string): boolean => {
    for (const r of rules) {
        const re = new RegExp('^' + r.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
        if (re.test(path)) return false;
    }
    return true;
};

// ── extraction ───────────────────────────────────────────────────────────────────────────────
const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}/g;
const NOT_EMAIL = /\.(png|jpe?g|gif|webp|svg|css|js)$|@(\d+x|sentry|example\.(com|org)|domain\.com|email\.com|yourdomain)/i;
const SOCIAL = /^(https?:)?\/\/(www\.)?(facebook\.com|instagram\.com|linkedin\.com|x\.com|twitter\.com|youtube\.com|wa\.me|api\.whatsapp\.com|t\.me)\//i;

/** An Indian or international phone number in a normal written form, or '' (no guessing). */
export const normalisePhone = (raw: string): string => {
    const t = String(raw || '').replace(/[^\d+]/g, '');
    if (!t) return '';
    if (/^\+91[6-9]\d{9}$/.test(t)) return t;
    if (/^91[6-9]\d{9}$/.test(t)) return `+${t}`;
    if (/^0?[6-9]\d{9}$/.test(t)) return `+91${t.slice(-10)}`;
    if (/^0\d{9,10}$/.test(t)) return t;                       // Indian landline with STD code
    if (/^\+91\d{10}$/.test(t)) return t;                      // landline written with +91
    if (/^\+[1-9]\d{7,14}$/.test(t)) return t;                 // other countries, as written
    return '';
};

const PHONE_TEXT = /(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}\b|\+91[\s-]?\d{2,4}[\s-]?\d{6,8}\b|\b0\d{2,4}[\s-]\d{6,8}\b/g;

export const extractContacts = (html: string, pageUrl: string) => {
    const $ = cheerio.load(html || '');
    const out = { name: '' as string, emails: new Set<string>(), phones: new Set<string>(), socials: new Set<string>(), addresses: new Set<string>(), links: [] as string[] };

    // structured data first (schema.org Organization / LocalBusiness)
    $('script[type="application/ld+json"]').each((_, el) => {
        let data: any;
        try { data = JSON.parse($(el).contents().text()); } catch { return; }
        const items: any[] = Array.isArray(data) ? data : Array.isArray(data?.['@graph']) ? data['@graph'] : [data];
        for (const it of items) {
            if (!it || typeof it !== 'object') continue;
            if (!out.name && typeof it.name === 'string' && /Organization|LocalBusiness|School|Store|Restaurant|Corporation|Hospital|Hotel/i.test(String(it['@type'] || ''))) out.name = it.name.trim();
            if (typeof it.email === 'string') out.emails.add(it.email.replace(/^mailto:/i, '').trim().toLowerCase());
            const tel = normalisePhone(String(it.telephone || ''));
            if (tel) out.phones.add(tel);
            const a = it.address;
            if (a && typeof a === 'object') {
                const line = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry?.name || a.addressCountry].filter(x => typeof x === 'string' && x.trim()).join(', ');
                if (line) out.addresses.add(line);
            } else if (typeof a === 'string' && a.trim()) out.addresses.add(a.trim());
            for (const s of Array.isArray(it.sameAs) ? it.sameAs : []) if (typeof s === 'string' && SOCIAL.test(s)) out.socials.add(s);
        }
    });

    $('a[href]').each((_, el) => {
        const href = String($(el).attr('href') || '').trim();
        if (/^mailto:/i.test(href)) {
            const e = decodeURIComponent(href.slice(7).split('?')[0]).trim().toLowerCase();
            if (e) out.emails.add(e);
        } else if (/^tel:/i.test(href)) {
            const p = normalisePhone(decodeURIComponent(href.slice(4)));
            if (p) out.phones.add(p);
        } else if (SOCIAL.test(href)) {
            out.socials.add(href.startsWith('//') ? `https:${href}` : href);
        } else {
            try { out.links.push(new URL(href, pageUrl).toString()); } catch { /* not an address */ }
        }
    });
    $('address').each((_, el) => { const t = $(el).text().replace(/\s+/g, ' ').trim(); if (t.length > 10 && t.length < 300) out.addresses.add(t); });

    $('script, style, noscript, svg').remove();
    // every tag becomes a space, so the text of two elements never runs together ("x@y.com" + "Local")
    const text = ($('body').html() || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/\s+/g, ' ');
    for (const m of text.match(EMAIL) || []) out.emails.add(m.toLowerCase());
    for (const m of text.match(PHONE_TEXT) || []) { const p = normalisePhone(m); if (p) out.phones.add(p); }
    if (!out.name) out.name = ($('meta[property="og:site_name"]').attr('content') || '').trim();

    const emails = [...new Set([...out.emails].map(e => e.replace(/^[^a-z0-9]+/i, '')))]
        .filter(e => /^[a-z0-9][^@\s]*@[^@\s]+\.[a-z]{2,24}$/i.test(e) && !NOT_EMAIL.test(e));
    return { name: out.name, emails, phones: [...out.phones], socials: [...out.socials], addresses: [...out.addresses], links: out.links, title: $('title').text().trim() };
};

const CONTACT_LINK = /contact|about|reach|support|enquiry|inquiry|location|address|sampark|connect/i;

/** The home page plus up to two contact/about pages of the same site. */
export const readSite = async (rawUrl: string, fetcher: Fetcher = defaultFetcher, maxPages = 3): Promise<SiteContacts> => {
    const result: SiteContacts = { site: '', name: null, emails: [], phones: [], socials: [], addresses: [], pagesRead: [], blockedByRobots: [], errors: [] };
    let start: URL;
    try { start = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`); } catch { result.errors.push('not a valid address'); return result; }
    result.site = start.origin;

    let rules: string[] = [];
    try {
        const robots = await fetcher(`${start.origin}/robots.txt`);
        if (/text\/plain/i.test(robots.type || 'text/plain')) rules = robotsRules(robots.body);
    } catch { /* no robots.txt: nothing is disallowed */ }

    const seen = new Map<string, Found>();
    const add = (list: Found[], value: string, page: string) => {
        const k = `${list === result.emails ? 'e' : list === result.phones ? 'p' : list === result.socials ? 's' : 'a'}:${value.toLowerCase()}`;
        if (!seen.has(k)) { const f = { value, page }; seen.set(k, f); list.push(f); }
    };

    const queue = [start.toString()];
    const visited = new Set<string>();
    while (queue.length && result.pagesRead.length < maxPages) {
        const url = queue.shift()!;
        const u = new URL(url);
        if (visited.has(u.pathname)) continue;
        visited.add(u.pathname);
        if (!robotsAllows(rules, u.pathname)) { result.blockedByRobots.push(url); continue; }
        try {
            const page = await fetcher(url);
            result.pagesRead.push(page.url);
            const c = extractContacts(page.body, page.url);
            if (!result.name && c.name) result.name = { value: c.name, page: page.url };
            c.emails.forEach(v => add(result.emails, v, page.url));
            c.phones.forEach(v => add(result.phones, v, page.url));
            c.socials.forEach(v => add(result.socials, v, page.url));
            c.addresses.forEach(v => add(result.addresses, v, page.url));
            if (result.pagesRead.length === 1) {
                const next = c.links
                    .filter(l => { try { const x = new URL(l); return x.hostname === u.hostname && CONTACT_LINK.test(x.pathname); } catch { return false; } })
                    .map(l => l.split('#')[0]);
                for (const l of [...new Set(next)].slice(0, 4)) queue.push(l);
            }
        } catch (e: any) {
            result.errors.push(`${url}: ${e?.message || 'could not be read'}`);
        }
    }
    return result;
};

// ── checks ───────────────────────────────────────────────────────────────────────────────────
const mxCache = new Map<string, boolean>();
/** True when the e-mail's domain has a mail server (MX). This does not prove the mailbox exists. */
export const emailDomainReceivesMail = async (email: string): Promise<boolean> => {
    const domain = String(email || '').split('@')[1]?.toLowerCase();
    if (!domain) return false;
    if (mxCache.has(domain)) return mxCache.get(domain)!;
    let ok = false;
    // a "null MX" (one record pointing at ".", RFC 7505) says the domain takes no mail
    try { ok = (await dns.resolveMx(domain)).some(m => m.exchange && m.exchange !== '.'); } catch { ok = false; }
    mxCache.set(domain, ok);
    return ok;
};

/** A short plain-text block of what a site publishes, for the chat. */
export const contactsAsText = (c: SiteContacts): string => {
    const line = (label: string, list: Found[]) => `${label}: ${list.length ? list.map(f => `${f.value} (on ${f.page})`).join('; ') : 'not found on the site'}`;
    return [
        `Site: ${c.site}`,
        `Name: ${c.name ? `${c.name.value} (on ${c.name.page})` : 'not found on the site'}`,
        line('Emails', c.emails),
        line('Phones', c.phones),
        line('Social pages', c.socials),
        line('Addresses', c.addresses),
        `Pages read: ${c.pagesRead.join(', ') || 'none'}`,
        c.blockedByRobots.length ? `Not read (the site's robots.txt asks us not to): ${c.blockedByRobots.join(', ')}` : '',
        c.errors.length ? `Could not read: ${c.errors.join('; ')}` : '',
    ].filter(Boolean).join('\n');
};
