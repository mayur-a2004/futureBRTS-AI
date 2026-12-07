// The official chapters of a board / medium / class / subject, from the server's curriculum master
// (the board's textbook on DIKSHA). Nothing is written here: when the server has no textbook the
// list is empty and `message` says why, so the screen can ask the user to type the chapter.
import { useEffect, useState } from 'react';

export interface OfficialChapter { chapter: string; topics: string[] }
export interface OfficialCurriculum {
    status: 'loading' | 'ok' | 'none' | 'error';
    chapters: OfficialChapter[];
    textbook: string;
    url: string;
    message: string;
}

const cache = new Map<string, OfficialCurriculum>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(f => f());
const EMPTY: OfficialCurriculum = { status: 'none', chapters: [], textbook: '', url: '', message: 'Choose the board, class and subject.' };

const load = async (key: string, board: string, medium: string, standard: string, subject: string) => {
    try {
        const token = localStorage.getItem('fbrts_token');
        const path = [board, medium || '-', standard, subject].map(encodeURIComponent).join('/');
        const res = await fetch(`/api/future-education/curriculum/${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const body = await res.json().catch(() => null);
        const c = body?.curriculum;
        if (res.ok && c?.chapters?.length) {
            cache.set(key, {
                status: 'ok',
                chapters: c.chapters.map((ch: any) => ({ chapter: `${ch.chapterNumber}. ${ch.title}`, topics: (ch.topics || []).map((t: any) => t.title) })),
                textbook: c.textbookName || '',
                url: c.sourceUrl || '',
                message: '',
            });
        } else {
            cache.set(key, { ...EMPTY, status: res.status >= 500 || !c ? 'error' : 'none', message: c?.message || body?.message || 'No official chapter list for this class yet.' });
        }
    } catch {
        cache.set(key, { ...EMPTY, status: 'error', message: 'The chapter list could not be loaded (network).' });
    }
    notify();
};

/** The official chapters (read once, then from memory). Call useCurriculumUpdates() in the component. */
export const officialChapters = (board: string, medium: string, standard: string, subject: string): OfficialCurriculum => {
    if (!board || !standard || !subject) return EMPTY;
    const key = [board, medium, standard, subject].map(s => String(s).toLowerCase().trim()).join('|');
    const hit = cache.get(key);
    if (hit) return hit;
    const pending: OfficialCurriculum = { ...EMPTY, status: 'loading', message: 'Loading the official chapters…' };
    cache.set(key, pending);
    load(key, board, medium, standard, subject);
    return pending;
};

/** Re-renders the component when a chapter list arrives. */
export const useCurriculumUpdates = () => {
    const [, force] = useState(0);
    useEffect(() => {
        const f = () => force(n => n + 1);
        listeners.add(f);
        return () => { listeners.delete(f); };
    }, []);
};
