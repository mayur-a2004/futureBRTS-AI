// Board → Medium → Standard → Subject → Textbook → Chapter, every list from the server's curriculum
// master (DIKSHA, Ministry of Education: live, nothing written here). When a chapter is chosen the
// server reads that chapter's official PDF and says whether questions can be written from it.
import { useEffect, useMemo, useState } from 'react';

export interface CurriculumChoice {
    board: string;
    medium: string;
    standard: string;      // "1" … "12"
    subject: string;
    bookId: string;
    unitId: string;
    chapterNumber: number | null;
    chapterTitle: string;
}

export interface ChapterPdfState {
    status: 'idle' | 'loading' | 'ready' | 'none' | 'error';
    message: string;
    pages: number;
    pdfUrl: string;
    textbook: string;
}

export const EMPTY_CHOICE: CurriculumChoice = { board: '', medium: '', standard: '', subject: '', bookId: '', unitId: '', chapterNumber: null, chapterTitle: '' };

interface Facet { name: string; count: number }
interface Book { id: string; name: string; chapters: number }
interface Chapter { chapterNumber: number; chapterId: string; title: string }

const API = '/api/future-education/curriculum';
const authHeaders = (): Record<string, string> => {
    const t = localStorage.getItem('fbrts_token');
    return t ? { Authorization: `Bearer ${t}` } : {};
};

// DIKSHA writes its names in small letters: "state (gujarat)" → "State (Gujarat)", "cbse" → "CBSE"
const SHORT = new Set(['cbse', 'ncert', 'nios', 'ut', 'bosem', 'dnh', 'dd']);
export const niceName = (s: string) => String(s || '').split(/(\s+|\(|\))/).map(w => SHORT.has(w.toLowerCase()) ? w.toUpperCase() : (w && /[a-z]/.test(w[0]) ? w[0].toUpperCase() + w.slice(1) : w)).join('');
const NOT_A_CHOICE = /^(other|others|cpd)$/i;

const catalog = async (q: Record<string, string>): Promise<any> => {
    const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString();
    const res = await fetch(`${API}/catalog${qs ? `?${qs}` : ''}`, { headers: authHeaders() });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.success) throw new Error(body?.message || 'The official list could not be loaded.');
    return body.catalog;
};

const classNo = (g: string) => { const m = String(g).match(/(\d{1,2})/); return m ? m[1] : ''; };

const Select = ({ label, testId, value, onChange, options, disabled, placeholder }: { label: string; testId: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; disabled?: boolean; placeholder: string }) => (
    <label className="block">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--cp-muted,#64748b)] mb-1">{label}</span>
        <select data-testid={testId} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-black/40 text-slate-900 dark:text-white px-3 py-2.5 text-sm disabled:opacity-50">
            <option value="">{placeholder}</option>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
    </label>
);

/**
 * The chooser. `initial` (the student's own board / medium / class) is used only when the official
 * list has that value. `onChange` gets the choice and the PDF state; a quiz / exam may start only when
 * the PDF state is "ready".
 */
export const CurriculumPicker = ({ initial, onChange }: { initial?: Partial<CurriculumChoice>; onChange: (c: CurriculumChoice, pdf: ChapterPdfState) => void }) => {
    const [c, setC] = useState<CurriculumChoice>(EMPTY_CHOICE);
    const [boards, setBoards] = useState<Facet[]>([]);
    const [mediums, setMediums] = useState<Facet[]>([]);
    const [grades, setGrades] = useState<Facet[]>([]);
    const [subjects, setSubjects] = useState<Facet[]>([]);
    const [books, setBooks] = useState<Book[]>([]);
    const [chapters, setChapters] = useState<Chapter[]>([]);
    const [note, setNote] = useState('');
    const [loading, setLoading] = useState('');
    const [pdf, setPdf] = useState<ChapterPdfState>({ status: 'idle', message: '', pages: 0, pdfUrl: '', textbook: '' });

    const set = (patch: Partial<CurriculumChoice>) => setC(prev => ({ ...prev, ...patch }));

    // boards
    useEffect(() => {
        setLoading('boards');
        catalog({}).then(cat => {
            const list = (cat.se_boards || []).filter((b: Facet) => !NOT_A_CHOICE.test(b.name));
            setBoards(list);
            const want = String(initial?.board || '').toLowerCase();
            const hit = list.find((b: Facet) => b.name.toLowerCase() === want);
            if (hit) set({ board: hit.name });
        }).catch(e => setNote(e.message)).finally(() => setLoading(''));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // mediums of the board
    useEffect(() => {
        setMediums([]); setGrades([]); setSubjects([]); setBooks([]); setChapters([]);
        if (!c.board) return;
        setLoading('mediums');
        catalog({ board: c.board }).then(cat => {
            const list = (cat.se_mediums || []).filter((m: Facet) => !NOT_A_CHOICE.test(m.name));
            setMediums(list);
            const want = String(initial?.medium || '').toLowerCase();
            const hit = list.find((m: Facet) => m.name.toLowerCase() === want) || (list.length === 1 ? list[0] : undefined);
            set({ medium: hit ? hit.name : '' });
        }).catch(e => setNote(e.message)).finally(() => setLoading(''));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [c.board]);

    // classes of the board + medium
    useEffect(() => {
        setGrades([]); setSubjects([]); setBooks([]); setChapters([]);
        if (!c.board || !c.medium) return;
        setLoading('classes');
        catalog({ board: c.board, medium: c.medium }).then(cat => {
            const list = (cat.se_gradeLevels || []).filter((g: Facet) => /^class\s*\d{1,2}$/i.test(g.name)).sort((a: Facet, b: Facet) => Number(classNo(a.name)) - Number(classNo(b.name)));
            setGrades(list);
            const want = classNo(String(initial?.standard || ''));
            const hit = list.find((g: Facet) => classNo(g.name) === want);
            set({ standard: hit ? classNo(hit.name) : '' });
        }).catch(e => setNote(e.message)).finally(() => setLoading(''));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [c.board, c.medium]);

    // subjects of the class
    useEffect(() => {
        setSubjects([]); setBooks([]); setChapters([]);
        set({ subject: '' });
        if (!c.board || !c.medium || !c.standard) return;
        setLoading('subjects');
        catalog({ board: c.board, medium: c.medium, class: `Class ${c.standard}` }).then(cat => {
            setSubjects((cat.se_subjects || []).filter((s: Facet) => !NOT_A_CHOICE.test(s.name)));
        }).catch(e => setNote(e.message)).finally(() => setLoading(''));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [c.board, c.medium, c.standard]);

    // textbooks and chapters of the subject (or of the chosen textbook)
    const loadChapters = async (bookId?: string) => {
        setChapters([]); setNote('');
        set({ unitId: '', chapterNumber: null, chapterTitle: '' });
        if (!c.board || !c.standard || !c.subject) return;
        setLoading('chapters');
        try {
            const path = [c.board, c.medium || '-', c.standard, c.subject].map(encodeURIComponent).join('/');
            const res = await fetch(`${API}/${path}${bookId ? `?book=${encodeURIComponent(bookId)}` : ''}`, { headers: authHeaders() });
            const body = await res.json().catch(() => null);
            const cur = body?.curriculum;
            if (!res.ok || !cur?.chapters?.length) {
                setBooks([]); set({ bookId: '' });
                setNote(cur?.message || body?.message || 'No official chapter list for this choice.');
                return;
            }
            setBooks(cur.books || []);
            setChapters(cur.chapters.map((ch: any) => ({ chapterNumber: ch.chapterNumber, chapterId: ch.chapterId, title: ch.title })));
            set({ bookId: cur.sourceIdentifier || '' });
        } catch {
            setNote('The chapter list could not be loaded (network).');
        } finally { setLoading(''); }
    };
    useEffect(() => { loadChapters(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [c.subject]);

    // the chosen chapter's official PDF
    useEffect(() => {
        if (!c.unitId || !c.bookId) { setPdf({ status: 'idle', message: '', pages: 0, pdfUrl: '', textbook: '' }); return; }
        let stop = false;
        setPdf({ status: 'loading', message: 'Reading the official chapter PDF…', pages: 0, pdfUrl: '', textbook: '' });
        fetch(`${API}/chapter-pdf`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders() },
            body: JSON.stringify({ board: c.board, medium: c.medium, class: c.standard, subject: c.subject, bookId: c.bookId, unitId: c.unitId }),
        }).then(async res => {
            const body = await res.json().catch(() => null);
            if (stop) return;
            if (res.ok && body?.status === 'READY') {
                setPdf({ status: 'ready', message: '', pages: body.textbook?.pageCount || 0, pdfUrl: body.textbook?.sourceUrl || '', textbook: body.textbookName || '' });
            } else {
                setPdf({ status: res.status >= 500 ? 'error' : 'none', message: body?.message || 'The official chapter PDF could not be read.', pages: 0, pdfUrl: '', textbook: '' });
            }
        }).catch(() => { if (!stop) setPdf({ status: 'error', message: 'The official chapter PDF could not be read (network).', pages: 0, pdfUrl: '', textbook: '' }); });
        return () => { stop = true; };
    }, [c.unitId, c.bookId, c.board, c.medium, c.standard, c.subject]);

    useEffect(() => { onChange(c, pdf); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [c, pdf]);

    const opts = (list: Facet[], label = niceName) => list.map(f => ({ value: f.name, label: `${label(f.name)} (${f.count})` }));
    const gradeOpts = useMemo(() => grades.map(g => ({ value: classNo(g.name), label: `Class ${classNo(g.name)}` })), [grades]);

    return (
        <div className="space-y-3" data-testid="curriculum-picker">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select label="Board" testId="cp-board" value={c.board} onChange={v => set({ board: v, medium: '', standard: '', subject: '', bookId: '', unitId: '', chapterTitle: '', chapterNumber: null })} options={opts(boards)} placeholder={loading === 'boards' ? 'Loading…' : 'Choose the board'} />
                <Select label="Medium" testId="cp-medium" value={c.medium} disabled={!c.board} onChange={v => set({ medium: v, standard: '', subject: '' })} options={opts(mediums)} placeholder={loading === 'mediums' ? 'Loading…' : 'Choose the medium'} />
                <Select label="Standard" testId="cp-standard" value={c.standard} disabled={!c.medium} onChange={v => set({ standard: v })} options={gradeOpts} placeholder={loading === 'classes' ? 'Loading…' : 'Choose the class'} />
                <Select label="Subject" testId="cp-subject" value={c.subject} disabled={!c.standard} onChange={v => set({ subject: v })} options={opts(subjects)} placeholder={loading === 'subjects' ? 'Loading…' : 'Choose the subject'} />
            </div>
            {books.length > 1 && (
                <Select label="Textbook" testId="cp-book" value={c.bookId} onChange={v => { set({ bookId: v }); loadChapters(v); }} options={books.map(b => ({ value: b.id, label: `${b.name} (${b.chapters} chapters)` }))} placeholder="Choose the textbook" />
            )}
            <Select label="Chapter" testId="cp-chapter" value={c.unitId} disabled={!chapters.length}
                onChange={v => { const ch = chapters.find(x => x.chapterId === v); set({ unitId: v, chapterNumber: ch ? ch.chapterNumber : null, chapterTitle: ch ? ch.title : '' }); }}
                options={chapters.map(ch => ({ value: ch.chapterId, label: `${ch.chapterNumber}. ${ch.title}` }))} placeholder={loading === 'chapters' ? 'Loading…' : 'Choose the chapter'} />
            {note && <p data-testid="cp-note" className="text-xs text-amber-600 dark:text-amber-300">{note}</p>}
            {pdf.status === 'loading' && <p data-testid="cp-pdf-loading" className="text-xs text-slate-500 dark:text-slate-400">{pdf.message}</p>}
            {pdf.status === 'ready' && (
                <p data-testid="cp-pdf-ready" className="text-xs text-emerald-700 dark:text-emerald-300">
                    Official chapter PDF ready ({pdf.pages} pages, DIKSHA): <a className="underline" href={pdf.pdfUrl} target="_blank" rel="noreferrer">open the PDF</a>. Every question will name its page.
                </p>
            )}
            {(pdf.status === 'none' || pdf.status === 'error') && <p data-testid="cp-pdf-none" className="text-xs text-red-600 dark:text-red-300">{pdf.message}</p>}
            <p className="text-[10px] text-slate-500 dark:text-slate-500">Source: DIKSHA (diksha.gov.in, Ministry of Education), read live.</p>
        </div>
    );
};

export default CurriculumPicker;
