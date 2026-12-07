import { useEffect, useState } from "react"
import { ArrowLeft, Save, Play, CheckCircle, Code, Layers, FileText } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Link, useNavigate, useParams } from "react-router-dom"

// The details of one of my projects, as the server has them. The title and the requirements can be
// changed (the requirements only before the build starts); the status, the plan and the files are the
// server's. A new project is started in the Builder, so /projects/new goes there.

const token = () => localStorage.getItem('fbrts_token') || '';
const EDITABLE_REQUIREMENTS = ['DRAFT', 'AWAITING_APPROVAL', 'FAILED'];

const stackOf = (s: any): string[] => {
    if (!s) return [];
    if (Array.isArray(s)) return s.map(String).filter(Boolean);
    if (typeof s === 'object') return Object.entries(s).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`).filter(x => !/:\s*$/.test(x));
    return [String(s)];
};
const stepText = (t: any) => typeof t === 'string' ? t : String(t?.title || t?.task || t?.name || t?.description || '');
const stepDone = (t: any) => typeof t === 'object' && t && (t.completed === true || /^(done|completed)$/i.test(String(t.status || '')));

export default function ProjectEdit() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [project, setProject] = useState<any>(null);
    const [title, setTitle] = useState('');
    const [requirements, setRequirements] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState('');

    useEffect(() => {
        if (id === 'new') { navigate('/builder', { replace: true }); return; }
        (async () => {
            try {
                const res = await fetch(`/api/collage-project/${id}`, { headers: { Authorization: `Bearer ${token()}` } });
                const d = await res.json().catch(() => ({}));
                if (!res.ok || !d.success) { setError(d.message || `The server answered ${res.status}.`); return; }
                setProject(d.project);
                setTitle(d.project.title || '');
                setRequirements(d.project.requirements || '');
            } catch { setError('The server did not answer.'); }
        })();
    }, [id]);

    const save = async () => {
        if (!project) return;
        setSaving(true);
        setSaved('');
        const body: any = { title };
        if (EDITABLE_REQUIREMENTS.includes(project.status) && requirements !== project.requirements) body.requirements = requirements;
        try {
            const res = await fetch(`/api/collage-project/${project._id}/details`, {
                method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.success) setSaved(`✗ ${d.message || `The server answered ${res.status}.`}`);
            else { setProject(d.project); setSaved('✓ Saved'); }
        } catch { setSaved('✗ The server did not answer.'); }
        setSaving(false);
    };

    if (error) {
        return (
            <div className="text-white max-w-3xl mx-auto py-10 space-y-4">
                <Link to="/projects" className="text-sm text-indigo-300 inline-flex items-center gap-1"><ArrowLeft size={16} /> My projects</Link>
                <div data-testid="project-error" className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-200 text-sm">{error}</div>
            </div>
        );
    }
    if (!project) return <div className="text-gray-400 text-sm py-10 text-center">Loading the project…</div>;

    const stack = stackOf(project.technologyStack);
    const plan: any[] = Array.isArray(project.todoList) ? project.todoList : [];
    const canEditRequirements = EDITABLE_REQUIREMENTS.includes(project.status);

    return (
        <div className="text-white max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-5 duration-500">
            <header className="flex items-center justify-between border-b border-gray-800 pb-6 gap-4">
                <div className="flex items-center gap-4 flex-1 min-w-0">
                    <Link to="/projects" className="p-2 hover:bg-gray-800 rounded-lg transition-colors text-gray-400 hover:text-white">
                        <ArrowLeft size={20} />
                    </Link>
                    <div className="flex-1 min-w-0">
                        <input
                            data-testid="project-title"
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            className="text-2xl font-bold bg-transparent border-none outline-none focus:ring-0 placeholder-gray-600 w-full"
                            placeholder="Project title"
                        />
                        <p className="text-gray-400 text-sm">Status: <span data-testid="project-status" className="text-orange-400">{project.status}</span>{project.field ? ` • ${project.field}` : ''}{project.type ? ` • ${project.type}` : ''}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {saved && <span data-testid="project-saved" className={`text-xs ${saved.startsWith('✓') ? 'text-emerald-400' : 'text-rose-400'}`}>{saved}</span>}
                    <Button data-testid="project-save" onClick={save} disabled={saving || !title.trim()} className="bg-indigo-600 hover:bg-indigo-700"><Save className="w-4 h-4 mr-2" /> {saving ? 'Saving…' : 'Save'}</Button>
                </div>
            </header>

            <div className="grid lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                    <section className="bg-gray-900/40 border border-gray-800 rounded-xl p-6 space-y-4">
                        <div className="flex items-center gap-2 font-bold text-gray-300 uppercase tracking-widest text-xs">
                            <FileText size={14} /> Requirements
                        </div>
                        <textarea
                            data-testid="project-requirements"
                            value={requirements}
                            onChange={(e) => setRequirements(e.target.value)}
                            disabled={!canEditRequirements}
                            className="w-full bg-black/50 border border-gray-700 rounded-lg p-3 text-sm focus:border-indigo-500 outline-none min-h-[140px] disabled:opacity-60"
                        />
                        {!canEditRequirements && <p className="text-xs text-gray-500">The build has started, so the requirements stay as they were.</p>}
                    </section>

                    <section className="bg-gray-900/40 border border-gray-800 rounded-xl p-6">
                        <div className="flex items-center gap-2 font-bold text-gray-300 uppercase tracking-widest text-xs mb-4">
                            <CheckCircle size={14} /> Build plan
                        </div>
                        {plan.length === 0 ? (
                            <p className="text-sm text-gray-500">No plan yet: it is made when the build starts.</p>
                        ) : (
                            <ol className="space-y-2">
                                {plan.map((t, i) => (
                                    <li key={i} className="flex items-center gap-3 p-3 bg-black/30 rounded-lg border border-gray-800/50 text-sm">
                                        <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] ${stepDone(t) ? 'bg-indigo-600 border-indigo-600' : 'border-gray-600'}`}>{stepDone(t) ? '✓' : i + 1}</span>
                                        <span data-testid="project-step" className={stepDone(t) ? 'text-gray-500 line-through' : ''}>{stepText(t)}</span>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </section>
                </div>

                <div className="space-y-6">
                    <div className="bg-gray-900/40 border border-gray-800 rounded-xl p-6">
                        <div className="flex items-center gap-2 font-bold text-gray-300 uppercase tracking-widest text-xs mb-4">
                            <Layers size={14} /> Tech stack
                        </div>
                        {stack.length === 0 ? <p className="text-sm text-gray-500">Not chosen yet.</p> : (
                            <div className="flex flex-wrap gap-2">
                                {stack.map(t => <span key={t} className="px-3 py-1.5 rounded-md text-xs font-medium border bg-indigo-600/20 border-indigo-500 text-indigo-300">{t}</span>)}
                            </div>
                        )}
                    </div>

                    <div className="bg-gray-900/40 border border-gray-800 rounded-xl p-6 text-xs text-gray-400 space-y-1">
                        <div className="flex items-center gap-2 font-bold text-gray-300 uppercase tracking-widest mb-2"><Code size={14} /> Files</div>
                        {project.status === 'COMPLETED' ? <a className="text-indigo-300 underline" href={`/projects/live/${project._id}`}>See and download the files on the live build page</a> : <p>No files yet.</p>}
                    </div>

                    <Link to={`/projects/live/${project._id}`} className="block w-full">
                        <Button className="w-full py-6 text-lg bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-900/20">
                            <Play className="w-5 h-5 mr-2 fill-current" /> Open the live build
                        </Button>
                    </Link>
                </div>
            </div>
        </div>
    )
}
