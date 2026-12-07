import { useEffect, useState } from 'react';

// A teacher checks the written answers of the students of their own school.
// The AI's marks are only a suggestion ("AI ka andaaza, teacher jaanchega"); the teacher's marks
// replace them and the server works out the totals again. Everything shown comes from the server.

const API = '/api/future-education/exam-review';
const token = () => localStorage.getItem('fbrts_token') || '';
const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` });

type Row = { id: string; student: string; title: string; subject: string; total_marks: number; total_obtained: number; percentage: number; grade: string; review_status: string; pending: number; submitted_at: string };

const SOURCE_TEXT: Record<string, string> = {
    KEY: 'Answer key',
    AI_ESTIMATE: 'AI ka andaaza, teacher jaanchega',
    NOT_GRADED: 'Not graded (the AI did not answer)',
    TEACHER: 'Checked by teacher',
};

export default function TeacherExamReviewPage() {
    const [rows, setRows] = useState<Row[]>([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState<{ exam: any; student: { name: string } } | null>(null);
    const [marks, setMarks] = useState<Record<number, string>>({});
    const [notes, setNotes] = useState<Record<number, string>>({});
    const [saving, setSaving] = useState<number | null>(null);
    const [saved, setSaved] = useState<Record<number, string>>({});

    const load = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch(API, { headers: headers() });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.success) { setError(d.message || d.error || `The server answered ${res.status}.`); setRows([]); }
            else setRows(d.data || []);
        } catch { setError('The server did not answer.'); }
        setLoading(false);
    };
    useEffect(() => { load(); }, []);

    const openExam = async (id: string) => {
        setError('');
        setSaved({});
        const res = await fetch(`${API}/${id}`, { headers: headers() });
        const d = await res.json().catch(() => ({}));
        if (!res.ok || !d.success) { setError(d.message || d.error || `The server answered ${res.status}.`); return; }
        setOpen(d.data);
        const m: Record<number, string> = {}, n: Record<number, string> = {};
        for (const a of d.data.exam.student_answers || []) {
            m[a.question_number] = a.marks_source === 'TEACHER' || a.marks_source === 'AI_ESTIMATE' ? String(a.obtained_marks) : '';
            n[a.question_number] = a.teacher_note || '';
        }
        setMarks(m);
        setNotes(n);
    };

    const saveMarks = async (qn: number) => {
        if (!open) return;
        setSaving(qn);
        setSaved(s => ({ ...s, [qn]: '' }));
        try {
            const res = await fetch(`${API}/${open.exam._id}/marks`, { method: 'POST', headers: headers(), body: JSON.stringify({ question_number: qn, marks: Number(marks[qn]), note: notes[qn] || '' }) });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.success) { setSaved(s => ({ ...s, [qn]: `✗ ${d.message || d.error || `The server answered ${res.status}.`}` })); }
            else {
                setOpen({ ...open, exam: d.data.exam });
                setSaved(s => ({ ...s, [qn]: '✓ Saved' }));
                load();
            }
        } catch { setSaved(s => ({ ...s, [qn]: '✗ The server did not answer.' })); }
        setSaving(null);
    };

    if (open) {
        const exam = open.exam;
        return (
            <div className="max-w-4xl mx-auto p-6 text-white">
                <button onClick={() => { setOpen(null); }} className="text-xs text-indigo-300 mb-4">← All exams</button>
                <h1 className="text-xl font-black">{exam.title}</h1>
                <div className="text-xs text-slate-400 mb-1">{open.student.name || '—'} • {exam.subject || '—'}</div>
                <div data-testid="review-total" className="text-sm mb-6">
                    Total: <strong>{exam.total_obtained}/{exam.total_marks}</strong> ({exam.percentage}%) • Grade <strong>{exam.grade || '—'}</strong> •{' '}
                    {exam.review_status === 'FINAL' ? <span className="text-emerald-400">Final</span> : <span className="text-amber-400">Waiting for your check</span>}
                </div>
                <div className="space-y-4">
                    {exam.questions.map((q: any) => {
                        const a = (exam.student_answers || []).find((x: any) => x.question_number === q.question_number);
                        const written = q.type !== 'mcq';
                        const appeal = (exam.appeals || []).find((x: any) => x.question_number === q.question_number && x.status === 'PENDING_TEACHER');
                        return (
                            <div key={q.question_number} data-testid="review-question" className="border border-white/10 rounded-2xl p-4 bg-white/[0.02]">
                                <div className="text-xs text-slate-400 mb-1">Q{q.question_number} • {q.marks} mark{q.marks > 1 ? 's' : ''} • {q.type}</div>
                                <div className="text-sm font-semibold mb-2">{q.question}</div>
                                <div className="text-xs mb-1"><span className="text-slate-500">Student's answer:</span> {a?.student_answer || '(no answer)'}</div>
                                {q.expected_answer && <div className="text-xs mb-1 text-emerald-300/80"><span className="text-slate-500">Reference answer:</span> {q.expected_answer}</div>}
                                {a && <div className="text-xs mb-2"><span className="text-slate-500">Marks:</span> {a.obtained_marks}/{q.marks} — <span data-testid="review-source" className={a.marks_source === 'TEACHER' ? 'text-emerald-400' : a.marks_source === 'KEY' ? 'text-slate-400' : 'text-amber-400'}>{SOURCE_TEXT[a.marks_source] || a.marks_source}</span>{a.ai_suggested_marks != null && a.marks_source === 'TEACHER' ? ` (AI suggested ${a.ai_suggested_marks})` : ''}</div>}
                                {a?.feedback && <div className="text-xs text-slate-400 mb-2">AI feedback: {a.feedback}</div>}
                                {appeal && <div className="text-xs text-rose-300 mb-2">Student asks for a re-check: {appeal.student_reason}</div>}
                                {written && a && a.student_answer?.trim() && (
                                    <div className="flex flex-wrap items-center gap-2 mt-2">
                                        <input data-testid={`review-marks-${q.question_number}`} type="number" min={0} max={q.marks} step="0.5" value={marks[q.question_number] ?? ''}
                                            onChange={e => setMarks(m => ({ ...m, [q.question_number]: e.target.value }))}
                                            className="w-20 bg-black/40 border border-white/15 rounded-lg px-2 py-1 text-sm" placeholder="marks" />
                                        <span className="text-xs text-slate-500">/ {q.marks}</span>
                                        <input data-testid={`review-note-${q.question_number}`} value={notes[q.question_number] ?? ''} onChange={e => setNotes(n => ({ ...n, [q.question_number]: e.target.value }))}
                                            className="flex-1 min-w-[180px] bg-black/40 border border-white/15 rounded-lg px-2 py-1 text-sm" placeholder="Note for the student (optional)" />
                                        <button data-testid={`review-save-${q.question_number}`} disabled={saving === q.question_number || marks[q.question_number] === '' || marks[q.question_number] == null}
                                            onClick={() => saveMarks(q.question_number)}
                                            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-bold">
                                            {saving === q.question_number ? 'Saving…' : 'Save marks'}
                                        </button>
                                        {saved[q.question_number] && <span data-testid={`review-saved-${q.question_number}`} className={`text-xs ${saved[q.question_number].startsWith('✓') ? 'text-emerald-400' : 'text-rose-400'}`}>{saved[q.question_number]}</span>}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto p-6 text-white">
            <h1 className="text-xl font-black mb-1">Check exam answers</h1>
            <p className="text-xs text-slate-400 mb-6">Written answers of the students of your school. The AI's marks are only a suggestion until you check them.</p>
            {error && <div data-testid="review-error" className="text-sm text-rose-300 border border-rose-500/30 bg-rose-500/10 rounded-xl px-4 py-3 mb-4">{error}</div>}
            {loading ? <div className="text-sm text-slate-400">Loading…</div> : rows.length === 0 && !error ? (
                <div data-testid="review-empty" className="text-sm text-slate-400">No submitted exams with written answers from your school yet.</div>
            ) : (
                <div className="space-y-2">
                    {rows.map(r => (
                        <button key={r.id} data-testid="review-row" onClick={() => openExam(r.id)}
                            className="w-full text-left border border-white/10 hover:border-indigo-400/50 rounded-xl px-4 py-3 bg-white/[0.02] flex items-center justify-between gap-3">
                            <div>
                                <div className="text-sm font-bold">{r.student || '—'} — {r.title}</div>
                                <div className="text-xs text-slate-400">{r.subject || '—'} • {r.total_obtained}/{r.total_marks} ({r.percentage}%) • {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : ''}</div>
                            </div>
                            <div className={`text-xs font-bold ${r.pending ? 'text-amber-400' : 'text-emerald-400'}`}>{r.pending ? `${r.pending} to check` : 'Checked'}</div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
