// Live data about the Earth, from the agencies that publish it (all free, no key):
//   disaster   USGS earthquakes (FDSN API) + NASA EONET open natural events (fires, storms, floods, volcanoes)
//   satellite  NASA GIBS / Worldview: the true-colour satellite picture of a place for a date
//   map        OpenStreetMap Nominatim: what and where a place is (address, type, coordinates)
//   gdelt      GDELT DOC API: world news articles in many languages (used when Google News has nothing)
// Every tool returns what the source really gave, with its link and date, or { ok: false, note }.
// The addresses can be pointed elsewhere (tests use a local stub) through *_BASE_URL variables.

import type { ToolResult, SourceItem } from './tools';

const UA = 'FutureBuilderAI/1.0 (+https://futurebrts.com; chat assistant reading public data APIs)';
const base = (name: string, def: string) => String(process.env[name] || def).replace(/\/$/, '');

const getJson = async (url: string, ms = 9000): Promise<any> => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
        const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: ctrl.signal });
        if (!res.ok) return null;
        const txt = await res.text();
        try { return JSON.parse(txt); } catch { return null; }
    } catch { return null; } finally { clearTimeout(t); }
};

const cache = new Map<string, { at: number; value: ToolResult }>();
const cached = async (key: string, ttl: number, fn: () => Promise<ToolResult>) => {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.value;
    const value = await fn();
    if (value.ok) cache.set(key, { at: Date.now(), value });
    return value;
};

export interface Place { name: string; lat: number; lon: number; country: string; admin: string }

/** The coordinates of a city / town / country (Open-Meteo geocoding, the same as the weather). */
export const geocode = async (place: string): Promise<Place | null> => {
    const p = String(place || '').trim();
    if (!p) return null;
    // Open-Meteo knows towns and cities by their bare name ("Kutch, Gujarat" → "Kutch")
    const g = await getJson(`${base('GEOCODE_BASE_URL', 'https://geocoding-api.open-meteo.com')}/v1/search?name=${encodeURIComponent(p.split(',')[0].trim())}&count=1&language=en`);
    const r = g?.results?.[0];
    if (r && typeof r.latitude === 'number') return { name: r.name, lat: r.latitude, lon: r.longitude, country: r.country || '', admin: r.admin1 || '' };
    // regions, districts, forests, deserts, parks (Kutch, Sundarbans …) are on OpenStreetMap
    const n = await nominatim(`search?q=${encodeURIComponent(p)}&format=jsonv2&limit=1&addressdetails=1`);
    const o = Array.isArray(n) ? n[0] : null;
    if (!o || !Number.isFinite(Number(o.lat))) return null;
    return { name: String(o.name || o.display_name || p).split(',')[0], lat: Number(o.lat), lon: Number(o.lon), country: o.address?.country || '', admin: o.address?.state || '' };
};

let lastNominatim = 0;
/** One Nominatim request; Nominatim asks for at most one request a second. */
const nominatim = async (pathAndQuery: string) => {
    const wait = 1100 - (Date.now() - lastNominatim);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastNominatim = Date.now();
    return getJson(`${base('NOMINATIM_BASE_URL', 'https://nominatim.openstreetmap.org')}/${pathAndQuery}`);
};

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
    const R = 6371;
    const dLat = (b.lat - a.lat) * Math.PI / 180;
    const dLon = (b.lon - a.lon) * Math.PI / 180;
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(x)));
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

// ── disasters ────────────────────────────────────────────────────────────────────────────────
const EONET_CATEGORY: [RegExp, string][] = [
    [/fire|aag|jungle/i, 'wildfires'],
    [/storm|cyclone|toofan|tufan|hurricane|typhoon/i, 'severeStorms'],
    [/flood|baadh|badh|baarh/i, 'floods'],
    [/volcano|jwalamukhi/i, 'volcanoes'],
];

/** Earthquakes of the last days (USGS) and open natural events (NASA EONET), near a place if given. */
export const disasterTool = async (question: string, place = '', days = 7): Promise<ToolResult> => {
    const q = String(question || '');
    const where = place ? await geocode(place) : null;
    if (place && !where) return { tool: 'disaster', ok: false, items: [], note: `place "${place}" not found` };
    const wantQuake = /quake|bhukamp|bhookamp|bhukump|seismic|tremor|richter/i.test(q) || !EONET_CATEGORY.some(([re]) => re.test(q));
    const category = EONET_CATEGORY.find(([re]) => re.test(q))?.[1] || '';
    return cached(`disaster:${wantQuake}:${category}:${where ? `${where.lat},${where.lon}` : 'world'}:${days}`, 10 * 60 * 1000, async () => {
        const items: SourceItem[] = [];
        const facts: string[] = [];
        const since = isoDay(new Date(Date.now() - days * 86400000));
        if (wantQuake) {
            const area = where ? `&latitude=${where.lat}&longitude=${where.lon}&maxradiuskm=1000&minmagnitude=2.5` : '&minmagnitude=4.5';
            const j = await getJson(`${base('USGS_BASE_URL', 'https://earthquake.usgs.gov')}/fdsnws/event/1/query?format=geojson&starttime=${since}&orderby=time&limit=12${area}`);
            for (const f of (j?.features || []).slice(0, 12)) {
                const p = f.properties || {};
                const [lon, lat, depth] = f.geometry?.coordinates || [];
                const when = new Date(p.time).toISOString();
                const dist = where && typeof lat === 'number' ? `, ${km(where, { lat, lon })} km from ${where.name}` : '';
                items.push({ title: `M${p.mag} earthquake — ${p.place}`, url: p.url, source: 'USGS', date: when, text: `Magnitude ${p.mag}, depth ${depth} km${dist}${p.tsunami ? ', tsunami alert issued' : ''}.` });
            }
            facts.push(j ? `USGS earthquakes since ${since}${where ? ` within 1000 km of ${where.name}` : ' (magnitude 4.5+ worldwide)'}: ${(j.features || []).length}` : 'USGS did not answer');
        }
        if (category || !wantQuake) {
            const j = await getJson(`${base('EONET_BASE_URL', 'https://eonet.gsfc.nasa.gov')}/api/v3/events?status=open&days=${Math.max(days, 30)}&limit=40${category ? `&category=${category}` : ''}`);
            let events = (j?.events || []).map((e: any) => {
                const g = (e.geometry || [])[e.geometry?.length - 1] || {};
                const c = Array.isArray(g.coordinates) && typeof g.coordinates[0] === 'number' ? { lon: g.coordinates[0], lat: g.coordinates[1] } : null;
                return { e, g, c };
            });
            if (where) events = events.filter((x: any) => x.c && km(where, x.c) <= 1500);
            for (const { e, g, c } of events.slice(0, 10)) {
                items.push({
                    title: `${e.title} (${(e.categories || []).map((x: any) => x.title).join(', ')})`,
                    url: e.sources?.[0]?.url || e.link, source: 'NASA EONET', date: g.date || '',
                    text: `${c ? `at ${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}${where ? `, ${km(where, c)} km from ${where.name}` : ''}` : ''}${g.magnitudeValue ? `; ${g.magnitudeValue} ${g.magnitudeUnit || ''}` : ''}`.trim(),
                });
            }
            facts.push(j ? `NASA EONET open ${category || 'natural'} events${where ? ` within 1500 km of ${where.name}` : ''}: ${events.length}` : 'NASA EONET did not answer');
        }
        if (!items.length) {
            const answered = !facts.some(f => /did not answer/.test(f));
            return { tool: 'disaster', ok: answered, items: [], facts: facts.join('\n'), note: answered ? 'no event found in this period and area' : 'the disaster services did not answer' };
        }
        return { tool: 'disaster', ok: true, items, facts: facts.join('\n'), data: { place: where } };
    });
};

// ── satellite picture ────────────────────────────────────────────────────────────────────────
/** The NASA true-colour satellite picture of a place (yesterday by default; today's is still being made). */
export const satelliteTool = async (place: string, date = ''): Promise<ToolResult> => {
    const where = await geocode(place);
    if (!where) return { tool: 'satellite', ok: false, items: [], note: place ? `place "${place}" not found` : 'no place given' };
    const asked = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
    // yesterday first (today's passes are still being processed), then the day before
    const days = asked ? [asked] : [1, 2, 3].map(n => isoDay(new Date(Date.now() - n * 86400000)));
    const span = 1.0; // about 110 km on each side
    const [s, w, n, e] = [where.lat - span, where.lon - span, where.lat + span, where.lon + span].map(v => Number(v.toFixed(4)));
    // satellites still sending pictures come first; a satellite with no data for that day gives a black picture
    const layers = [
        ['VIIRS_NOAA21_CorrectedReflectance_TrueColor', 'NOAA-21 VIIRS'],
        ['VIIRS_NOAA20_CorrectedReflectance_TrueColor', 'NOAA-20 VIIRS'],
        ['VIIRS_SNPP_CorrectedReflectance_TrueColor', 'Suomi NPP VIIRS'],
        ['MODIS_Aqua_CorrectedReflectance_TrueColor', 'Aqua MODIS'],
    ];
    const snapshot = (layer: string, day: string) => `${base('GIBS_SNAPSHOT_URL', 'https://wvs.earthdata.nasa.gov')}/api/v1/snapshot?REQUEST=GetSnapshot&TIME=${day}&BBOX=${s},${w},${n},${e}&CRS=EPSG:4326&LAYERS=${layer}&WRAP=day&FORMAT=image/jpeg&WIDTH=1024&HEIGHT=1024`;
    // the picture is checked: a black (empty) picture is tiny, a real one is tens of kilobytes
    const realPicture = async (url: string): Promise<boolean> => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 20000);
        try {
            const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
            if (!res.ok || !/^image\//.test(res.headers.get('content-type') || '')) return false;
            const size = (await res.arrayBuffer()).byteLength;
            return size >= Number(process.env.GIBS_MIN_BYTES || 12000);
        } catch { return false; } finally { clearTimeout(t); }
    };
    let found: { image: string; layer: string; label: string; day: string } | null = null;
    for (const day of days) {
        for (const [layer, label] of layers) {
            const image = snapshot(layer, day);
            if (await realPicture(image)) { found = { image, layer, label, day }; break; }
        }
        if (found) break;
    }
    if (!found) return { tool: 'satellite', ok: false, items: [], note: 'NASA has no satellite picture of this place for these days' };
    const { image, layer, day } = found;
    const viewer = `https://worldview.earthdata.nasa.gov/?v=${w},${s},${e},${n}&t=${day}-T00%3A00%3A00Z&l=${layer},Coastlines_15m`;
    const label = [where.name, where.admin, where.country].filter(Boolean).join(', ');
    return {
        tool: 'satellite', ok: true,
        items: [
            { title: `Satellite picture — ${label}, ${day} (NASA ${found.label}, true colour)`, url: image, source: 'NASA GIBS', date: day, text: `Area about 220 × 220 km around ${label}. Clouds, smoke and floods are visible; houses and roads are too small at this scale.` },
            { title: `Open in NASA Worldview (zoom, other days and layers)`, url: viewer, source: 'NASA Worldview', date: day },
        ],
        facts: `Satellite picture of ${label} on ${day}: ${image}`,
        data: { place: where, day, image, viewer },
    };
};

// ── map / place ──────────────────────────────────────────────────────────────────────────────
/** What and where a place is (OpenStreetMap). "Rann Utsav Dhordo" not found → "Utsav Dhordo" → "Dhordo". */
export const mapTool = async (query: string): Promise<ToolResult> => {
    const q = String(query || '').trim();
    if (!q) return { tool: 'map', ok: false, items: [], note: 'no place given' };
    return cached(`map:${q.toLowerCase()}`, 24 * 3600 * 1000, async () => {
        const words = q.split(/\s+/);
        let j: any = null;
        let asked = q;
        for (let k = 0; k < Math.min(words.length, 3); k++) {
            asked = words.slice(k).join(' ');
            j = await nominatim(`search?q=${encodeURIComponent(asked)}&format=jsonv2&limit=5&addressdetails=1&extratags=1`);
            if (!Array.isArray(j) || j.length) break;
        }
        if (!Array.isArray(j)) return { tool: 'map', ok: false, items: [], note: 'OpenStreetMap did not answer' };
        if (!j.length) return { tool: 'map', ok: true, items: [], note: `"${q}" is not on OpenStreetMap` };
        const items: SourceItem[] = j.map((r: any) => ({
            title: asked === q ? r.display_name : `${r.display_name} (found as "${asked}")`,
            url: `https://www.openstreetmap.org/${r.osm_type}/${r.osm_id}`,
            source: 'OpenStreetMap',
            text: [`type: ${r.category}/${r.type}`, `coordinates: ${Number(r.lat).toFixed(5)}, ${Number(r.lon).toFixed(5)}`,
                r.extratags?.phone ? `phone: ${r.extratags.phone}` : '', r.extratags?.website ? `website: ${r.extratags.website}` : '',
                r.extratags?.opening_hours ? `hours: ${r.extratags.opening_hours}` : ''].filter(Boolean).join('; '),
        }));
        return { tool: 'map', ok: true, items };
    });
};

// ── GDELT world news ─────────────────────────────────────────────────────────────────────────
let lastGdelt = 0;
export const gdeltTool = async (query: string, max = 8, days = 3): Promise<ToolResult> => {
    const q = String(query || '').trim();
    if (!q) return { tool: 'gdelt', ok: false, items: [], note: 'no query' };
    return cached(`gdelt:${q.toLowerCase()}:${days}`, 15 * 60 * 1000, async () => {
        // GDELT asks for at most one request every 5 seconds
        const wait = 5200 - (Date.now() - lastGdelt);
        if (wait > 0) await new Promise(r => setTimeout(r, wait));
        lastGdelt = Date.now();
        const j = await getJson(`${base('GDELT_BASE_URL', 'https://api.gdeltproject.org')}/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&format=json&maxrecords=${max}&timespan=${days}d&sort=datedesc`, 12000);
        const arts = Array.isArray(j?.articles) ? j.articles : [];
        if (!j) return { tool: 'gdelt', ok: false, items: [], note: 'GDELT did not answer' };
        if (!arts.length) return { tool: 'gdelt', ok: false, items: [], note: 'GDELT found no article' };
        const date = (s: string) => /^\d{8}T\d{6}Z$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:00Z` : s;
        return {
            tool: 'gdelt', ok: true,
            items: arts.slice(0, max).map((a: any) => ({ title: a.title, url: a.url, source: a.domain, date: date(String(a.seendate || '')), text: `${a.language || ''}${a.sourcecountry ? `, ${a.sourcecountry}` : ''}` })),
        };
    });
};
