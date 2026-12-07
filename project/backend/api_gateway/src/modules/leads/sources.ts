// Where leads come from — only open data that may be used:
//   OpenStreetMap (Overpass API)  businesses, schools, clinics … with the tags people mapped
//   web search (Brave / Tavily / SearXNG, the admin's keys)  sites that mention the category in the place
//   crt.sh (Certificate Transparency)  new websites whose name has the keyword (not yet in search engines)
// Each function returns raw candidates with the source they came from; nothing is guessed.

const UA = 'FutureBuilderAI-Leads/1.0 (+https://futurebrts.com; open data lead finder)';
const base = (name: string, def: string) => String(process.env[name] || def).replace(/\/$/, '');

/** The fixed list of kinds of places (OpenStreetMap tags). A free text is searched in names. */
export const CATEGORIES: Record<string, { label: string; tags: string[] }> = {
    school: { label: 'Schools', tags: ['amenity=school'] },
    college: { label: 'Colleges / universities', tags: ['amenity=college', 'amenity=university'] },
    coaching: { label: 'Coaching / tuition / training', tags: ['amenity=prep_school', 'office=educational_institution', 'amenity=training', 'amenity=language_school', 'amenity=music_school', 'amenity=driving_school'] },
    kindergarten: { label: 'Play schools / kindergartens', tags: ['amenity=kindergarten'] },
    hospital: { label: 'Hospitals', tags: ['amenity=hospital'] },
    clinic: { label: 'Clinics / doctors / dentists', tags: ['amenity=clinic', 'amenity=doctors', 'amenity=dentist'] },
    pharmacy: { label: 'Pharmacies / chemists', tags: ['amenity=pharmacy', 'shop=chemist'] },
    restaurant: { label: 'Restaurants / cafes', tags: ['amenity=restaurant', 'amenity=cafe', 'amenity=fast_food'] },
    hotel: { label: 'Hotels / guest houses', tags: ['tourism=hotel', 'tourism=guest_house', 'tourism=hostel'] },
    gym: { label: 'Gyms / fitness', tags: ['leisure=fitness_centre', 'leisure=sports_centre'] },
    salon: { label: 'Salons / beauty', tags: ['shop=hairdresser', 'shop=beauty'] },
    shop: { label: 'Shops (all kinds)', tags: ['shop'] },
    grocery: { label: 'Grocery / supermarkets', tags: ['shop=supermarket', 'shop=convenience', 'shop=grocery'] },
    electronics: { label: 'Electronics / mobile shops', tags: ['shop=electronics', 'shop=mobile_phone', 'shop=computer'] },
    clothes: { label: 'Clothes / textiles', tags: ['shop=clothes', 'shop=fabric', 'shop=tailor'] },
    hardware: { label: 'Hardware / building material', tags: ['shop=hardware', 'shop=doityourself', 'shop=trade'] },
    car: { label: 'Car / bike dealers and repair', tags: ['shop=car', 'shop=motorcycle', 'shop=car_repair', 'shop=car_parts'] },
    office: { label: 'Company offices', tags: ['office=company', 'office=it', 'office=consulting'] },
    ca: { label: 'Accountants / lawyers / tax', tags: ['office=accountant', 'office=lawyer', 'office=tax_advisor'] },
    estate: { label: 'Real estate agents', tags: ['office=estate_agent'] },
    factory: { label: 'Factories / industries', tags: ['man_made=works', 'industrial', 'craft'] },
    bank: { label: 'Banks', tags: ['amenity=bank'] },
};

export interface Candidate {
    name: string;
    category: string;
    address: string;
    lat?: number;
    lon?: number;
    phones: string[];
    emails: string[];
    website: string;
    socials: string[];
    source: string;      // "OpenStreetMap", "web search", "new website (crt.sh)"
    sourceUrl: string;   // the record / page it came from
}

const fetchJson = async (url: string, init: RequestInit = {}, ms = 60000): Promise<any> => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
        const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers || {}) }, signal: ctrl.signal });
        if (!res.ok) throw new Error(`answered ${res.status}`);
        return await res.json();
    } finally { clearTimeout(t); }
};

export interface Area { name: string; south: number; west: number; north: number; east: number }

/** The bounding box of a city / district / state (OpenStreetMap Nominatim). */
export const findArea = async (place: string): Promise<Area | null> => {
    const j = await fetchJson(`${base('NOMINATIM_BASE_URL', 'https://nominatim.openstreetmap.org')}/search?q=${encodeURIComponent(place)}&format=jsonv2&limit=1`, {}, 15000).catch(() => null);
    const r = Array.isArray(j) ? j[0] : null;
    if (!r?.boundingbox) return null;
    const [south, north, west, east] = r.boundingbox.map(Number);
    // a very large area (a whole state) is cut to its centre so one search stays within Overpass limits
    const maxSpan = 1.2;
    const cLat = (south + north) / 2;
    const cLon = (west + east) / 2;
    const half = (span: number) => Math.min(span, maxSpan) / 2;
    return {
        name: r.display_name,
        south: cLat - half(north - south), north: cLat + half(north - south),
        west: cLon - half(east - west), east: cLon + half(east - west),
    };
};

// only letters, digits, spaces and a few signs reach the Overpass name search (no regex or quote from the user)
const escapeOverpass = (s: string) => s.replace(/[^\p{L}\p{N} &'-]/gu, ' ').replace(/'/g, '.').replace(/\s+/g, ' ').trim();

const tagFilter = (tag: string) => {
    const [k, v] = tag.split('=');
    return v ? `["${k}"="${v}"]` : `["${k}"]`;
};

/** Places of a category (or whose name has the words) inside the area. */
export const overpassPlaces = async (area: Area, category: string, words: string, limit: number): Promise<Candidate[]> => {
    const bbox = `${area.south},${area.west},${area.north},${area.east}`;
    const cat = CATEGORIES[category];
    const parts: string[] = [];
    if (cat) for (const t of cat.tags) parts.push(`nwr${tagFilter(t)}["name"](${bbox});`);
    if (words.trim()) parts.push(`nwr["name"~"${escapeOverpass(words.trim())}",i](${bbox});`);
    if (!parts.length) return [];
    const q = `[out:json][timeout:90];(${parts.join('')});out center tags ${Math.max(1, Math.min(limit, 2000))};`;
    // the main public server is often busy; the other public instances answer the same query
    const servers = process.env.OVERPASS_BASE_URL
        ? [base('OVERPASS_BASE_URL', '')]
        : ['https://overpass-api.de', 'https://overpass.kumi.systems', 'https://overpass.private.coffee'];
    let j: any = null;
    let lastErr: any = null;
    // Overpass answers busy / too-many-requests with an XML page: wait and try again (two rounds)
    for (let round = 0; round < 2 && !j; round++) {
        if (round) await new Promise(r => setTimeout(r, Number(process.env.OVERPASS_RETRY_MS || 20000)));
        for (const srv of servers) {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 100000);
            try {
                const res = await fetch(`${srv}/api/interpreter`, {
                    method: 'POST', signal: ctrl.signal,
                    headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: `data=${encodeURIComponent(q)}`,
                });
                const text = await res.text();
                try { j = JSON.parse(text); } catch {
                    const why = text.match(/<strong[^>]*>\s*Error\s*<\/strong>:?\s*([^<]{0,160})/i)?.[1] || `answered ${res.status}`;
                    throw new Error(why.trim());
                }
                if (j?.remark && /runtime error|timed out|out of memory/i.test(j.remark)) { lastErr = new Error(j.remark); j = null; continue; }
                break;
            } catch (e) { lastErr = e; j = null; } finally { clearTimeout(t); }
        }
    }
    if (!j) throw new Error(`OpenStreetMap (Overpass) did not answer: ${lastErr?.message || 'no server'}`);
    const out: Candidate[] = [];
    for (const el of j?.elements || []) {
        const t = el.tags || {};
        if (!t.name) continue;
        const addr = [t['addr:housenumber'], t['addr:street'], t['addr:suburb'], t['addr:city'], t['addr:district'], t['addr:state'], t['addr:postcode']].filter(Boolean).join(', ') || t['addr:full'] || '';
        const split = (v?: string) => String(v || '').split(/[;,]/).map(x => x.trim()).filter(Boolean);
        out.push({
            name: t.name,
            category: cat ? cat.label : 'Name match',
            address: addr,
            lat: el.lat ?? el.center?.lat,
            lon: el.lon ?? el.center?.lon,
            phones: [...split(t.phone), ...split(t['contact:phone']), ...split(t['contact:mobile'])],
            emails: [...split(t.email), ...split(t['contact:email'])],
            website: t.website || t['contact:website'] || t.url || '',
            socials: [t['contact:facebook'], t['contact:instagram']].filter(Boolean),
            source: 'OpenStreetMap',
            sourceUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        });
    }
    return out;
};

/** Domains whose certificates name the keyword (new sites, often not yet in search engines). */
export const newSitesFromCertificates = async (keyword: string, limit = 30): Promise<string[]> => {
    const k = keyword.toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (k.length < 4) return [];
    const j = await fetchJson(`${base('CRTSH_BASE_URL', 'https://crt.sh')}/?q=${encodeURIComponent(`%${k}%`)}&output=json&exclude=expired`, {}, 45000).catch(() => null);
    if (!Array.isArray(j)) return [];
    const hosts = new Set<string>();
    for (const row of j) {
        for (const n of String(row.name_value || '').split('\n')) {
            const h = n.trim().toLowerCase().replace(/^\*\./, '');
            if (h.includes(k) && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) hosts.add(h.replace(/^www\./, ''));
        }
        if (hosts.size >= limit * 3) break;
    }
    return [...hosts].slice(0, limit);
};
