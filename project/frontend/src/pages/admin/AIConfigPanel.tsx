import { useState, useEffect, useCallback } from 'react';
import {
    Cpu, Zap, Shield, Settings, RefreshCcw, Activity, Key, CheckCircle2, AlertCircle, Loader2,
    ToggleLeft, ToggleRight, ExternalLink, ChevronDown, Layers, Bot, Trash2, PlayCircle, Star, Globe, ThumbsDown,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useI18n } from '@/i18n';

// ── AI engine of the platform ────────────────────────────────────────────────────
// Everything on this page is read from the server and written to the server. The AI uses exactly
// what is shown here: a key saved here wins over the .env, a provider switched OFF is never called,
// the "live" provider is tried first. A key is never sent back to the browser: only where it comes
// from and its last four characters.

type Source = 'admin' | 'env' | 'none' | 'unreadable';
interface ProviderRow {
    provider: string; label: string; source: Source; hasKey: boolean; last4: string;
    active: boolean; live: boolean; usable: boolean;
}
interface Overview {
    providers: ProviderRow[];
    failoverOrder: string[];
    aiMode: boolean;
    timeoutMs: number;
    liveProvider: string;
    canSaveKeys: boolean;
    nvidiaModels: Record<string, { primary: string; secondary: string; pool: string[] }>;
    nvidiaInUse?: { using: string; retired: { model: string; status: number }[] };
    nvidiaCatalogue?: string[];
}

// models offered in the lists (the one the server uses now is always added to the list)
const NVIDIA_MODEL_OPTIONS: Record<string, string[]> = {
    chat: ['deepseek-ai/deepseek-v4-flash', 'nvidia/llama-3.3-nemotron-super-49b-v1', 'meta/llama-3.2-3b-instruct', 'google/gemma-3n-e4b-it', 'meta/llama-3.3-70b-instruct'],
    code: ['qwen/qwen3.5-122b-a10b', 'nvidia/nemotron-3-super-120b-a12b', 'meta/llama-3.3-70b-instruct', 'google/gemma-4-31b-it', 'deepseek-ai/deepseek-v4-flash'],
    vision: ['meta/llama-3.2-11b-vision-instruct', 'minimax/minimax-m3', 'google/gemma-3n-e4b-it'],
    logic: ['nvidia/llama-3.3-nemotron-super-49b-v1', 'meta/llama-3.3-70b-instruct', 'qwen/qwen3.5-122b-a10b', 'google/gemma-4-31b-it'],
};

const TASK_LABELS: Record<string, { label: string; desc: string }> = {
    chat: { label: 'Student Chat & Quiz', desc: 'Minerva chat, quiz battle, real-time Q&A' },
    code: { label: 'Code Builder & Roadmap', desc: 'Project builder, syllabus parser, roadmap generation' },
    vision: { label: 'Virtual Lab Vision', desc: 'Diagram analysis, image understanding, lab AI' },
    logic: { label: 'Heavy Logic & Analytics', desc: 'Complex reasoning, analytics, exam generation' },
};

const KEY_LINKS: Record<string, string> = {
    NVIDIA: 'https://build.nvidia.com',
    GROQ: 'https://console.groq.com/keys',
    GEMINI: 'https://aistudio.google.com/app/apikey',
    OPENROUTER: 'https://openrouter.ai/keys',
    OPENAI: 'https://platform.openai.com/api-keys',
    ANTHROPIC: 'https://console.anthropic.com/settings/keys',
};

const ICONS: Record<string, any> = { NVIDIA: Bot, GROQ: Zap, OPENAI: Cpu, ANTHROPIC: Bot, GEMINI: Cpu, OPENROUTER: Settings, BLUESMINDS: Cpu };

/** One call to the admin API: throws the server's own message when it says no. */
const adminCall = async (method: 'GET' | 'POST' | 'DELETE', path: string, body?: any) => {
    const token = localStorage.getItem('fbrts_token') || '';
    const res = await fetch(`/api/admin${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    let data: any = null;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok || !data?.success) {
        throw new Error(data?.message || data?.error || `The server answered ${res.status}.`);
    }
    return data;
};

interface LiveSource { name: string; secret: boolean; source: Source; connected: boolean; shown: string }
interface LiveSources { sources: LiveSource[]; webSearch: 'brave' | 'tavily' | 'searxng' | 'basic'; canSaveKeys: boolean }

const LIVE_SOURCE_INFO: Record<string, { label: string; help: string; link?: string; placeholder: string }> = {
    BRAVE_SEARCH_API_KEY: {
        label: 'Brave Search API key',
        help: 'Full web search for the chat (free plan: 2,000 searches a month).',
        link: 'https://brave.com/search/api/',
        placeholder: 'Paste the Brave Search key',
    },
    TAVILY_API_KEY: {
        label: 'Tavily API key',
        help: 'The second web search engine: used when Brave is not set or its month is used up (free plan: 1,000 searches a month).',
        link: 'https://tavily.com/',
        placeholder: 'Paste the Tavily key',
    },
    SEARXNG_URL: {
        label: 'SearXNG address',
        help: 'Your own free search server (used when there is no Brave key). Its settings.yml must allow format json.',
        link: 'https://docs.searxng.org/admin/installation.html',
        placeholder: 'https://search.example.org',
    },
};

/** The live web search sources of the chat: saved through the settings API, tested for real. */
function LiveSourcesCard() {
    const [info, setInfo] = useState<LiveSources | null>(null);
    const [error, setError] = useState('');
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState('');
    const [results, setResults] = useState<Record<string, { ok: boolean; message: string }>>({});

    const load = useCallback(async () => {
        try { setInfo(await adminCall('GET', '/ai/sources') as LiveSources); setError(''); }
        catch (e: any) { setError(e?.message || 'The search sources could not be read.'); }
    }, []);
    useEffect(() => { void load(); }, [load]);

    const save = async (name: string, value: string, okMessage: string) => {
        setBusy(`save-${name}`);
        try {
            await adminCall('POST', '/settings', { key: name, value });
            toast.success(okMessage);
            setDrafts((d) => ({ ...d, [name]: '' }));
            setResults((r) => ({ ...r, [name]: undefined as any }));
            await load();
        } catch (e: any) { toast.error(e?.message || 'Not saved.'); }
        finally { setBusy(''); }
    };

    const test = async (name: string) => {
        setBusy(`test-${name}`);
        try {
            const r = await adminCall('POST', '/ai/sources/test', { name });
            setResults((prev) => ({ ...prev, [name]: { ok: Boolean(r.ok), message: r.message } }));
        } catch (e: any) {
            setResults((prev) => ({ ...prev, [name]: { ok: false, message: e?.message || 'The test could not run.' } }));
        } finally { setBusy(''); }
    };

    const modeText = info?.webSearch === 'brave' ? 'Full web search through Brave'
        : info?.webSearch === 'tavily' ? 'Full web search through Tavily'
        : info?.webSearch === 'searxng' ? 'Full web search through SearXNG'
        : 'Basic: news headlines and DuckDuckGo instant answers only (add a Brave key or a SearXNG address for full web search)';

    return (
        <div data-testid="ai-live-sources" className="p-6 rounded-[28px] border border-sky-500/20 bg-sky-950/10 space-y-4">
            <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center flex-shrink-0">
                    <Globe className="text-sky-400" size={20} />
                </div>
                <div className="min-w-0">
                    <h3 className="text-sm font-black text-white tracking-widest uppercase">Live web search of the chat</h3>
                    <p data-testid="ai-live-sources-mode" className={`text-[11px] mt-0.5 ${info?.webSearch === 'basic' ? 'text-amber-300' : 'text-emerald-400'}`}>{info ? modeText : '—'}</p>
                    <p className="text-[10px] text-gray-500 mt-1">News, share prices, exchange rates, weather and Wikipedia are free and need no key.</p>
                </div>
            </div>
            {error && <p className="text-rose-400 text-xs">{error}</p>}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(info?.sources || []).map((src) => {
                    const meta = LIVE_SOURCE_INFO[src.name] || { label: src.name, help: '', placeholder: '' };
                    const draft = drafts[src.name] || '';
                    const result = results[src.name];
                    const where = src.source === 'admin' ? `Saved in this panel ${src.shown}`
                        : src.source === 'env' ? `From the server .env ${src.shown}`
                        : src.source === 'unreadable' ? 'Saved but cannot be opened (the server key changed). Save it again.'
                        : 'Not set';
                    return (
                        <div key={src.name} data-testid={`ai-source-${src.name}`} className="p-4 rounded-2xl bg-black/30 border border-white/5">
                            <h4 className="text-white font-black text-sm">{meta.label}</h4>
                            <p className="text-gray-500 text-[10px] mt-0.5">{meta.help}</p>
                            <p data-testid={`ai-source-${src.name}-state`} className={`text-[11px] mt-2 ${src.connected ? 'text-emerald-400' : 'text-gray-400'}`}>{where}</p>
                            <div className="flex gap-2 mt-2">
                                <input
                                    data-testid={`ai-source-${src.name}-input`}
                                    type={src.secret ? 'password' : 'url'}
                                    autoComplete="off"
                                    value={draft}
                                    onChange={(e) => setDrafts((d) => ({ ...d, [src.name]: e.target.value }))}
                                    placeholder={meta.placeholder}
                                    className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono text-sky-300 outline-none focus:border-sky-500/50"
                                />
                                <button
                                    data-testid={`ai-source-${src.name}-save`}
                                    onClick={() => void save(src.name, draft.trim(), `${meta.label} saved. The chat uses it within a minute.`)}
                                    disabled={!draft.trim() || !!busy || (src.secret && !info?.canSaveKeys)}
                                    className="px-3 py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-[11px] font-black uppercase rounded-xl"
                                >
                                    {busy === `save-${src.name}` ? <Loader2 size={14} className="animate-spin" /> : 'Save'}
                                </button>
                            </div>
                            <div className="flex flex-wrap gap-2 mt-3">
                                <button data-testid={`ai-source-${src.name}-test`} onClick={() => void test(src.name)} disabled={!src.connected || !!busy}
                                    className="px-3 py-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-gray-300 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                                    {busy === `test-${src.name}` ? <Loader2 size={12} className="animate-spin" /> : <PlayCircle size={12} />} Test
                                </button>
                                {(src.source === 'admin' || src.source === 'unreadable') && (
                                    <button data-testid={`ai-source-${src.name}-remove`} onClick={() => void save(src.name, '', `${meta.label} removed from this panel.`)} disabled={!!busy}
                                        className="px-3 py-1.5 bg-white/5 hover:bg-rose-500/10 disabled:opacity-40 border border-white/10 text-rose-400 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                                        <Trash2 size={12} /> Remove
                                    </button>
                                )}
                                {meta.link && (
                                    <a href={meta.link} target="_blank" rel="noreferrer"
                                        className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                                        <ExternalLink size={12} /> {src.secret ? 'Get key' : 'How to set up'}
                                    </a>
                                )}
                            </div>
                            {result && (
                                <p data-testid={`ai-source-${src.name}-test-result`} className={`mt-2 text-[11px] ${result.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                                    {result.ok ? <CheckCircle2 size={11} className="inline mr-1" /> : <AlertCircle size={11} className="inline mr-1" />}{result.message}
                                </p>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

interface BookRow {
    id: string; title: string; board: string; classLevel: string; subject: string; language: string;
    chapterNumber?: number; chapterName?: string; firstPage: number; sourceUrl: string; pageCount: number; createdAt: string;
}
const EMPTY_BOOK = { title: '', board: '', classLevel: '', subject: '', language: '', chapterNumber: '', chapterName: '', firstPage: '', sourceUrl: '' };
const BOOK_FIELDS: { key: keyof typeof EMPTY_BOOK; label: string; placeholder: string; required?: boolean }[] = [
    { key: 'title', label: 'Book title', placeholder: 'As printed on the book', required: true },
    { key: 'board', label: 'Board', placeholder: 'NCERT, GSEB, …', required: true },
    { key: 'classLevel', label: 'Class', placeholder: '1 – 12', required: true },
    { key: 'subject', label: 'Subject', placeholder: 'Science, Maths, …', required: true },
    { key: 'language', label: 'Medium', placeholder: 'English, Hindi, Gujarati, …', required: true },
    { key: 'chapterNumber', label: 'Chapter no. (one chapter)', placeholder: 'Leave empty for a whole book' },
    { key: 'chapterName', label: 'Chapter name', placeholder: 'Leave empty for a whole book' },
    { key: 'firstPage', label: 'Book page of the PDF\'s first page', placeholder: 'Empty = 1' },
    { key: 'sourceUrl', label: 'Official address (https)', placeholder: 'The page or PDF on ncert.nic.in / the board site', required: true },
];

/** Official textbooks Minerva teaches from: the admin uploads the PDF from the official site. */
function TextbooksCard() {
    const [books, setBooks] = useState<BookRow[] | null>(null);
    const [error, setError] = useState('');
    const [form, setForm] = useState({ ...EMPTY_BOOK });
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState('');
    const [fileKey, setFileKey] = useState(0);

    const load = useCallback(async () => {
        try { setBooks((await adminCall('GET', '/ai/textbooks')).books); setError(''); }
        catch (e: any) { setError(e?.message || 'The textbooks could not be read.'); }
    }, []);
    useEffect(() => { void load(); }, [load]);

    const ready = Boolean(file) && BOOK_FIELDS.every((f) => !f.required || form[f.key].trim());

    const upload = async () => {
        if (!file) return;
        setBusy('upload');
        try {
            const body = new FormData();
            for (const f of BOOK_FIELDS) if (form[f.key].trim()) body.append(f.key, form[f.key].trim());
            body.append('file', file);
            const res = await fetch('/api/admin/ai/textbooks', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('fbrts_token') || ''}` }, body });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data?.success) throw new Error(data?.message || `The server answered ${res.status}.`);
            toast.success(`Saved: ${data.book.pageCount} pages with text${data.book.skippedPages ? `, ${data.book.skippedPages} pages without readable text left out` : ''}.`);
            setForm((f) => ({ ...EMPTY_BOOK, title: f.title, board: f.board, classLevel: f.classLevel, subject: f.subject, language: f.language, sourceUrl: '' }));
            setFile(null);
            setFileKey((k) => k + 1);
            await load();
        } catch (e: any) { toast.error(e?.message || 'Not saved.'); }
        finally { setBusy(''); }
    };

    const remove = async (b: BookRow) => {
        if (!window.confirm(`Remove "${b.title}"${b.chapterNumber !== undefined ? ` chapter ${b.chapterNumber}` : ''}? Minerva will stop using it.`)) return;
        setBusy(`del-${b.id}`);
        try { await adminCall('DELETE', `/ai/textbooks/${b.id}`); toast.success('Removed.'); await load(); }
        catch (e: any) { toast.error(e?.message || 'Not removed.'); }
        finally { setBusy(''); }
    };

    return (
        <div data-testid="ai-textbooks" className="p-6 rounded-[28px] border border-amber-500/20 bg-amber-950/10 space-y-4">
            <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center flex-shrink-0">
                    <Layers className="text-amber-400" size={20} />
                </div>
                <div className="min-w-0">
                    <h3 className="text-sm font-black text-white tracking-widest uppercase">Official textbooks for Minerva</h3>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                        Upload the PDF from the official site (NCERT: ncert.nic.in/textbook.php, or your board). Minerva then teaches from the matching pages and names the book, chapter and page.
                        A scanned PDF has no text to read and is refused.
                    </p>
                </div>
            </div>
            {error && <p className="text-rose-400 text-xs">{error}</p>}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {BOOK_FIELDS.map((f) => (
                    <label key={f.key} className={`block ${f.key === 'sourceUrl' ? 'md:col-span-3' : ''}`}>
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{f.label}{f.required ? ' *' : ''}</span>
                        <input
                            data-testid={`ai-textbook-${f.key}`}
                            value={form[f.key]}
                            onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                            placeholder={f.placeholder}
                            className="mt-1 w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-amber-100 outline-none focus:border-amber-500/50"
                        />
                    </label>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <input key={fileKey} data-testid="ai-textbook-file" type="file" accept="application/pdf,.pdf"
                    onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs text-gray-400" />
                <button data-testid="ai-textbook-upload" onClick={() => void upload()} disabled={!ready || !!busy}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-[11px] font-black uppercase rounded-xl flex items-center gap-1">
                    {busy === 'upload' ? <Loader2 size={14} className="animate-spin" /> : null} Upload
                </button>
            </div>
            <div className="space-y-2">
                {books && books.length === 0 && <p className="text-xs text-gray-500">No textbook uploaded yet. Minerva answers from its own knowledge until one is added.</p>}
                {(books || []).map((b) => (
                    <div key={b.id} data-testid="ai-textbook-row" className="flex items-center gap-3 p-3 rounded-xl bg-black/30 border border-white/5">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm text-white font-bold truncate">
                                {b.title} — {b.board} Class {b.classLevel} {b.subject}
                                {b.chapterNumber !== undefined && b.chapterNumber !== null ? `, Chapter ${b.chapterNumber}${b.chapterName ? ` (${b.chapterName})` : ''}` : ''}
                            </p>
                            <p className="text-[10px] text-gray-500 truncate">
                                {b.language} · {b.pageCount} pages · from page {b.firstPage} · <a href={b.sourceUrl} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">{b.sourceUrl}</a>
                            </p>
                        </div>
                        <button onClick={() => void remove(b)} disabled={!!busy}
                            className="px-3 py-1.5 bg-white/5 hover:bg-rose-500/10 disabled:opacity-40 border border-white/10 text-rose-400 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                            {busy === `del-${b.id}` ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Remove
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
}

interface FeedbackRow {
    id: string; type: 'up' | 'down'; surface: string; question: string; answer: string; reason: string;
    status: 'NEW' | 'REVIEWED' | 'ADDED_TO_EVAL'; reviewNote: string; at: string;
}
interface FeedbackList {
    summary: { up: number; down: number; downNew: number; downReviewed: number; downAddedToEval: number };
    items: FeedbackRow[];
}

/** The 👎 answers users gave, for the team to review; confirmed ones go into the chat evaluation. */
function FeedbackInbox() {
    const [status, setStatus] = useState<'NEW' | 'REVIEWED' | 'ADDED_TO_EVAL'>('NEW');
    const [list, setList] = useState<FeedbackList | null>(null);
    const [error, setError] = useState('');
    const [open, setOpen] = useState<string>('');
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState('');

    const load = useCallback(async () => {
        try { setList(await adminCall('GET', `/ai/feedback?type=down&status=${status}`) as FeedbackList); setError(''); }
        catch (e: any) { setError(e?.message || 'The ratings could not be read.'); }
    }, [status]);
    useEffect(() => { void load(); }, [load]);

    const review = async (row: FeedbackRow, next: FeedbackRow['status']) => {
        setBusy(row.id);
        try {
            await adminCall('POST', `/ai/feedback/${row.id}`, { status: next, note: notes[row.id] ?? row.reviewNote });
            toast.success(next === 'ADDED_TO_EVAL' ? 'Marked for the chat evaluation.' : next === 'REVIEWED' ? 'Marked as reviewed.' : 'Moved back to new.');
            await load();
        } catch (e: any) { toast.error(e?.message || 'Not saved.'); }
        finally { setBusy(''); }
    };

    const s = list?.summary;
    return (
        <div data-testid="ai-feedback-inbox" className="p-6 rounded-[28px] border border-rose-500/20 bg-rose-950/10 space-y-4">
            <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center flex-shrink-0">
                        <ThumbsDown className="text-rose-400" size={20} />
                    </div>
                    <div>
                        <h3 className="text-sm font-black text-white tracking-widest uppercase">Answers users marked 👎</h3>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                            {s ? `👍 ${s.up} · 👎 ${s.down} (new ${s.downNew}, reviewed ${s.downReviewed}, in evaluation ${s.downAddedToEval})` : '—'}
                        </p>
                        <p className="text-[10px] text-gray-500 mt-1">Find what went wrong, fix it, and mark it "Add to evaluation" so the same mistake is tested before every release.</p>
                    </div>
                </div>
                <div className="flex gap-1">
                    {(['NEW', 'REVIEWED', 'ADDED_TO_EVAL'] as const).map((st) => (
                        <button key={st} data-testid={`ai-feedback-tab-${st}`} onClick={() => setStatus(st)}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase border ${status === st ? 'bg-rose-500/20 border-rose-500/40 text-rose-200' : 'bg-white/5 border-white/10 text-gray-400'}`}>
                            {st === 'NEW' ? 'New' : st === 'REVIEWED' ? 'Reviewed' : 'In evaluation'}
                        </button>
                    ))}
                </div>
            </div>
            {error && <p className="text-rose-400 text-xs">{error}</p>}
            {list && list.items.length === 0 && <p data-testid="ai-feedback-empty" className="text-gray-500 text-xs">Nothing here.</p>}
            <div className="space-y-3">
                {(list?.items || []).map((row) => (
                    <div key={row.id} data-testid="ai-feedback-row" className="p-4 rounded-2xl bg-black/30 border border-white/5">
                        <button onClick={() => setOpen(open === row.id ? '' : row.id)} className="w-full text-left">
                            <p className="text-[10px] text-gray-500 uppercase tracking-widest">{row.surface || 'chat'} · {new Date(row.at).toLocaleString()}</p>
                            <p className="text-sm text-white mt-1 line-clamp-2">{row.question || '(question not found)'}</p>
                            {row.reason && <p className="text-[11px] text-amber-300 mt-1">User said: {row.reason}</p>}
                        </button>
                        {open === row.id && (
                            <div className="mt-3 space-y-3">
                                <pre className="whitespace-pre-wrap text-[11px] text-gray-300 bg-black/40 border border-white/5 rounded-xl p-3 max-h-72 overflow-auto">{row.answer || '(answer not found)'}</pre>
                                <textarea
                                    value={notes[row.id] ?? row.reviewNote}
                                    onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))}
                                    placeholder="What was wrong, and what the right answer is"
                                    maxLength={1000}
                                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-gray-200 outline-none focus:border-rose-500/40"
                                />
                                <div className="flex flex-wrap gap-2">
                                    {row.status !== 'REVIEWED' && (
                                        <button onClick={() => void review(row, 'REVIEWED')} disabled={!!busy}
                                            className="px-3 py-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-gray-200 text-[10px] font-black uppercase rounded-lg">Reviewed</button>
                                    )}
                                    {row.status !== 'ADDED_TO_EVAL' && (
                                        <button onClick={() => void review(row, 'ADDED_TO_EVAL')} disabled={!!busy}
                                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-[10px] font-black uppercase rounded-lg">Add to evaluation</button>
                                    )}
                                    {row.status !== 'NEW' && (
                                        <button onClick={() => void review(row, 'NEW')} disabled={!!busy}
                                            className="px-3 py-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-gray-400 text-[10px] font-black uppercase rounded-lg">Back to new</button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

const sourceText = (p: ProviderRow) => {
    switch (p.source) {
        case 'admin': return `Key saved in this panel …${p.last4}`;
        case 'env': return `Key from the server .env …${p.last4} (save one here to replace it)`;
        case 'unreadable': return 'A key is saved but cannot be opened (the server key changed). Type the key again.';
        default: return 'No key';
    }
};

export default function AIConfigPanel() {
    const { t } = useI18n();
    const [data, setData] = useState<Overview | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [busy, setBusy] = useState('');
    const [timeoutDraft, setTimeoutDraft] = useState('');
    const [testResult, setTestResult] = useState<Record<string, { ok: boolean; message: string }>>({});

    const load = useCallback(async () => {
        setIsLoading(true);
        setLoadError('');
        try {
            const d = await adminCall('GET', '/ai/settings');
            setData(d as Overview);
            setTimeoutDraft(String(d.timeoutMs));
        } catch (e: any) {
            setLoadError(e?.message || 'The AI settings could not be read.');
            setData(null);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => { void load(); }, [load]);

    const run = async (tag: string, fn: () => Promise<any>, okMessage: string) => {
        setBusy(tag);
        try {
            await fn();
            toast.success(okMessage);
            await load();
        } catch (e: any) {
            toast.error(e?.message || 'Not saved.');
        } finally {
            setBusy('');
        }
    };

    const saveSetting = (key: string, value: any, okMessage: string) =>
        run(key, () => adminCall('POST', '/settings', { key, value }), okMessage);

    const saveKey = (p: ProviderRow, key: string) =>
        run(`key-${p.provider}`, () => adminCall('POST', '/ai/settings', { provider: p.provider, key }), `${p.label}: key saved. The AI uses it from the next question.`);

    const removeKey = (p: ProviderRow) =>
        run(`remove-${p.provider}`, () => adminCall('POST', '/ai/settings', { provider: p.provider, removeKey: true }), `${p.label}: the key of this panel is removed.`);

    const toggleActive = (p: ProviderRow) =>
        run(`active-${p.provider}`, () => adminCall('POST', '/ai/settings', { provider: p.provider, isActive: !p.active }), `${p.label} switched ${p.active ? 'OFF' : 'ON'}.`);

    const makeLive = (p: ProviderRow) =>
        run(`live-${p.provider}`, () => adminCall('POST', '/ai/settings', { provider: p.provider, isLive: true }), `${p.label} is now tried first.`);

    const testKey = async (p: ProviderRow) => {
        setBusy(`test-${p.provider}`);
        try {
            const r = await adminCall('POST', '/ai/settings/test', { provider: p.provider });
            setTestResult((prev) => ({ ...prev, [p.provider]: { ok: Boolean(r.ok), message: r.message } }));
        } catch (e: any) {
            setTestResult((prev) => ({ ...prev, [p.provider]: { ok: false, message: e?.message || 'The test could not run.' } }));
        } finally {
            setBusy('');
        }
    };

    const ProviderCard = ({ p, big }: { p: ProviderRow; big?: boolean }) => {
        const [draft, setDraft] = useState('');
        const Icon = ICONS[p.provider] || Cpu;
        const result = testResult[p.provider];
        return (
            <div data-testid={`ai-provider-${p.provider}`} className={`p-5 rounded-[24px] border transition-all ${big ? 'bg-gradient-to-br from-emerald-950/50 to-green-950/30 border-emerald-500/20' : 'bg-white/[0.02] border-white/10'}`}>
                <div className="flex items-center justify-between mb-3 gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0">
                            <Icon className="text-indigo-400" size={20} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-black text-white tracking-widest uppercase flex items-center gap-2 flex-wrap">
                                {p.label}
                                {p.live && <span className="text-[9px] bg-emerald-500 text-black px-2 py-0.5 rounded-full font-black tracking-wider">LIVE · TRIED FIRST</span>}
                            </h3>
                            <span data-testid={`ai-provider-${p.provider}-state`} className={`text-[10px] font-black uppercase tracking-widest ${p.usable ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {p.usable ? '● In use' : !p.active ? '● Switched off' : '● No key'}
                            </span>
                        </div>
                    </div>
                    <button
                        data-testid={`ai-provider-${p.provider}-toggle`}
                        onClick={() => toggleActive(p)}
                        disabled={!!busy}
                        aria-label={p.active ? `Switch ${p.label} off` : `Switch ${p.label} on`}
                        className="text-gray-500 hover:text-white transition-colors disabled:opacity-40"
                    >
                        {p.active ? <ToggleRight size={26} className="text-emerald-500" /> : <ToggleLeft size={26} />}
                    </button>
                </div>

                <p data-testid={`ai-provider-${p.provider}-source`} className={`text-[11px] mb-3 ${p.source === 'unreadable' ? 'text-amber-400' : 'text-gray-400'}`}>{sourceText(p)}</p>

                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest flex items-center gap-1 mb-1.5"><Key size={10} /> {p.hasKey ? 'Replace the key' : 'API key'}</label>
                <div className="flex gap-2">
                    <input
                        data-testid={`ai-provider-${p.provider}-key`}
                        type="password"
                        autoComplete="off"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`Paste the ${p.label} key`}
                        className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono text-indigo-300 outline-none focus:border-indigo-500/50"
                    />
                    <button
                        data-testid={`ai-provider-${p.provider}-save`}
                        onClick={() => { if (draft.trim()) { void saveKey(p, draft.trim()); setDraft(''); } }}
                        disabled={!draft.trim() || !!busy || !data?.canSaveKeys}
                        className="px-3 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-black uppercase rounded-xl"
                    >
                        {busy === `key-${p.provider}` ? <Loader2 size={14} className="animate-spin" /> : 'Save'}
                    </button>
                </div>

                <div className="flex flex-wrap gap-2 mt-3">
                    <button data-testid={`ai-provider-${p.provider}-test`} onClick={() => testKey(p)} disabled={!p.hasKey || !!busy}
                        className="px-3 py-1.5 bg-white/5 hover:bg-white/10 disabled:opacity-40 border border-white/10 text-gray-300 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                        {busy === `test-${p.provider}` ? <Loader2 size={12} className="animate-spin" /> : <PlayCircle size={12} />} Test key
                    </button>
                    {!p.live && (
                        <button data-testid={`ai-provider-${p.provider}-live`} onClick={() => makeLive(p)} disabled={!!busy}
                            className="px-3 py-1.5 bg-white/5 hover:bg-emerald-500/10 disabled:opacity-40 border border-white/10 text-emerald-400 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                            <Star size={12} /> Try first
                        </button>
                    )}
                    {p.source === 'admin' || p.source === 'unreadable' ? (
                        <button data-testid={`ai-provider-${p.provider}-remove`} onClick={() => removeKey(p)} disabled={!!busy}
                            className="px-3 py-1.5 bg-white/5 hover:bg-rose-500/10 disabled:opacity-40 border border-white/10 text-rose-400 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                            <Trash2 size={12} /> Remove key
                        </button>
                    ) : null}
                    {KEY_LINKS[p.provider] && (
                        <a href={KEY_LINKS[p.provider]} target="_blank" rel="noreferrer"
                            className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 text-[10px] font-black uppercase rounded-lg flex items-center gap-1">
                            <ExternalLink size={12} /> Get key
                        </a>
                    )}
                </div>
                {result && (
                    <p data-testid={`ai-provider-${p.provider}-test-result`} className={`mt-2 text-[11px] ${result.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {result.ok ? <CheckCircle2 size={11} className="inline mr-1" /> : <AlertCircle size={11} className="inline mr-1" />}{result.message}
                    </p>
                )}
            </div>
        );
    };

    const providers = data?.providers || [];
    const nvidia = providers.find((p) => p.provider === 'NVIDIA');
    const others = providers.filter((p) => p.provider !== 'NVIDIA');
    const byId = Object.fromEntries(providers.map((p) => [p.provider, p]));
    const chain = (data?.failoverOrder || []).filter((id) => byId[id]?.usable);

    return (
        <div className="max-w-6xl space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-white tracking-tighter">{t('adm.neural.engine.management')}</h1>
                    <p className="text-gray-400 mt-1 font-medium">Keys, switches and models saved here are used by every AI call of BRTS and of the ERP.</p>
                </div>
                <div className="flex items-center gap-4 flex-wrap">
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-indigo-500/10 border border-emerald-500/20 flex items-center gap-4 min-w-[280px]">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
                            <Bot className="text-emerald-400" size={20} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <h3 className="text-sm font-black text-white tracking-widest uppercase">{t('adm.ai.master.switch')}</h3>
                            <p className="text-[10px] text-gray-400 font-medium mt-0.5">{t('adm.controls.all.ai.features.across.platform')}</p>
                        </div>
                        <button
                            data-testid="ai-master-switch"
                            onClick={() => data && saveSetting('AI_MODE', !data.aiMode, `AI ${data.aiMode ? 'switched off' : 'switched on'} for the whole platform.`)}
                            disabled={!data || !!busy}
                            className={`relative w-14 h-8 rounded-full transition-all flex items-center px-1 disabled:opacity-50 ${data?.aiMode ? 'bg-emerald-500' : 'bg-rose-500/50'}`}
                            aria-label={data?.aiMode ? 'Switch the AI off' : 'Switch the AI on'}
                        >
                            <span className={`w-6 h-6 rounded-full bg-white transition-transform shadow-lg ${data?.aiMode ? 'translate-x-full' : 'translate-x-0'}`} />
                        </button>
                        <span data-testid="ai-master-state" className={`text-[10px] font-black uppercase tracking-widest ${data?.aiMode ? 'text-emerald-400' : 'text-rose-400'} flex-shrink-0 w-24 text-center`}>
                            {data ? (data.aiMode ? 'AI ON' : 'AI OFF') : '—'}
                        </span>
                    </div>
                    <button onClick={() => void load()} aria-label="Reload" className="p-3 bg-white/5 border border-white/10 rounded-xl text-gray-400 hover:text-white transition-all self-start">
                        <RefreshCcw size={18} className={isLoading ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {loadError && (
                <div data-testid="ai-load-error" className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">{loadError}</div>
            )}
            {data && !data.canSaveKeys && (
                <div data-testid="ai-cannot-save" className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm">
                    Keys cannot be saved from this panel yet: the server needs TOKEN_ENC_KEY (or AI_KEYS_ENC_KEY) in its .env to keep them sealed. Keys from the .env are still used.
                </div>
            )}

            {data && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 flex items-center gap-4 flex-wrap">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center flex-shrink-0">
                        <Activity className="text-indigo-400" size={20} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-black text-white tracking-widest uppercase">{t('adm.ai.request.timeout')}</h3>
                        <p className="text-[10px] text-gray-400 font-medium mt-0.5">Longest wait for one provider, 5000 to 300000 ms. Now: {data.timeoutMs} ms.</p>
                    </div>
                    <input data-testid="ai-timeout" type="number" value={timeoutDraft} onChange={(e) => setTimeoutDraft(e.target.value)} min={5000} max={300000} step={1000}
                        className="w-28 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-xs font-mono text-indigo-400 outline-none focus:border-indigo-500/50 text-right" />
                    <button data-testid="ai-timeout-save" onClick={() => saveSetting('AI_TIMEOUT_MS', Number(timeoutDraft), `The AI waits at most ${timeoutDraft} ms per provider.`)}
                        disabled={!!busy || String(data.timeoutMs) === timeoutDraft}
                        className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[11px] font-black uppercase rounded-xl">Save</button>
                </div>
            )}

            {isLoading && !data ? (
                <div className="h-96 flex flex-col items-center justify-center gap-4 bg-white/[0.01] border border-white/5 rounded-[48px]">
                    <Loader2 className="animate-spin text-indigo-500" size={32} />
                    <p className="text-gray-500 font-bold uppercase tracking-widest text-[10px]">{t('adm.syncing.ai.registry')}</p>
                </div>
            ) : data ? (
                <>
                    {nvidia && (
                        <div className="p-6 rounded-[36px] border border-emerald-500/20 bg-emerald-950/20 space-y-6">
                            <ProviderCard p={nvidia} big />
                            {(data.nvidiaInUse?.using || (data.nvidiaInUse?.retired || []).length > 0) && (
                                <div data-testid="nvidia-in-use" className="p-4 rounded-2xl bg-black/30 border border-white/5 text-xs space-y-1">
                                    {data.nvidiaInUse?.using && <p className="text-emerald-300">NVIDIA answered last with <span className="font-mono">{data.nvidiaInUse.using}</span>.</p>}
                                    {(data.nvidiaInUse?.retired || []).map((r) => (
                                        <p key={r.model} className="text-amber-300">NVIDIA no longer serves <span className="font-mono">{r.model}</span> ({r.status}): another model is used. Choose one from the list below.</p>
                                    ))}
                                </div>
                            )}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {Object.keys(TASK_LABELS).map((task) => {
                                    const info = TASK_LABELS[task];
                                    const current = data.nvidiaModels[task] || { primary: '', secondary: '', pool: [] };
                                    // chat: the models NVIDIA serves this key today; the others keep their list
                                    const options = Array.from(new Set([current.primary, current.secondary, ...(task === 'chat' && data.nvidiaCatalogue?.length ? data.nvidiaCatalogue : [...(current.pool || []), ...(NVIDIA_MODEL_OPTIONS[task] || [])])].filter(Boolean)));
                                    const select = (slot: 'primary' | 'secondary', color: string) => (
                                        <div className="relative">
                                            <select data-testid={`nvidia-${task}-${slot}`} value={current[slot]} disabled={!!busy}
                                                onChange={(e) => saveSetting(`NVIDIA_MODEL_${task.toUpperCase()}_${slot.toUpperCase()}`, e.target.value, `${info.label}: ${slot} model saved.`)}
                                                className={`w-full bg-black/50 border border-white/10 rounded-xl px-3 py-2.5 text-xs ${color} font-mono outline-none appearance-none cursor-pointer pr-8`}>
                                                {options.map((m) => (<option key={m} value={m}>{m}</option>))}
                                            </select>
                                            <ChevronDown size={11} className="absolute right-3 top-3 text-gray-400 pointer-events-none" />
                                        </div>
                                    );
                                    return (
                                        <div key={task} className="p-5 rounded-2xl bg-black/30 border border-white/5">
                                            <div className="flex items-start gap-3 mb-4">
                                                <Layers className="text-gray-400 mt-0.5 flex-shrink-0" size={16} />
                                                <div>
                                                    <h4 className="text-white font-black text-sm">{info.label}</h4>
                                                    <p className="text-gray-500 text-[10px] font-medium mt-0.5">{info.desc}</p>
                                                </div>
                                            </div>
                                            <div className="space-y-3">
                                                <div>
                                                    <label className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mb-1.5 flex items-center gap-1"><CheckCircle2 size={9} /> Primary model</label>
                                                    {select('primary', 'text-emerald-300')}
                                                </div>
                                                <div>
                                                    <label className="text-[10px] font-black text-amber-400 uppercase tracking-widest mb-1.5 flex items-center gap-1"><AlertCircle size={9} /> Fallback model</label>
                                                    {select('secondary', 'text-gray-300')}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div>
                        <h3 className="text-xs font-black text-gray-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Shield size={13} /> Other providers
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {others.map((p) => <ProviderCard key={p.provider} p={p} />)}
                        </div>
                    </div>

                    <LiveSourcesCard />

                    <TextbooksCard />

                    <FeedbackInbox />

                    <div data-testid="ai-failover-chain" className="p-5 rounded-2xl bg-black/20 border border-white/5">
                        <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2 flex items-center gap-1.5">
                            <Activity size={11} className="text-emerald-400" /> The order the AI tries now (ON and with a key)
                        </p>
                        {!data.aiMode ? (
                            <p className="text-rose-400 text-xs">The AI is switched off: no provider is called.</p>
                        ) : chain.length === 0 ? (
                            <p className="text-rose-400 text-xs">No provider can answer: add a key and switch it on.</p>
                        ) : (
                            <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                                {chain.map((id, i) => (
                                    <span key={id} className="flex items-center gap-2">
                                        {i > 0 && <span className="text-gray-600">→</span>}
                                        <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-1 rounded-lg">{byId[id]?.label || id}</span>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            ) : null}
        </div>
    );
}
