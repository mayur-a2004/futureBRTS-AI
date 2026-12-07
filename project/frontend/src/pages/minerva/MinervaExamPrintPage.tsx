// The exam paper as a printable page: "Save as PDF" in the browser's print window makes the PDF.
// The browser draws the text, so Hindi, Gujarati and every other script come out right (a PDF made
// on the server with a Latin font cannot). Everything on it comes from the saved paper:
//   ?part=paper  the question paper (no answers);
//   ?part=result the marked paper (after it was submitted): the answers, the marks and who gave them.
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { minervaApi } from '../../api/minerva.api';

const SHORT = new Set(['cbse', 'ncert', 'nios', 'ut', 'bosem', 'dnh', 'dd']);
const nice = (v: string) => String(v || '').split(/(\s+|\(|\))/).map(w => SHORT.has(w.toLowerCase()) ? w.toUpperCase() : (w && /[a-z]/.test(w[0]) ? w[0].toUpperCase() + w.slice(1) : w)).join('');
const classOf = (g: string) => { const m = String(g || '').match(/(\d{1,2})/); return m ? `Class ${m[1]}` : nice(String(g || '').replace(/_/g, ' ')); };
const optionText = (opt: string, i: number) => String(opt || '').trim().replace(new RegExp(`^${String.fromCharCode(65 + i)}\\s*[.)\\-:]\\s*`, 'i'), '');

const MinervaExamPrintPage = () => {
    const { id } = useParams<{ id: string }>();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { token } = useAuth() as any;
    const [exam, setExam] = useState<any>(null);
    const [error, setError] = useState('');
    const wantResult = params.get('part') === 'result';

    useEffect(() => {
        if (!token || !id) return;
        minervaApi.getExam(token, id).then((res: any) => {
            if (res?.success && res.exam) setExam(res.exam);
            else setError(res?.message || res?.error || 'The paper could not be loaded.');
        }).catch(() => setError('The paper could not be loaded (network).'));
    }, [token, id]);

    useEffect(() => {
        if (exam) document.title = `${exam.title}${wantResult ? ' — marked paper' : ' — question paper'}`;
    }, [exam, wantResult]);

    if (error) return <div className="p-10 text-red-700 bg-white min-h-screen" data-testid="print-error">{error}</div>;
    if (!exam) return <div className="p-10 text-slate-600 bg-white min-h-screen">Loading the paper…</div>;

    const done = exam.status === 'submitted' || exam.status === 'graded';
    const result = wantResult && done;
    const sections: any[] = exam.sections?.length ? exam.sections : [{ section_name: '', questions: exam.questions || [] }];
    const answerOf = (n: number) => (exam.student_answers || []).find((a: any) => a.question_number === n);
    const books = Array.from(new Set(sections.flatMap(s => (s.questions || []).map((q: any) => q.bookTitle).filter(Boolean))));
    const firstUrl = sections.flatMap(s => s.questions || []).find((q: any) => q.sourceUrl)?.sourceUrl || '';
    const pending = (exam.student_answers || []).some((a: any) => a.marks_source === 'AI_ESTIMATE' || a.marks_source === 'NOT_GRADED');

    return (
        <div className="exam-print min-h-screen bg-slate-100 print:bg-white py-6 print:py-0" data-testid="exam-print">
            <style>{`
                @page { size: A4; margin: 14mm 14mm 16mm 14mm; }
                /* a paper is black on white in every theme */
                .exam-sheet { background: #fff !important; color: #000 !important; }
                .exam-sheet * { color: #000 !important; background: transparent !important; border-color: #000 !important; }
                .exam-sheet .src { color: #444 !important; }
                @media print {
                    .no-print { display: none !important; }
                    .exam-print, .exam-print * { background: #fff !important; color: #000 !important; box-shadow: none !important; }
                    .exam-sheet { width: auto !important; padding: 0 !important; border: 0 !important; }
                    .q-block { break-inside: avoid; }
                    a { text-decoration: none; }
                }
            `}</style>

            <div className="no-print max-w-[210mm] mx-auto mb-4 flex flex-wrap gap-2 px-2">
                <button onClick={() => navigate(-1)} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm">← Back</button>
                <button data-testid="print-save-pdf" onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold">Save as PDF / Print</button>
                {done && (
                    <button onClick={() => navigate(`/future-education/exam/${id}/print?part=${result ? 'paper' : 'result'}`)} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm">
                        {result ? 'Question paper only' : 'Marked paper with answers'}
                    </button>
                )}
                <span className="text-xs text-slate-500 self-center">In the print window choose “Save as PDF”.</span>
            </div>

            <div className="exam-sheet bg-white text-black w-[210mm] max-w-full mx-auto px-[14mm] py-[12mm] border border-slate-300 font-serif">
                <header className="text-center border-b-2 border-black pb-3 mb-3">
                    <h1 className="text-xl font-bold" data-testid="print-title">{exam.title}</h1>
                    <div className="text-sm mt-1">
                        {[nice(exam.board), classOf(exam.grade_level), nice(exam.subject), exam.medium ? `${nice(exam.medium)} medium` : ''].filter(Boolean).join(' · ')}
                    </div>
                    <div className="flex justify-between text-sm mt-2 font-semibold">
                        <span>Time: {exam.duration_minutes ? `${exam.duration_minutes} minutes` : '—'}</span>
                        <span>{result ? `Marks: ${exam.total_obtained} / ${exam.total_marks}${exam.grade ? ` (Grade ${exam.grade})` : ''}` : `Maximum marks: ${exam.total_marks}`}</span>
                    </div>
                </header>

                {result && pending && (
                    <p className="text-sm border border-black p-2 mb-3" data-testid="print-not-final">Not final: some written answers still wait for the teacher's check.</p>
                )}
                {!result && (
                    <div className="text-sm mb-3">
                        <div>Name: ______________________________ &nbsp; Roll no.: __________ &nbsp; Date: ____________</div>
                        <p className="mt-2"><strong>Instructions:</strong> Answer every question. The marks of each question are on its right. Each question names the textbook page it comes from.</p>
                    </div>
                )}

                {sections.map((sec, si) => (
                    <div key={si} className="mb-4">
                        {sec.section_name && (
                            <h2 className="text-base font-bold mt-3 mb-2 border-b border-black">
                                {sec.section_name}{sec.section_marks ? ` — ${sec.section_marks} marks` : ''}
                            </h2>
                        )}
                        {(sec.questions || []).map((q: any) => {
                            const a = result ? answerOf(q.question_number) : null;
                            return (
                                <div key={q.question_number} className="q-block mb-3 text-[13px] leading-snug" data-testid="print-question">
                                    <div className="flex gap-2">
                                        <span className="font-bold w-7 shrink-0">{q.question_number}.</span>
                                        <span className="flex-1">{q.question}</span>
                                        <span className="shrink-0 font-semibold">[{q.marks}]</span>
                                    </div>
                                    {Array.isArray(q.options) && q.options.length > 0 && (
                                        <ol className="ml-9 mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5">
                                            {q.options.map((o: string, i: number) => (
                                                <li key={i}>({String.fromCharCode(97 + i)}) {optionText(o, i)}</li>
                                            ))}
                                        </ol>
                                    )}
                                    {q.page ? (
                                        <div className="src ml-9 mt-0.5 text-[11px]">Source: {q.bookTitle || 'textbook'}, page {q.page}</div>
                                    ) : null}
                                    {result && (
                                        <div className="ml-9 mt-1 text-[12px] border-l-2 border-black pl-2">
                                            <div>Your answer: {a?.student_answer ? String(a.student_answer) : '— (not answered)'}</div>
                                            {q.expected_answer && <div>Answer key: {q.expected_answer}</div>}
                                            <div>Marks: {a ? `${a.obtained_marks ?? 0} / ${q.marks}` : `0 / ${q.marks}`}
                                                {a?.marks_source === 'TEACHER' ? ` — checked by ${a.reviewed_by_name || 'the teacher'}`
                                                    : a?.marks_source === 'KEY' ? ' — answer key'
                                                    : a?.marks_source === 'NOT_GRADED' ? ' — not graded yet'
                                                    : a?.marks_source === 'AI_ESTIMATE' ? ' — AI estimate, the teacher will check' : ''}
                                            </div>
                                            {a?.teacher_note && <div>Teacher's note: {a.teacher_note}</div>}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ))}

                <footer className="src mt-6 pt-2 border-t border-black text-[10px]">
                    {books.length > 0 && <div>Written from: {books.join('; ')}{firstUrl ? ` (${firstUrl})` : ''}</div>}
                    <div>Paper id {String(id).slice(-8).toUpperCase()}{exam.createdAt ? ` · made ${new Date(exam.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</div>
                </footer>
            </div>
        </div>
    );
};

export default MinervaExamPrintPage;
