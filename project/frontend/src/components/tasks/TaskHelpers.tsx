import { useEffect, useState } from 'react';
import { sanitizeExternalUrl } from '@/utils/url';

// Two helpers on a roadmap task, both from the server:
//  - the worked answer, written by the AI from a named source; every step shows the sentence of
//    the source it rests on (steps the server could not find in the source were dropped);
//  - public 3D models from Sketchfab's open search for the task's words.
// Nothing is shown that the server did not return.

const token = () => localStorage.getItem('fbrts_token') || '';

export function TaskSolutionPanel({ task, onSaved }: { task: any; onSaved?: (solution: any) => void }) {
    const [solution, setSolution] = useState<any>(task?.solution || null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { setSolution(task?.solution || null); setError(''); }, [task?._id]);

    const ask = async () => {
        setBusy(true);
        setError('');
        try {
            const res = await fetch(`/api/tasks/${task._id}/solution`, { method: 'POST', headers: { Authorization: `Bearer ${token()}` } });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.success) setError(d.message || `The server answered ${res.status}.`);
            else { setSolution(d.solution); onSaved?.(d.solution); }
        } catch { setError('The server did not answer.'); }
        setBusy(false);
    };

    return (
        <div data-testid="task-solution" className="bg-white/[0.01] border border-white/5 rounded-3xl p-5 space-y-3 font-inter">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold text-gray-200 uppercase tracking-wider">Answer with source</h3>
                <button data-testid="task-solution-ask" onClick={ask} disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold">
                    {busy ? 'Reading the source…' : solution ? 'Make again' : 'Show the answer'}
                </button>
            </div>
            {error && <div data-testid="task-solution-error" className="text-xs text-rose-300">{error}</div>}
            {!solution && !error && <p className="text-xs text-gray-500">The AI writes the answer only from a source page it reads first, and every step is checked against that page.</p>}
            {solution?.status === 'NO_SOURCE' && <p data-testid="task-solution-none" className="text-xs text-amber-300">{solution.note || 'No checked source was found, so no answer is given.'}</p>}
            {solution?.status === 'CHECKED' && (
                <>
                    <p className="text-[11px] text-amber-300">AI ka hal — har step neeche diye source ki line se jaancha gaya hai. Teacher ka jawab nahi.</p>
                    <ol className="space-y-3">
                        {solution.steps.map((s: any, i: number) => {
                            const src = solution.sources?.[s.source - 1];
                            return (
                                <li key={i} data-testid="task-solution-step" className="text-xs text-gray-200 space-y-1">
                                    <div><span className="font-bold text-indigo-300 mr-1">{i + 1}.</span>{s.text}</div>
                                    <blockquote className="border-l-2 border-emerald-500/40 pl-3 text-[11px] text-gray-400 italic">
                                        “{s.quote}”{src && <> — <a className="underline text-emerald-300 not-italic" href={sanitizeExternalUrl(src.url)} target="_blank" rel="noopener noreferrer">{src.title}{src.source ? ` (${src.source})` : ''}</a></>}
                                    </blockquote>
                                </li>
                            );
                        })}
                    </ol>
                    {solution.dropped > 0 && <p className="text-[10px] text-gray-500">{solution.dropped} step(s) the source did not back were left out.</p>}
                </>
            )}
        </div>
    );
}

export function Task3DPanel({ task }: { task: any }) {
    const [models, setModels] = useState<any[] | null>(null);
    const [message, setMessage] = useState('');
    const [open, setOpen] = useState<string>('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { setModels(null); setMessage(''); setOpen(''); }, [task?._id]);

    const load = async () => {
        setBusy(true);
        setMessage('');
        try {
            const res = await fetch(`/api/tasks/${task._id}/models3d`, { headers: { Authorization: `Bearer ${token()}` } });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.success) { setMessage(d.message || `The server answered ${res.status}.`); setModels([]); }
            else { setModels(d.models || []); setMessage(d.message || ''); }
        } catch { setMessage('The server did not answer.'); setModels([]); }
        setBusy(false);
    };

    return (
        <div data-testid="task-3d" className="bg-white/[0.01] border border-white/5 rounded-3xl p-5 space-y-3 font-inter">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-bold text-gray-200 uppercase tracking-wider">3D models (Sketchfab)</h3>
                <button data-testid="task-3d-load" onClick={load} disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-40 text-xs font-bold text-indigo-300">
                    {busy ? 'Searching…' : models ? 'Search again' : 'Find 3D models'}
                </button>
            </div>
            {message && <p data-testid="task-3d-message" className="text-xs text-gray-400">{message}</p>}
            {models && models.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {models.map(m => (
                        <button key={m.uid} data-testid="task-3d-model" onClick={() => setOpen(open === m.uid ? '' : m.uid)}
                            className={`text-left rounded-xl border overflow-hidden ${open === m.uid ? 'border-indigo-400' : 'border-white/10'}`}>
                            {m.thumbnail && <img src={m.thumbnail} alt="" className="w-full h-24 object-cover" loading="lazy" referrerPolicy="no-referrer" />}
                            <div className="p-2 text-[11px] text-gray-200 truncate">{m.name}</div>
                            {m.author && <div className="px-2 pb-2 text-[10px] text-gray-500 truncate">by {m.author}</div>}
                        </button>
                    ))}
                </div>
            )}
            {open && (
                <div className="space-y-1">
                    <iframe title="3D model" src={`https://sketchfab.com/models/${open}/embed`} className="w-full h-72 rounded-xl border border-white/10"
                        allow="autoplay; fullscreen; xr-spatial-tracking" sandbox="allow-scripts allow-same-origin allow-popups" />
                    <a className="text-[10px] underline text-gray-400" href={`https://sketchfab.com/3d-models/${open}`} target="_blank" rel="noopener noreferrer">Open on Sketchfab</a>
                </div>
            )}
        </div>
    );
}
