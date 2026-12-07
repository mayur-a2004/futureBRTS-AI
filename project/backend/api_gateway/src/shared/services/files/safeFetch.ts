// Reads a public web page that a user pasted, safely: only http(s), only public addresses (never this
// server, the local network or a cloud metadata address — checked again on every redirect), a size
// and time limit, and an honest client name (we never pose as a browser).

import dns from 'dns/promises';
import net from 'net';
import * as cheerio from 'cheerio';

const UA = 'FutureBuilderAI/1.0 (reads a page the user shared in the chat)';
const MAX_BYTES = 3 * 1024 * 1024;

const privateV4 = (ip: string) => {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
        || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
};
const privateV6 = (ip: string) => {
    const s = ip.toLowerCase();
    if (s.startsWith('::ffff:')) return privateV4(s.slice(7));
    return s === '::1' || s === '::' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe80');
};
export const isPublicAddress = (ip: string) => net.isIPv4(ip) ? !privateV4(ip) : net.isIPv6(ip) ? !privateV6(ip) : false;

export class UnsafeUrlError extends Error {}

const checkUrl = async (raw: string) => {
    let url: URL;
    try { url = new URL(raw); } catch { throw new UnsafeUrlError('not a valid address'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw new UnsafeUrlError('only http and https addresses are read');
    if (url.username || url.password) throw new UnsafeUrlError('addresses with a user name or password are not read');
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(a => a.address);
    if (!addrs.length || addrs.some(a => !isPublicAddress(a))) throw new UnsafeUrlError('this address is not a public website');
    return url;
};

/** The text of a public page (title, main heading, description, body text). */
export const fetchPublicPage = async (raw: string, maxChars = 8000) => {
    let url = await checkUrl(raw);
    for (let hop = 0; hop < 4; hop++) {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 10000);
        let res: Response;
        try {
            res = await fetch(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,text/plain;q=0.9,*/*;q=0.5' } });
        } finally { clearTimeout(t); }
        if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
            url = await checkUrl(new URL(res.headers.get('location')!, url).toString());
            continue;
        }
        if (!res.ok) throw new Error(`the site answered ${res.status}`);
        const type = res.headers.get('content-type') || '';
        if (!/text\/html|text\/plain|xhtml/.test(type)) throw new Error('the address is not a web page');
        const reader = res.body?.getReader();
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (reader) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.length;
            if (size > MAX_BYTES) { await reader.cancel(); break; }
            chunks.push(value);
        }
        const html = Buffer.concat(chunks.map(c => Buffer.from(c))).toString('utf8');
        const $ = cheerio.load(html);
        $('script, style, nav, footer, header, svg, noscript, iframe').remove();
        const text = $('body').text().replace(/\s+/g, ' ').trim();
        return {
            url: url.toString(),
            title: $('title').text().trim(),
            heading: $('h1').first().text().trim(),
            description: $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '',
            text: text.length > maxChars ? `${text.slice(0, maxChars)} … [cut]` : text,
        };
    }
    throw new Error('too many redirects');
};
