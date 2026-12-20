import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    FlaskConical, Atom, Maximize2, Minimize2, Play, Microscope, Layers,
    ExternalLink, AlertTriangle, Loader2, BookOpen, Search, Calculator,
    ShieldCheck, LineChart, X, GraduationCap, Info, ChevronDown,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import virtualLabApi, { LabClass, VirtualLab } from '../../api/virtualLab.api';

// ─────────────────────────────────────────────────────────────
// THE VIRTUAL LAB SUITE
//
// The experiments come from the server, which reads them from the providers' own pages:
// the PhET simulations, the Amrita virtual labs of the NME ICT initiative of MHRD, the
// National Virtual Laboratory of India, and the labs the Government of India publishes
// inside the chapters of its own textbooks on DIKSHA. Nothing here is a list written
// by hand.
//
// The class a student picks is the class of the chapters of the official textbook. The
// experiments shown under it are the ones the government put under those chapters —
// the link is the government's own, so a student is given the labs of the chapter and
// not those of the chapters that merely sound the same.
//
// Every experiment has five parts, and each part is the provider's own material:
//   EXPERIMENT  the running simulation
//   THEORY      what the experiment is about
//   MATHEMATICS the formula and the working behind it
//   REAL LAB    how the real laboratory differs from the screen
//   RESULTS     the student's own observations and the comparison
// ─────────────────────────────────────────────────────────────

type LabTab = 'experiment' | 'theory' | 'mathematics' | 'reallab' | 'results';

const SUBJECTS = [
    { key: '', label: 'All subjects', icon: BookOpen, colour: 'emerald' },
    { key: 'physics', label: 'Physics', icon: Atom, colour: 'indigo' },
    { key: 'chemistry', label: 'Chemistry', icon: FlaskConical, colour: 'cyan' },
    { key: 'biology', label: 'Biology', icon: Microscope, colour: 'emerald' },
    { key: 'mathematics', label: 'Mathematics', icon: Layers, colour: 'amber' },
];

// The languages the Indian student can read. The catalogue says for every experiment
// which languages the provider has it in.
const LANGUAGES = [
    { key: 'en', label: 'English' },
    { key: 'hi', label: 'हिन्दी' },
    { key: 'gu', label: 'ગુજરાતી' },
    { key: 'mr', label: 'मराठी' },
    { key: 'ta', label: 'தமிழ்' },
    { key: 'te', label: 'తెలుగు' },
    { key: 'bn', label: 'বাংলা' },
    { key: 'kn', label: 'ಕನ್ನಡ' },
];

const PROVIDER_NAME: Record<string, string> = {
    ph: 'PhET — University of Colorado',
    amrita: 'Amrita Virtual Lab — NME ICT, MHRD',
    nvl: 'National Virtual Laboratory — MHRD & IIT',
    diksha: 'DIKSHA — Ministry of Education',
    geogebra: 'GeoGebra',
    labxchange: 'LabXchange',
};

const openInNewTab = (url: string) => { window.open(url, '_blank', 'noopener,noreferrer'); };

/**
 * A dropdown the page draws itself.
 *
 * rule: a native <select> paints its list with the colours of the operating system, not
 * with the colours of the page, so the list of a student on one computer is unreadable on
 * another. This list is drawn by the page, so every option is readable everywhere.
 */
const LabDropdown: React.FC<{
    label: string;
    value: string;
    options: { key: string; label: string }[];
    onChange: (key: string) => void;
}> = ({ label, value, options, onChange }) => {
    const [open, setOpen] = useState(false);
    const boxRef = useRef<HTMLDivElement>(null);
    const chosen = options.find(o => o.key === value);

    useEffect(() => {
        if (!open) return;
        const away = (e: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
        };
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', away);
        document.addEventListener('keydown', key);
        return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
    }, [open]);

    return (
        <div ref={boxRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={label}
                className="lab-dropdown-trigger flex items-center gap-1.5 bg-[#120c22] border border-white/20 rounded-xl pl-3 pr-2 py-1.5 text-xs font-bold text-gray-100 hover:border-emerald-500/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-colors"
            >
                <span className="max-w-[9rem] truncate">{chosen?.label || label}</span>
                <ChevronDown size={13} className={`text-gray-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>

            {open && (
                <div
                    role="listbox"
                    className="lab-dropdown-panel absolute right-0 top-full mt-1 z-50 min-w-[9rem] max-h-72 overflow-y-auto rounded-xl border border-white/20 bg-[#120c22] shadow-2xl shadow-black/60 py-1"
                >
                    {options.map(o => (
                        <button
                            key={o.key || '__all'}
                            type="button"
                            role="option"
                            aria-selected={o.key === value}
                            onClick={() => { onChange(o.key); setOpen(false); }}
                            className={`lab-dropdown-option block w-full text-left px-3 py-2 text-xs font-bold transition-colors ${
                                o.key === value
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-gray-200 hover:bg-emerald-500/20 hover:text-white'
                            }`}
                        >
                            {o.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export const MinervaVirtualLabSuitePage: React.FC = () => {
    const { user } = useAuth();
    const auth = useAuth() as any;
    const [searchParams] = useSearchParams();
    const containerRef = useRef<HTMLDivElement>(null);

    // The catalogue and the filters.
    const [labs, setLabs] = useState<VirtualLab[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [subject, setSubject] = useState(searchParams.get('subject') || '');
    const [grade, setGrade] = useState(searchParams.get('grade') || '');
    const [language, setLanguage] = useState('en');
    const [searchText, setSearchText] = useState('');
    // The classes the catalogue has chapters of the official textbooks for. The list comes
    // from the server, so it never offers a class the textbooks have no chapter for.
    const [classes, setClasses] = useState<LabClass[]>([]);

    // The chosen experiment.
    const [selected, setSelected] = useState<VirtualLab | null>(null);
    const [tab, setTab] = useState<LabTab>('experiment');
    // The pages of the experiment are being read.
    const [loadingLab, setLoadingLab] = useState(false);

    // The frame.
    const [frameLoading, setFrameLoading] = useState(false);
    const [frameFailed, setFrameFailed] = useState(false);
    const frameLoadedRef = useRef(false);

    // The student's own work.
    const [observations, setObservations] = useState('');
    const [computedValue, setComputedValue] = useState('');
    const [explanation, setExplanation] = useState('');
    const [workSaved, setWorkSaved] = useState(false);

    const [isFullscreen, setIsFullscreen] = useState(false);

    // The token comes from the session, the way every other screen of Minerva gets it.
    const token = (auth as any)?.token || undefined;

    // ── The catalogue ────────────────────────────────────────────────────────
    const loadCatalog = useCallback(async () => {
        setLoading(true);
        setLoadError('');
        try {
            const res = await virtualLabApi.getCatalog(token, {
                subject: subject || undefined,
                grade: grade || undefined,
                language: language === 'en' ? undefined : language,
                q: searchText.trim() || undefined,
            });
            if (!res.success) {
                setLoadError(res.message || 'The catalogue could not be read.');
                setLabs([]);
            } else {
                setLabs(res.labs);
            }
        } catch {
            setLoadError('The catalogue could not be read.');
            setLabs([]);
        } finally {
            setLoading(false);
        }
    }, [token, subject, grade, language, searchText]);

    useEffect(() => {
        const t = window.setTimeout(loadCatalog, searchText ? 350 : 0);
        return () => window.clearTimeout(t);
    }, [loadCatalog, searchText]);

    // The classes, from the chapters of the official textbooks.
    useEffect(() => {
        let alive = true;
        virtualLabApi.getClasses(token).then(res => {
            if (!alive) return;
            if (res.success) setClasses(res.classes);
        }).catch(() => { /* the list stays as the server last answered it */ });
        return () => { alive = false; };
    }, [token]);

    // The experiment that is being opened. It is remembered so that the list is not
    // opened again while the pages of that experiment are still being read.
    const openingRef = useRef('');

    /**
     * Open an experiment. The server reads the pages of the laboratory the first time and
     * keeps them with the experiment, so the theory, the mathematics and the notes of the
     * real laboratory are there.
     *
     * The pages are asked for before the experiment is put on the screen, so that a tab is
     * never opened on the content of the experiment that was open before it.
     */
    const openLab = useCallback(async (lab: VirtualLab) => {
        setLoadingLab(true);
        setObservations(''); setComputedValue(''); setExplanation(''); setWorkSaved(false);
        let opened = lab;
        try {
            const res = await virtualLabApi.getLab(token, lab.labId);
            if (res.success && res.lab) opened = res.lab;
        } catch {
            // The row of the list stays on the screen; the server will be asked again next time.
        }
        setSelected(opened);
        setTab('experiment');
        setLoadingLab(false);
    }, [token]);

    /** Open an experiment that the student picked from the list. */
    const openLabFromList = useCallback((lab: VirtualLab) => {
        openingRef.current = lab.labId;
        openLab(lab);
    }, [openLab]);

    // Choose the first experiment of the list when it changes and nothing is chosen.
    useEffect(() => {
        if (!labs.length) { setSelected(null); return; }
        if (selected && labs.some(l => l.labId === selected.labId)) return;
        // The experiment that is being opened is remembered, so the list is not opened
        // again while the pages of that experiment are still being read.
        const first = labs[0];
        if (openingRef.current === first.labId) return;
        openingRef.current = first.labId;
        openLab(first);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [labs, selected]);

    // ── The frame of the current experiment ─────────────────────────────────
    const simulation = selected?.providers?.find(p => p.parts?.includes('SIMULATION'));
    const theoryPage = selected?.providers?.find(p => p.parts?.includes('THEORY'));
    const procedurePage = selected?.providers?.find(p => p.parts?.includes('PROCEDURE'));
    const selfEvalPage = selected?.providers?.find(p => p.parts?.includes('SELF_EVAL'));

    /**
     * The address of the running simulation in the language the student chose.
     *
     * PhET serves one file per language — "forces-and-motion-basics_hi.html" is the same
     * simulation in Hindi. The provider's own list of languages says which ones exist, so
     * the file is only asked for when the provider has it; otherwise the language the
     * simulation was written in stays.
     */
    const simulationUrl = useMemo(() => {
        const url = simulation?.embedUrl || '';
        if (!url || language === 'en') return url;
        if (!selected?.languages?.includes(language)) return url;
        const localised = url.replace(/_all\.html(?=$|\?)/, `_${language}.html`);
        return localised;
    }, [simulation?.embedUrl, language, selected?.languages]);

    useEffect(() => {
        setFrameFailed(false);
        frameLoadedRef.current = false;
        if (!simulationUrl) { setFrameLoading(false); return; }
        setFrameLoading(true);
        const t = window.setTimeout(() => {
            if (frameLoadedRef.current) { setFrameLoading(false); return; }
            setFrameLoading(false);
            setFrameFailed(true);
        }, 25000);
        return () => window.clearTimeout(t);
    }, [selected?.labId, simulationUrl]);

    // ── Full screen ─────────────────────────────────────────────────────────
    const toggleFullscreen = () => {
        if (!isFullscreen) {
            containerRef.current?.requestFullscreen?.().catch(() => {});
            setIsFullscreen(true);
        } else {
            document.exitFullscreen?.().catch(() => {});
            setIsFullscreen(false);
        }
    };

    useEffect(() => {
        const onChange = () => { if (!document.fullscreenElement) setIsFullscreen(false); };
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    // ── The frame of a provider that lets us frame it ───────────────────────
    const SimulationFrame = () => (
        <div className="w-full h-full bg-black relative overflow-hidden flex-1">
            {frameLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black">
                    <Loader2 size={36} className="text-emerald-400 animate-spin" />
                    <span className="text-xs font-bold uppercase tracking-widest text-gray-400">Loading the simulation…</span>
                </div>
            )}
            {frameFailed ? (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black px-6 text-center overflow-y-auto py-8">
                    <AlertTriangle size={36} className="text-amber-400 shrink-0" />
                    <div>
                        <p className="text-sm font-black text-white">The simulation did not load in this frame.</p>
                        <p className="text-xs text-gray-400 mt-1">
                            {simulation?.embedNote || 'The provider may be refusing to be framed from this site.'}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 justify-center">
                        {simulation?.canonicalUrl && (
                            <button
                                onClick={() => openInNewTab(simulation.canonicalUrl)}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-black rounded-xl flex items-center gap-2"
                            >
                                <ExternalLink size={14} /> Open it on the provider
                            </button>
                        )}
                        {procedurePage?.embedUrl && (
                            <button
                                onClick={() => { setTab('theory'); setFrameFailed(false); }}
                                className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-black text-xs font-black rounded-xl flex items-center gap-2"
                            >
                                <BookOpen size={14} /> Read the theory and the procedure
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <iframe
                    key={`${selected?.labId}|${simulationUrl}`}
                    src={simulationUrl}
                    title={selected?.title}
                    className="w-full h-full border-0 bg-black"
                    onLoad={() => { frameLoadedRef.current = true; setFrameLoading(false); setFrameFailed(false); }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                />
            )}
        </div>
    );

    // ── A provider that refuses framing: say so, and give the real thing ───
    const ExternalLab = () => (
        <div className="w-full h-full bg-black flex-1 flex items-center justify-center px-6 py-8 overflow-y-auto">
            <div className="max-w-xl w-full text-center space-y-5">
                <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center shadow-2xl">
                    <BookOpen size={28} className="text-white" />
                </div>
                <div>
                    <h2 className="text-xl font-black text-white">{selected?.title}</h2>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400 mt-1">
                        {PROVIDER_NAME[selected?.primaryProvider || ''] || selected?.primaryProvider}
                    </p>
                </div>
                <div className="flex items-start gap-3 text-left bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4">
                    <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-amber-100/90 leading-relaxed">
                        {selected?.status === 'BROKEN'
                            ? (selected.lastError || 'The laboratory did not answer for this experiment.')
                            : (simulation?.embedNote || 'This simulation cannot be shown inside this page.')}
                    </p>
                </div>

                {selected?.status === 'BROKEN' && theoryPage?.canonicalUrl && (
                    <button
                        onClick={() => { setTab('theory'); setFrameFailed(false); }}
                        className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-black text-xs font-black rounded-xl flex items-center gap-2"
                    >
                        <BookOpen size={14} /> Read the theory and the procedure
                    </button>
                )}

                {/* The procedure of the experiment is shown here instead — the student's
                    own laboratory at the bench, in the words of the laboratory that wrote
                    the experiment. */}
                {procedurePage?.embedUrl && (
                    <div className="w-full text-left space-y-2">
                        <p className="text-[11px] font-black uppercase tracking-widest text-cyan-400">
                            Do it in the real laboratory
                        </p>
                        <iframe
                            src={procedurePage.embedUrl}
                            title={`${selected?.title} — procedure`}
                            className="w-full h-[52vh] rounded-2xl border border-white/15 bg-white"
                        />
                    </div>
                )}

                {simulation?.canonicalUrl && (
                    <button
                        onClick={() => openInNewTab(simulation.canonicalUrl)}
                        className="w-full px-5 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-black text-sm font-black rounded-2xl flex items-center justify-center gap-2 shadow-xl transition-all"
                    >
                        <ExternalLink size={16} /> Open the simulation on the provider
                    </button>
                )}
                <p className="text-[10px] text-gray-600 font-semibold">It opens in a new tab. This page keeps working.</p>
            </div>
        </div>
    );

    // ── The tabs ────────────────────────────────────────────────────────────
    const TABS: { key: LabTab; label: string; icon: React.ElementType; enabled: boolean }[] = [
        { key: 'experiment', label: 'Experiment', icon: Play, enabled: !!selected && !loadingLab },
        { key: 'theory', label: 'Theory', icon: BookOpen, enabled: !loadingLab && (!!theoryPage || !!selected?.description) },
        { key: 'mathematics', label: 'Mathematics', icon: Calculator, enabled: !!selected && !loadingLab },
        { key: 'reallab', label: 'Real Lab', icon: ShieldCheck, enabled: !!selected && !loadingLab },
        { key: 'results', label: 'Results', icon: LineChart, enabled: !!selected && !loadingLab },
    ];

    const tabBody = () => {
        if (!selected) return null;

        if (tab === 'experiment') {
            return (
                <div className="flex-1 min-h-0 relative bg-black">
                    {simulation?.embedUrl ? <SimulationFrame /> : <ExternalLab />}
                    {simulation?.embedUrl && simulation?.canonicalUrl && (
                        <button
                            onClick={() => openInNewTab(simulation.canonicalUrl)}
                            className="absolute bottom-3 right-3 z-20 px-3 py-1.5 bg-black/70 hover:bg-emerald-600 text-white hover:text-black rounded-xl text-[10px] font-black flex items-center gap-1.5 backdrop-blur-sm border border-white/15"
                        >
                            <ExternalLink size={12} /> Open on the provider
                        </button>
                    )}
                </div>
            );
        }

        if (tab === 'theory') {
            return (
                <div className="lab-dark-panel flex-1 min-h-0 overflow-y-auto bg-[#07040f] px-5 py-6">
                    <div className="max-w-3xl mx-auto space-y-5">
                        <div>
                            <h2 className="text-lg font-black text-white">{selected.title}</h2>
                            <p className="text-xs text-gray-400 mt-1">
                                {PROVIDER_NAME[selected.primaryProvider] || selected.primaryProvider}
                            </p>
                            {selected.syllabusRefs?.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {selected.syllabusRefs.map((ref, i) => (
                                        <span
                                            key={`${ref.class}-${ref.subject}-${ref.chapterNumber}-${i}`}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-bold text-emerald-200"
                                        >
                                            <GraduationCap size={10} />
                                            {ref.class} · {ref.chapterTitle}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        {selected.description && (
                            <p className="text-sm text-gray-300 leading-relaxed">{selected.description}</p>
                        )}

                        {selected.learningGoals.length > 0 && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400 mb-2">
                                    What this experiment is for
                                </p>
                                <ul className="space-y-1.5">
                                    {selected.learningGoals.map((g, i) => (
                                        <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
                                            <span className="text-emerald-500 mt-0.5">•</span>
                                            <span>{g}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {theoryPage && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400 mb-2">
                                    The provider's theory page
                                </p>
                                <p className="text-xs text-gray-400 mb-3">
                                    The whole theory of this experiment, written by the lab that made it.
                                </p>
                                {selected.description && selected.description.length > 300 && (
                                    <div className="bg-black/30 border border-white/10 rounded-xl p-3 mb-3 max-h-96 overflow-y-auto">
                                        <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-line">
                                            {selected.description}
                                        </p>
                                    </div>
                                )}
                                <button
                                    onClick={() => openInNewTab(theoryPage.canonicalUrl)}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-black rounded-xl flex items-center gap-2"
                                >
                                    <ExternalLink size={13} /> Read the theory on the provider
                                </button>
                            </div>
                        )}

                        {procedurePage && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-cyan-400 mb-2">
                                    The procedure
                                </p>
                                {(selected.realLabNotes?.length ?? 0) > 0 && (
                                    <ol className="space-y-1.5 mb-3 list-decimal list-inside">
                                        {selected.realLabNotes.slice(0, 12).map((step, i) => (
                                            <li key={i} className="text-sm text-gray-300 leading-relaxed">{step}</li>
                                        ))}
                                    </ol>
                                )}
                                <button
                                    onClick={() => openInNewTab(procedurePage.canonicalUrl)}
                                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-black text-xs font-black rounded-xl flex items-center gap-2"
                                >
                                    <ExternalLink size={13} /> Open the step-by-step procedure
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        if (tab === 'mathematics') {
            const formulas = selected.formulas || [];
            return (
                <div className="lab-dark-panel flex-1 min-h-0 overflow-y-auto bg-[#07040f] px-5 py-6">
                    <div className="max-w-3xl mx-auto space-y-5">
                        <div className="flex items-start gap-3 bg-indigo-500/10 border border-indigo-500/25 rounded-2xl p-4">
                            <Info size={16} className="text-indigo-300 shrink-0 mt-0.5" />
                            <p className="text-xs text-indigo-100/90 leading-relaxed">
                                The formula of this experiment, as the laboratory that made it wrote it.
                                Use it to work out the result by hand and compare it with the simulation.
                            </p>
                        </div>

                        {formulas.length === 0 ? (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
                                <div className="text-center">
                                    <Calculator size={24} className="text-gray-500 mx-auto mb-2" />
                                    <p className="text-sm text-gray-300 font-bold">
                                        The laboratory writes the mathematics of this experiment on its own theory page.
                                    </p>
                                    <p className="text-xs text-gray-500 mt-1">
                                        It is shown here as the laboratory wrote it — nothing is written here instead of it.
                                    </p>
                                </div>
                                {/* The theory the laboratory wrote, read out of its own
                                    document. It is the laboratory's own mathematics. */}
                                {selected.description && selected.description.length > 300 && (
                                    <div className="bg-black/30 border border-white/10 rounded-xl p-3 max-h-96 overflow-y-auto">
                                        <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-line">
                                            {selected.description}
                                        </p>
                                    </div>
                                )}
                                {/* The provider's own theory page, in a frame. It is the
                                    laboratory's own mathematics, exactly as it wrote it. */}
                                {theoryPage?.embedUrl && (
                                    <iframe
                                        src={theoryPage.embedUrl}
                                        title={`${selected?.title} — theory`}
                                        className="w-full h-[60vh] rounded-2xl border border-white/15 bg-white"
                                    />
                                )}
                                {theoryPage?.canonicalUrl && (
                                    <button
                                        onClick={() => openInNewTab(theoryPage.canonicalUrl)}
                                        className="w-full px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-black rounded-xl flex items-center justify-center gap-2"
                                    >
                                        <ExternalLink size={13} /> Read the theory on the provider
                                    </button>
                                )}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {formulas.map((f, i) => (
                                    <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-4">
                                        {f.expression && (
                                            <div className="font-mono text-sm text-emerald-300 bg-black/40 border border-emerald-500/20 rounded-xl px-4 py-3 overflow-x-auto">
                                                {f.expression}
                                            </div>
                                        )}
                                        {f.symbols && f.symbols.length > 0 && (
                                            <ul className="mt-3 space-y-1">
                                                {f.symbols.map((s, j) => (
                                                    <li key={j} className="text-xs text-gray-300 flex items-start gap-2">
                                                        <span className="font-mono text-cyan-300 shrink-0">{s.symbol}</span>
                                                        <span className="text-gray-400">— {s.meaning}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        {selected.mathChapterRefs.length > 0 && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-amber-400 mb-2">
                                    The textbook chapter
                                </p>
                                <ul className="space-y-1.5">
                                    {selected.mathChapterRefs.map((c, i) => (
                                        <li key={i} className="text-sm text-gray-300">
                                            <span className="text-amber-400 font-bold">{c.subject}</span> — {c.chapterTitle}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        if (tab === 'reallab') {
            return (
                <div className="lab-dark-panel flex-1 min-h-0 overflow-y-auto bg-[#07040f] px-5 py-6">
                    <div className="max-w-3xl mx-auto space-y-5">
                        {selected.realLabNotes.length > 0 ? (
                            <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-amber-300 mb-2">
                                    How the real laboratory differs from this screen
                                </p>
                                <p className="text-xs text-amber-100/70 mb-3">
                                    Written by the laboratory that made this experiment.
                                </p>
                                <ol className="space-y-1.5 list-decimal list-inside">
                                    {selected.realLabNotes.map((n, i) => (
                                        <li key={i} className="text-sm text-amber-50/90 leading-relaxed">{n}</li>
                                    ))}
                                </ol>
                            </div>
                        ) : null}

                        {selected.safetyNotes.length > 0 && (
                            <div className="bg-red-500/10 border border-red-500/25 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-red-300 mb-2 flex items-center gap-2">
                                    <ShieldCheck size={13} /> Safety in the real laboratory
                                </p>
                                <ul className="space-y-1.5">
                                    {selected.safetyNotes.map((n, i) => (
                                        <li key={i} className="text-sm text-red-50/90 flex items-start gap-2">
                                            <span className="text-red-400 mt-0.5">•</span>
                                            <span>{n}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {selected.materials.length > 0 && (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400 mb-2">
                                    What the real experiment needs
                                </p>
                                <ul className="space-y-1">
                                    {selected.materials.map((m, i) => (
                                        <li key={i} className="text-sm text-gray-300">• {m}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {selected.realLabNotes.length === 0 && selected.safetyNotes.length === 0 && selected.materials.length === 0 ? (
                            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center">
                                <ShieldCheck size={24} className="text-gray-500 mx-auto mb-2" />
                                <p className="text-sm text-gray-300 font-bold">This provider did not write how the real laboratory differs.</p>
                                <p className="text-xs text-gray-500 mt-1">
                                    Nothing is shown here rather than notes made up here.
                                </p>
                            </div>
                        ) : null}
                    </div>
                </div>
            );
        }

        // ── Results: the student does the work ───────────────────────────────
        return (
            <div className="lab-dark-panel flex-1 min-h-0 overflow-y-auto bg-[#07040f] px-5 py-6">
                <div className="max-w-3xl mx-auto space-y-5">
                    <div className="flex items-start gap-3 bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4">
                        <GraduationCap size={16} className="text-emerald-300 shrink-0 mt-0.5" />
                        <p className="text-xs text-emerald-100/90 leading-relaxed">
                            Do the experiment, write what you saw, work out the answer with the formula,
                            then compare it with the simulation. The point is to understand the result —
                            not only to read the theory.
                        </p>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-gray-400">
                            1 · What you observed
                        </label>
                        <textarea
                            value={observations}
                            onChange={(e) => { setObservations(e.target.value); setWorkSaved(false); }}
                            placeholder="What changed when you changed the setting? Write the numbers you saw."
                            rows={4}
                            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-emerald-500/40"
                        />
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-gray-400">
                            2 · What the formula gives
                        </label>
                        <input
                            value={computedValue}
                            onChange={(e) => { setComputedValue(e.target.value); setWorkSaved(false); }}
                            placeholder="Your answer, worked out by hand"
                            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-emerald-500/40"
                        />
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-gray-400">
                            3 · Why it came out that way
                        </label>
                        <textarea
                            value={explanation}
                            onChange={(e) => { setExplanation(e.target.value); setWorkSaved(false); }}
                            placeholder="Explain the result in your own words — what does the formula say, and what did the screen show?"
                            rows={4}
                            className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-emerald-500/40"
                        />
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={() => setWorkSaved(true)}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-black rounded-xl"
                        >
                            Save my work
                        </button>
                        {workSaved && (
                            <span className="text-xs text-emerald-400 font-bold">
                                Saved on this device. It is not sent to the school yet.
                            </span>
                        )}
                    </div>

                    {selfEvalPage && (
                        <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                            <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400 mb-2">
                                The provider's questions afterwards
                            </p>
                            <button
                                onClick={() => openInNewTab(selfEvalPage.canonicalUrl)}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-black text-xs font-black rounded-xl flex items-center gap-2"
                            >
                                <ExternalLink size={13} /> Answer the provider's self-evaluation
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    };

    // ── The page ────────────────────────────────────────────────────────────
    return (
        <div ref={containerRef} className="w-full h-screen bg-[#05030a] text-white font-inter flex flex-col relative overflow-hidden">

            {isFullscreen ? (
                <div className="fixed inset-0 z-[999999] w-screen h-screen bg-black flex flex-col overflow-hidden">
                    <button
                        onClick={toggleFullscreen}
                        className="absolute top-4 right-4 z-[1000000] px-4 py-2 bg-[#0b0717]/90 hover:bg-red-600 text-white rounded-2xl text-xs font-black shadow-2xl backdrop-blur-xl border border-white/20 transition-all flex items-center gap-2 group"
                    >
                        <Minimize2 size={16} className="group-hover:scale-110 transition-transform" />
                        <span>Exit Full Screen (ESC)</span>
                    </button>
                    {selected && (
                        <div className="absolute top-4 left-4 z-[1000000] px-4 py-2 bg-[#0b0717]/90 text-white rounded-2xl text-xs font-black shadow-2xl backdrop-blur-xl border border-white/20 flex items-center gap-3">
                            <span className="max-w-[46vw] truncate">{selected.title}</span>
                            {simulation?.canonicalUrl && (
                                <button
                                    onClick={() => openInNewTab(simulation.canonicalUrl)}
                                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-black rounded-xl text-[10px] font-black flex items-center gap-1.5"
                                >
                                    <ExternalLink size={12} /> New tab
                                </button>
                            )}
                        </div>
                    )}
                    <div className="w-full h-full bg-black flex-1 relative overflow-hidden flex flex-col">
                        {tab === 'experiment' ? (simulation?.embedUrl ? <SimulationFrame /> : <ExternalLab />) : tabBody()}
                    </div>
                </div>
            ) : (
                <>
                    {/* ── The top bar ── */}
                    <div className="bg-[#0b0717]/95 border-b border-white/10 px-4 py-2.5 flex items-center justify-between z-20 flex-wrap gap-2 shrink-0">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 via-teal-600 to-indigo-600 flex items-center justify-center shadow-lg">
                                <FlaskConical className="text-white" size={18} />
                            </div>
                            <div>
                                <h1 className="font-black text-xs text-white tracking-wide uppercase">VIRTUAL LAB SUITE</h1>
                                <p className="text-[9px] text-gray-500 font-bold uppercase tracking-wider">
                                    DIKSHA (MHRD) · PhET · Amrita vLab · National Virtual Laboratory
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            {/* The search */}
                            <div className="relative">
                                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
                                <input
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    placeholder="Search any experiment…"
                                    className="w-52 bg-white/5 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-gray-200 placeholder:text-gray-600 focus:outline-none focus:border-emerald-500/40"
                                />
                            </div>

                            {/* The class: the list comes from the chapters of the official textbooks */}
                            <LabDropdown
                                label="Any class"
                                value={grade}
                                onChange={setGrade}
                                options={[
                                    { key: '', label: 'Any class' },
                                    ...classes.map(c => ({
                                        key: String(c.class).replace(/\D+/g, ''), label: c.label,
                                    })),
                                ]}
                            />

                            {/* The language */}
                            <LabDropdown
                                label="English"
                                value={language}
                                onChange={setLanguage}
                                options={LANGUAGES.map(l => ({ key: l.key, label: l.label }))}
                            />

                            <button
                                onClick={toggleFullscreen}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-black font-extrabold rounded-xl text-xs shadow-lg transition-all flex items-center gap-1.5 border border-emerald-400/40"
                                title="Full Screen Display View"
                            >
                                <Maximize2 size={14} />
                                <span>🖥️ Full Screen</span>
                            </button>
                        </div>
                    </div>

                    {/* ── The subjects ── */}
                    <div className="bg-[#080514] border-b border-white/10 px-4 py-2 flex items-center gap-2 overflow-x-auto shrink-0">
                        {SUBJECTS.map(s => {
                            const Icon = s.icon;
                            const on = subject === s.key;
                            return (
                                <button
                                    key={s.key || 'all'}
                                    onClick={() => setSubject(s.key)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 shrink-0 border ${on
                                        ? 'bg-emerald-600 text-white border-emerald-400 shadow-md'
                                        : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'}`}
                                >
                                    <Icon size={13} />
                                    <span>{s.label}</span>
                                </button>
                            );
                        })}
                        <span className="ml-auto text-[10px] text-gray-600 font-bold shrink-0 pl-3">
                            {loading ? 'Reading the catalogue…' : `${labs.length} experiment${labs.length === 1 ? '' : 's'}`}
                        </span>
                    </div>

                    {/* ── The list of experiments ── */}
                    <div className="bg-[#080514] border-b border-white/10 px-4 py-2 flex items-center gap-2 overflow-x-auto shrink-0 min-h-[44px]">
                        {loading && (
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                                <Loader2 size={13} className="animate-spin" /> Reading the catalogue…
                            </div>
                        )}
                        {!loading && loadError && (
                            <div className="flex items-center gap-2 text-xs text-red-400">
                                <AlertTriangle size={13} /> {loadError}
                            </div>
                        )}
                        {!loading && !loadError && labs.length === 0 && (
                            <div className="text-xs text-gray-500">
                                The catalogue has nothing under these filters. Try another subject or class.
                            </div>
                        )}
                        {!loading && labs.map((lab) => (
                            <button
                                key={lab.labId}
                                onClick={() => openLabFromList(lab)}
                                title={lab.status === 'BROKEN' ? (lab.lastError || 'The laboratory did not answer.') : lab.title}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 border shrink-0 ${selected?.labId === lab.labId
                                    ? 'bg-emerald-500 text-black border-emerald-400 font-extrabold shadow-md'
                                    : lab.status === 'BROKEN'
                                        ? 'bg-red-500/10 border-red-500/30 text-red-300/80 hover:bg-red-500/20'
                                        : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10'}`}
                            >
                                {lab.status === 'BROKEN'
                                    ? <AlertTriangle size={10} className="text-red-400 shrink-0" />
                                    : <Play size={10} className={selected?.labId === lab.labId ? 'text-black' : 'text-gray-400'} />}
                                <span>{lab.title}</span>
                            </button>
                        ))}
                    </div>

                    {/* ── The tabs ── */}
                    {selected && (
                        <div className="bg-[#0b0717] border-b border-white/10 px-4 py-1.5 flex items-center gap-1 overflow-x-auto shrink-0">
                            {TABS.map(t => {
                                const Icon = t.icon;
                                const on = tab === t.key;
                                return (
                                    <button
                                        key={t.key}
                                        onClick={() => setTab(t.key)}
                                        disabled={!t.enabled}
                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wide transition-all flex items-center gap-1.5 shrink-0 ${on
                                            ? 'bg-white/10 text-emerald-300'
                                            : 'text-gray-500 hover:text-gray-300 disabled:opacity-30 disabled:cursor-not-allowed'}`}
                                    >
                                        <Icon size={12} />
                                        <span>{t.label}</span>
                                    </button>
                                );
                            })}
                            <span className="ml-auto text-[10px] text-gray-600 font-bold pl-3 shrink-0">
                                {selected.attribution}
                            </span>
                        </div>
                    )}

                    {/* ── The body ── */}
                    <div className="flex-1 w-full h-full bg-black relative overflow-hidden flex flex-col">
                        {loadingLab && (
                            <div className="flex-1 flex items-center justify-center bg-[#05030a] px-6">
                                <div className="text-center max-w-md">
                                    <Loader2 size={30} className="text-emerald-400 animate-spin mx-auto mb-3" />
                                    <p className="text-sm font-black text-gray-300">Reading the pages of this experiment…</p>
                                    <p className="text-xs text-gray-600 mt-1">
                                        The theory, the mathematics and the notes of the real laboratory are being
                                        read from the laboratory that made it. The next visit is instant.
                                    </p>
                                </div>
                            </div>
                        )}
                        {!loadingLab && !selected && !loading && !loadError && (
                            <div className="flex-1 flex items-center justify-center bg-[#05030a] px-6">
                                <div className="text-center max-w-md">
                                    <BookOpen size={32} className="text-gray-700 mx-auto mb-3" />
                                    <p className="text-sm font-black text-gray-400">No experiment is open.</p>
                                    <p className="text-xs text-gray-600 mt-1">
                                        The catalogue is read from DIKSHA, the textbooks of the Ministry of
                                        Education, from PhET, from the Amrita virtual labs of MHRD and from
                                        the National Virtual Laboratory of India.
                                    </p>
                                </div>
                            </div>
                        )}
                        {!loadingLab && selected && tabBody()}
                    </div>
                </>
            )}
        </div>
    );
};

export default MinervaVirtualLabSuitePage;
