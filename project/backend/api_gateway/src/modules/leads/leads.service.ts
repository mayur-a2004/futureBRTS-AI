// The lead finder: open sources → the business's own website → checks → one merged list.
// Every phone, e-mail and social page keeps the page or record it was read on. A field that no source
// has stays empty. Personal data of private people is not collected: only what a business or
// institution publishes about itself (OpenStreetMap entries and its own website).

import { LeadSearch, Lead } from './leads.model';
import { CATEGORIES, Candidate, findArea, overpassPlaces, newSitesFromCertificates } from './sources';
import { readSite, normalisePhone, emailDomainReceivesMail } from '../../shared/services/leads/siteContacts';
import { fetchPublicPage } from '../../shared/services/files/safeFetch';
import { webTool } from '../../shared/services/chat/tools';

export const KEEP_DAYS = 30;
const MAX_SITES = 40;

type Found = { value: string; source: string; checked?: string };
interface Merged {
    name: string; category: string; address: string; lat?: number; lon?: number;
    phones: Found[]; emails: Found[]; socials: Found[];
    website: { value: string; source: string; alive: boolean | null };
    sources: Set<string>;
}

const hostOf = (u: string) => { try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const addFound = (list: Found[], value: string, source: string) => {
    const v = value.trim();
    if (v && !list.some(f => f.value.toLowerCase() === v.toLowerCase())) list.push({ value: v, source });
};

/** One list: the same business found twice (same site, same phone, or same name at the same spot) is one lead. */
export const mergeCandidates = (cands: Candidate[]): Merged[] => {
    const out: Merged[] = [];
    const byKey = new Map<string, Merged>();
    for (const c of cands) {
        const phones = c.phones.map(normalisePhone).filter(Boolean);
        const host = hostOf(c.website);
        const nameKey = `${c.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}@${c.lat !== undefined ? c.lat.toFixed(3) : ''},${c.lon !== undefined ? c.lon.toFixed(3) : ''}`;
        const keys = [host ? `h:${host}` : '', ...phones.map(p => `p:${p}`), c.name ? `n:${nameKey}` : ''].filter(Boolean);
        let m = keys.map(k => byKey.get(k)).find(Boolean);
        if (!m) {
            m = { name: c.name, category: c.category, address: c.address, lat: c.lat, lon: c.lon, phones: [], emails: [], socials: [], website: { value: '', source: '', alive: null }, sources: new Set() };
            out.push(m);
        }
        if (!m.name && c.name) m.name = c.name;
        if (!m.address && c.address) m.address = c.address;
        if (m.lat === undefined && c.lat !== undefined) { m.lat = c.lat; m.lon = c.lon; }
        phones.forEach(p => addFound(m!.phones, p, c.sourceUrl));
        c.emails.forEach(e => addFound(m!.emails, e.toLowerCase(), c.sourceUrl));
        c.socials.forEach(s => addFound(m!.socials, s, c.sourceUrl));
        // a map or social link written as "website" is a social page, not the business's own site
        if (c.website && /(google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|instagram\.com|facebook\.com|fb\.com|linkedin\.com|x\.com|twitter\.com|youtube\.com|wa\.me|zomato\.com|swiggy\.com|justdial\.com)/i.test(c.website)) addFound(m.socials, c.website, c.sourceUrl);
        else if (!m.website.value && c.website) m.website = { value: /^https?:\/\//i.test(c.website) ? c.website : `https://${c.website}`, source: c.sourceUrl, alive: null };
        m.sources.add(c.source);
        for (const k of keys) byKey.set(k, m);
    }
    return out;
};

const pool = async <T>(items: T[], n: number, fn: (t: T) => Promise<void>) => {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
};

const setProgress = (id: any, progress: string) => LeadSearch.updateOne({ _id: id }, { $set: { progress } }).catch(() => undefined);

export const runLeadSearch = async (searchId: string) => {
    const s: any = await LeadSearch.findById(searchId);
    if (!s || s.status !== 'QUEUED') return;
    s.status = 'RUNNING';
    await s.save();
    const used: { name: string; ok: boolean; note: string }[] = [];
    try {
        await setProgress(s._id, 'Finding the area on the map…');
        const area = await findArea(s.place);
        if (!area) throw new Error(`"${s.place}" was not found on OpenStreetMap`);
        s.areaName = area.name;

        const cands: Candidate[] = [];
        await setProgress(s._id, 'Reading OpenStreetMap…');
        try {
            const osm = await overpassPlaces(area, s.category, s.words, s.options.limit);
            cands.push(...osm);
            used.push({ name: 'OpenStreetMap', ok: true, note: `${osm.length} place(s)` });
        } catch (e: any) { used.push({ name: 'OpenStreetMap', ok: false, note: e?.message || 'did not answer' }); }

        const what = s.words || CATEGORIES[s.category]?.label || '';
        if (s.options.web && what) {
            await setProgress(s._id, 'Searching the web…');
            const r = await webTool(`${what} in ${s.place}`, 10, 0).catch(() => null);
            const engine = r?.data?.engine || 'basic';
            if (r?.ok && engine !== 'basic') {
                const urls = r.items.map((i: any) => i.url).filter((u: string) => /^https?:\/\//i.test(u) && !/(justdial|indiamart|sulekha|linkedin|facebook|instagram|youtube|wikipedia|google)\./i.test(u));
                for (const u of urls) cands.push({ name: '', category: CATEGORIES[s.category]?.label || 'Web result', address: '', phones: [], emails: [], website: new URL(u).origin, socials: [], source: 'web search', sourceUrl: u });
                used.push({ name: `web search (${engine})`, ok: true, note: `${urls.length} site(s)` });
            } else {
                used.push({ name: 'web search', ok: false, note: engine === 'basic' ? 'no Brave / Tavily / SearXNG search connected' : (r?.note || 'nothing found') });
            }
        }

        if (s.options.newSites && s.words) {
            await setProgress(s._id, 'Looking for new websites (certificate logs)…');
            const hosts = await newSitesFromCertificates(s.words.split(/\s+/)[0]).catch(() => []);
            const town = s.place.split(/[ ,]/)[0].toLowerCase();
            let kept = 0;
            await pool(hosts.slice(0, 20), 4, async (h) => {
                const page = await fetchPublicPage(`https://${h}`, 6000).catch(() => null);
                // a new site is kept only when its own page names the place
                if (page && `${page.title} ${page.text}`.toLowerCase().includes(town)) {
                    kept++;
                    cands.push({ name: page.title.slice(0, 120), category: 'New website', address: '', phones: [], emails: [], website: `https://${h}`, socials: [], source: 'new website (crt.sh)', sourceUrl: `https://crt.sh/?q=${h}` });
                }
            });
            used.push({ name: 'crt.sh new websites', ok: true, note: `${hosts.length} domain(s), ${kept} name ${s.place}` });
        }

        const merged = mergeCandidates(cands).slice(0, s.options.limit);

        await setProgress(s._id, 'Reading the businesses\' own websites…');
        const withSite = merged.filter(m => m.website.value).slice(0, MAX_SITES);
        let sitesRead = 0;
        await pool(withSite, 4, async (m) => {
            const site = await readSite(m.website.value, undefined, 3).catch(() => null);
            if (!site) return;
            m.website.alive = site.pagesRead.length > 0;
            if (!m.website.alive) return;
            sitesRead++;
            if (!m.name && site.name) m.name = site.name.value;
            site.phones.forEach(f => addFound(m.phones, f.value, f.page));
            site.emails.forEach(f => addFound(m.emails, f.value, f.page));
            site.socials.forEach(f => addFound(m.socials, f.value, f.page));
            if (!m.address && site.addresses[0]) m.address = site.addresses[0].value;
            m.sources.add('own website');
        });

        await setProgress(s._id, 'Checking e-mail domains…');
        await pool(merged.flatMap(m => m.emails), 8, async (f) => { f.checked = (await emailDomainReceivesMail(f.value)) ? 'domain receives mail' : 'domain has no mail server'; });

        const expiresAt = s.expiresAt;
        const docs = merged.filter(m => m.name || m.website.value).map(m => ({
            searchId: s._id, userId: s.userId, name: m.name, category: m.category, address: m.address, lat: m.lat, lon: m.lon,
            phones: m.phones, emails: m.emails, socials: m.socials, website: m.website,
            sources: [...m.sources], confidence: m.sources.size, expiresAt,
        }));
        if (docs.length) await Lead.insertMany(docs);
        s.counts = {
            found: docs.length,
            withPhone: docs.filter(d => d.phones.length).length,
            withEmail: docs.filter(d => d.emails.length).length,
            withWebsite: docs.filter(d => d.website.value).length,
            sitesRead,
        };
        s.sourcesUsed = used;
        s.status = 'DONE';
        s.progress = '';
        await s.save();
    } catch (e: any) {
        s.status = 'FAILED';
        s.error = e?.message || 'the search failed';
        s.sourcesUsed = used;
        s.progress = '';
        await s.save().catch(() => undefined);
    }
};

// one search at a time per server, in the order they were asked
const queue: string[] = [];
let busy = false;
export const enqueueLeadSearch = (id: string) => {
    queue.push(id);
    if (busy) return;
    busy = true;
    (async () => {
        while (queue.length) await runLeadSearch(queue.shift()!).catch(() => undefined);
        busy = false;
    })();
};

/** Searches left running when the server stopped are marked failed (they are not half-shown as done). */
export const failInterruptedSearches = () =>
    LeadSearch.updateMany({ status: { $in: ['QUEUED', 'RUNNING'] } }, { $set: { status: 'FAILED', error: 'The server restarted during the search. Please run it again.', progress: '' } }).catch(() => undefined);
