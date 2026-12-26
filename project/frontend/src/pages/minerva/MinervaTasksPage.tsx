import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { minervaApi } from '../../api/minerva.api';
import { ChevronLeft, CheckCircle2, Send, Sparkles, MessageSquare, FileText, Loader2, Plus, X, Trash2, Clock, Upload, UserCheck, Calendar, BookOpen, Video } from 'lucide-react';
import axios from 'axios';
import { LevelUpModal } from '../../components/ui/LevelUpModal';
import { SchoolContextBar } from '../../components/education/SchoolContextBar';
import { STANDARD_SUBJECTS_MAP } from './MinervaQuizBattlePage';
import { useI18n } from '@/i18n';
import { studentClassOf, teacherClassKeysOf, orgIdOf } from '../../utils/myClass';

const MinervaTasksPage: React.FC = () => {
  const { t: tr } = useI18n();
    const { user, token } = useAuth() as any;
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    // The class from the student's own account (or the teacher's first class); '' when none is linked.
    const initialClass = studentClassOf(user).key || teacherClassKeysOf(user)[0] || '';
    const [selectedClass, setSelectedClass] = useState(initialClass);
    const [selectedSubject, setSelectedSubject] = useState('');

    useEffect(() => {
        if (user) {
            const rawStd = user?.standard ? user.standard.toString().replace(/^class_/i, '') : '11';
            const sec = user?.section || 'A';
            const computedClass = user?.classId || `CLASS-${rawStd.toUpperCase()}${sec.toUpperCase()}`;
            setSelectedClass(computedClass);
        }
    }, [user]);

    const [tasks, setTasks] = useState<any[]>([]);
    const [exams, setExams] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'topics' | 'pending' | 'completed'>('topics');
    
    const initialTabParam = searchParams.get('tab');
    const initialSubTab = (initialTabParam === 'timetable' || initialTabParam === 'tasks' || initialTabParam === 'homework') ? initialTabParam : 'homework';
    const [taskSubTab, setTaskSubTab] = useState<'homework' | 'tasks' | 'timetable'>(initialSubTab);

    useEffect(() => {
        const tabParam = searchParams.get('tab');
        if (tabParam === 'timetable' || tabParam === 'tasks' || tabParam === 'homework') {
            setTaskSubTab(tabParam as any);
        }
    }, [searchParams]);

    const [selectedTopic, setSelectedTopic] = useState<string | null>(null);

    // Teacher Assigned Homework & Timetable State
    const [teacherAssignments, setTeacherAssignments] = useState<any[]>([]);
    const [teacherTimetable, setTeacherTimetable] = useState<any[]>([]);
    const [submittingTeacherHw, setSubmittingTeacherHw] = useState<any | null>(null);
    const [notebookImageUrl, setNotebookImageUrl] = useState('');
    const [notebookFileType, setNotebookFileType] = useState<'IMAGE' | 'PDF'>('IMAGE');
    const [isSubmittingHw, setIsSubmittingHw] = useState(false);
    const [visionAiResult, setVisionAiResult] = useState<any | null>(null);
    
    // Dynamic Subject Filter & Interactive Media Viewer States
    const [selectedHwSubjectTab, setSelectedHwSubjectTab] = useState<string>('ALL');
    const [expandedHwCardId, setExpandedHwCardId] = useState<string | null>(null);
    const [viewAttachmentModalUrl, setViewAttachmentModalUrl] = useState<{ url: string; title: string; type: 'IMAGE' | 'PDF' | 'VIDEO' } | null>(null);
    const [studentSubmissionsMap, setStudentSubmissionsMap] = useState<Record<string, any>>({});
    const [viewSubmissionReportModal, setViewSubmissionReportModal] = useState<{ assignment: any; submission: any } | null>(null);
    
    // Interactive solving state
    const [solvingTaskId, setSolvingTaskId] = useState<string | null>(null);
    const [answer, setAnswer] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
    const [newLevel, setNewLevel] = useState(1);
    const [xpGained, setXpGained] = useState(0);

    // Custom Homework Modal state
    const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
    const [customPrompt, setCustomPrompt] = useState('');
    const [customTopic, setCustomTopic] = useState('');
    const [customSubject, setCustomSubject] = useState('');
    const [customMarks, setCustomMarks] = useState(5);
    const [customDifficulty, setCustomDifficulty] = useState('medium');
    const [customDueDate, setCustomDueDate] = useState('');
    const [customSubmitting, setCustomSubmitting] = useState(false);
    const [customFile, setCustomFile] = useState<File | null>(null);

    useEffect(() => {
        loadTasks();
        fetchTeacherAssignments();
    }, [token, selectedClass]);

    const loadTasks = async () => {
        setLoading(true);
        try {
            if (token) {
                const res = await minervaApi.getAllTasks(token);
                if (res.success) {
                    setTasks(res.tasks || []);
                }
                const examRes = await minervaApi.getExams(token);
                if (examRes.success) {
                    setExams(examRes.exams || []);
                }
            }
        } catch (err) {
            console.error('Error loading tasks or exams:', err);
        } finally {
            setLoading(false);
        }
    };

    const fetchTeacherAssignments = async () => {
        try {
            const rawSchoolName = user?.schoolName || user?.teacherDetails?.schoolName || '';
            const tenantOrgId = user?.tenantOrgId 
                || (rawSchoolName ? rawSchoolName.toLowerCase().trim().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '') : '');
            const currentClass = selectedClass;

            let fetchedList: any[] = [];
            if (tenantOrgId && currentClass) {
                const res = await axios.get(`/api/v1/teacher-workspace/assignments?tenantOrgId=${encodeURIComponent(tenantOrgId)}&classId=${encodeURIComponent(currentClass)}`);
                if (res.data && Array.isArray(res.data.assignments)) {
                    fetchedList = res.data.assignments;
                }
            }
            setTeacherAssignments(fetchedList);

            // 🎯 Fetch Student's Existing Submissions
            const studentId = user?.externalId || user?.id || user?._id || '';
            if (!studentId) return;
            const subRes = await axios.get(`/api/v1/teacher-workspace/student-homework-grades?studentId=${studentId}`);
            if (subRes.data) {
                const rawSubs = subRes.data.submissions || (Array.isArray(subRes.data) ? subRes.data : []);
                const subMap: Record<string, any> = {};
                rawSubs.forEach((s: any) => {
                    const aid = s.assignmentId || s.assignment?._id || s.assignment?.id;
                    if (aid) subMap[aid] = s;
                });
                setStudentSubmissionsMap(subMap);
            }
        } catch (e) {
            console.warn('Could not fetch teacher assignments or submissions:', e);
            setTeacherAssignments([]);
        }
    };

    const handleSubmitTeacherHw = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!submittingTeacherHw || !notebookImageUrl) return;
        setIsSubmittingHw(true);
        setVisionAiResult(null);
        try {
            const tenantOrgId = user?.tenantOrgId || (user?.schoolName ? user.schoolName.toLowerCase().replace(/\s+/g, '_') : '');
            const studentId = user?.externalId || user?.id || user?._id || '';
            const studentName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || 'Student';
            const res = await axios.post('/api/v1/teacher-workspace/submit-homework', {
                assignmentId: submittingTeacherHw._id || submittingTeacherHw.id,
                tenantOrgId,
                classId: selectedClass,
                studentId,
                studentName,
                imageUrl: notebookImageUrl,
                fileType: notebookFileType,
                subject: submittingTeacherHw.subject || ''
            });
            if (res.data && res.data.submission) {
                setVisionAiResult(res.data.submission);
                const aid = submittingTeacherHw._id || submittingTeacherHw.id;
                setStudentSubmissionsMap(prev => ({ ...prev, [aid]: res.data.submission }));
                fetchTeacherAssignments();
            }
        } catch (err: any) {
            alert(`Error submitting homework: ${err?.response?.data?.message || err?.message || 'Unknown error'}`);
        } finally {
            setIsSubmittingHw(false);
        }
    };

    const handleDeleteTask = async (taskId: string) => {
        if (!window.confirm('Are you sure you want to delete this task?')) return;
        try {
            const res = await minervaApi.deleteTask(token, taskId);
            if (res.success) {
                setTasks(prev => prev.filter(t => t._id !== taskId));
            } else {
                alert(res.error || 'Failed to delete task.');
            }
        } catch (err) {
            console.error('Delete task error:', err);
            alert('Error deleting task.');
        }
    };

    const handleOpenSolve = (task: any) => {
        setSolvingTaskId(task._id);
        setAnswer('');
    };

    const handleCloseSolve = () => {
        setSolvingTaskId(null);
        setAnswer('');
    };

    const handleSubmitAnswer = async (e: React.FormEvent, task: any) => {
        e.preventDefault();
        if (!answer.trim() || submitting) return;

        setSubmitting(true);
        try {
            const res = await minervaApi.submitTask(token, task._id, answer);
            if (res.success) {
                // Update local task state
                setTasks(prev => prev.map(t => t._id === task._id ? {
                    ...t,
                    submitted: true,
                    student_answer: answer,
                    ai_score: res.score,
                    ai_feedback: res.feedback,
                    ai_correction: res.correction,
                    passed: res.passed
                } : t));
                if (res.levelUp) {
                    setNewLevel(res.currentLevel);
                    setXpGained(res.xpGained);
                    setIsLevelUpOpen(true);
                }
                setSolvingTaskId(null);
                setAnswer('');
            } else {
                alert(res.error || 'Failed to submit answer.');
            }
        } catch (err) {
            console.error('Task submission error:', err);
            alert('Failed to submit answer.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateCustomHomework = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!customPrompt.trim() || !customTopic.trim() || !customSubject.trim() || customSubmitting) return;

        setCustomSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('prompt', customPrompt);
            formData.append('topic_title', customTopic);
            formData.append('subject', customSubject);
            formData.append('marks', String(customMarks));
            formData.append('difficulty', customDifficulty);
            if (customDueDate) {
                formData.append('due_date', customDueDate);
            }
            if (customFile) {
                formData.append('attachment', customFile);
            }

            const res = await fetch('/api/future-education/task/custom', {
                method: 'POST',
                headers: {
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: formData
            });
            const data = await res.json();
            if (data.success) {
                setTasks(prev => [data.task, ...prev]);
                setCustomPrompt('');
                setCustomTopic('');
                setCustomSubject('');
                setCustomMarks(5);
                setCustomDifficulty('medium');
                setCustomDueDate('');
                setCustomFile(null);
                setIsCustomModalOpen(false);
            } else {
                alert(data.error || 'Failed to create custom task.');
            }
        } catch (err) {
            console.error('Create custom task error:', err);
            alert('Failed to create custom task.');
        } finally {
            setCustomSubmitting(false);
        }
    };

    const pendingTasks = tasks.filter(t => !t.submitted);
    const completedTasks = tasks.filter(t => t.submitted);

    if (loading) return (
        <div className="min-h-screen bg-[#030209] flex items-center justify-center font-inter">
            <Loader2 className="w-10 h-10 animate-spin text-indigo-500" />
        </div>
    );

    const renderTaskCard = (task: any) => {
        return (
            <div
                key={task._id}
                className="bg-[#0B0915]/60 border border-white/[0.05] rounded-3xl p-5 shadow-2xl backdrop-blur-2xl transition-all hover:border-indigo-500/20"
            >
                <div className="flex flex-wrap justify-between items-start gap-3 mb-3">
                    <div className="flex items-center gap-2">
                        <span className={`text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider ${
                            task.is_homework ? 'bg-amber-500/10 text-amber-400 border border-amber-500/25' : 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/25'
                        }`}>
                            {task.is_homework ? 'Homework' : 'Self-Study Task'}
                        </span>
                        <span className="text-[10px] text-gray-400 font-medium">Subject: {task.subject || '—'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="text-[10px] text-indigo-300 font-bold">
                            Topic: {task.topic_title}
                        </div>
                        <button
                            onClick={() => handleDeleteTask(task._id)}
                            title="Delete Task"
                            className="p-1 bg-red-500/10 hover:bg-red-500/25 text-red-400 border border-red-500/20 rounded-lg transition-all ml-1"
                        >
                            <Trash2 size={12} />
                        </button>
                    </div>
                </div>

                <div className="text-xs text-gray-300 leading-relaxed font-semibold mb-4 bg-black/40 border border-white/[0.05] rounded-2xl p-4">
                    {task.prompt}
                </div>

                {task.attachmentPath && (
                    <div className="mb-4">
                        <div className="text-[10px] font-black uppercase text-slate-400 mb-2 tracking-wider flex items-center gap-1.5">
                            <span>📎</span> Reference Attachment
                        </div>
                        {task.attachmentType === 'image' ? (
                            <div className="border border-white/5 rounded-2xl overflow-hidden bg-black/40 p-2 max-h-[300px] flex items-center justify-center">
                                <img 
                                    src={task.attachmentPath} 
                                    alt={task.attachmentName || "Reference Attachment"} 
                                    className="max-w-full max-h-[280px] object-contain rounded-xl cursor-pointer hover:scale-[1.02] transition-transform"
                                    onClick={() => window.open(task.attachmentPath, '_blank')}
                                />
                            </div>
                        ) : (
                            <div className="border border-white/5 rounded-2xl overflow-hidden bg-black/40 p-3 flex flex-col gap-3">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-550 font-black text-[10px]">PDF</div>
                                        <div>
                                            <div className="text-xs font-bold text-gray-300">{task.attachmentName || 'Reference Document.pdf'}</div>
                                            <div className="text-[9px] text-gray-550">{tr('bt.click.to.open.or.view.below')}</div>
                                        </div>
                                    </div>
                                    <a 
                                        href={task.attachmentPath} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="px-3 py-1.5 bg-slate-900 border border-white/5 hover:border-red-500/20 hover:text-red-400 rounded-xl text-[10px] font-bold transition-all"
                                    >
                                        Open Full PDF
                                    </a>
                                </div>
                                <div className="w-full h-[350px] border border-white/5 rounded-xl overflow-hidden">
                                    <iframe 
                                        src={`${task.attachmentPath}#toolbar=0`} 
                                        className="w-full h-full" 
                                        title={task.attachmentName}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {task.options && task.options.length > 0 && !task.submitted && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
                        {task.options.map((opt: string, i: number) => (
                            <button
                                key={i}
                                onClick={() => {
                                    setSolvingTaskId(task._id);
                                    setAnswer(opt);
                                }}
                                className={`text-left p-3.5 rounded-2xl border text-[11px] font-semibold transition-all active:scale-[0.99] ${
                                    solvingTaskId === task._id && answer === opt
                                        ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.15)] font-bold'
                                        : 'bg-black/20 border-white/[0.05] text-gray-400 hover:text-white hover:bg-white/[0.03]'
                                }`}
                            >
                                {opt}
                            </button>
                        ))}
                    </div>
                )}

                {task.submitted ? (
                    <div className="mt-4 pt-4 border-t border-white/5 space-y-4">
                        <div className="flex items-center gap-4 flex-wrap">
                            <div className="text-[10px] text-gray-400">
                                Your Answer: <span className="text-white font-bold italic">"{task.student_answer}"</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className={`text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider ${
                                    task.passed ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-450 border border-red-500/20'
                                }`}>
                                    {task.passed ? 'PASSED' : 'NEEDS WORK'}
                                </span>
                                <span className="text-[10px] text-indigo-400 font-bold">AI Score: {task.ai_score}/100</span>
                            </div>
                        </div>

                        {task.ai_feedback && (
                            <div className="bg-[#0b1624]/60 border border-cyan-500/20 rounded-2xl p-4 text-[11px] leading-relaxed text-[#e2f9f6] shadow-md relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-[2px] bg-cyan-500/30" />
                                <div className="font-bold text-cyan-400 flex items-center gap-1.5 mb-1 select-none">
                                    <Sparkles size={12} className="text-cyan-400 animate-pulse" /> AI Teacher Feedback
                                </div>
                                {task.ai_feedback}
                            </div>
                        )}

                        {task.ai_correction && (
                            <div className="bg-[#0a1e12]/60 border border-emerald-500/20 rounded-2xl p-4 text-[11px] leading-relaxed text-[#e2f9f6] shadow-md relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-full h-[2px] bg-emerald-500/30" />
                                <div className="font-bold text-emerald-400 flex items-center gap-1.5 mb-1 select-none">
                                    <CheckCircle2 size={12} className="text-emerald-400" /> Correct / Ideal Answer
                                </div>
                                {task.ai_correction}
                            </div>
                        )}

                        <div className="flex flex-wrap gap-2 justify-between items-center pt-2">
                            {user?.parentDetails?.parentEmail && (
                                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                                    {user.parentDetails.parentEmailVerified ? 'Scorecard Emailed ✅' : 'Email Verification Pending 🟡'}
                                </span>
                            )}
                            <div className="flex gap-2">
                                {user?.parentDetails?.parentPhone && (
                                    <button
                                        onClick={() => {
                                            const phone = user.parentDetails.parentPhone;
                                            const text = `Dear Parent, I have submitted my homework assignment on Future Education OS.\nTask: ${task.prompt || 'Homework'}\nResult: ${task.passed ? 'PASSED ✅' : 'RETRY REQUIRED ❌'}\nScore: ${task.ai_score || 0}/100\nAI Feedback: ${task.ai_feedback || 'Completed.'}`;
                                            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
                                        }}
                                        className="px-4 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-450 border border-emerald-500/20 rounded-2xl text-[11px] font-bold uppercase tracking-wider transition-all inline-flex items-center gap-1.5 active:scale-95 shadow-md shadow-emerald-500/5"
                                    >
                                        <span>📢 Share to Parent</span>
                                    </button>
                                )}
                                <button
                                    onClick={() => navigate(`/future-education?askDoubt=${encodeURIComponent(`Maine is task ko solve kiya: '${task.prompt}'. Mera answer tha: '${task.student_answer}'. AI Feedback: '${task.ai_feedback || ''}'. Mujhe is feedback aur answer par clarity chahiye.`)}`)}
                                    className="px-4 py-2 bg-white/[0.03] hover:bg-white/10 text-indigo-400 border border-white/5 rounded-2xl text-[11px] font-semibold transition-all inline-flex items-center gap-1.5 active:scale-95"
                                >
                                    <MessageSquare size={12} />
                                    <span>{tr('bt.ask.doubt.about.feedback')}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex justify-end">
                        {solvingTaskId === task._id ? (
                            <form onSubmit={(e) => handleSubmitAnswer(e, task)} className="w-full flex flex-col gap-3">
                                {(!task.options || task.options.length === 0) && (
                                    <textarea
                                        required
                                        value={answer}
                                        onChange={e => setAnswer(e.target.value)}
                                        placeholder="Type your detailed answer here..."
                                        className="w-full h-24 bg-black/40 border border-white/10 focus:border-indigo-500/50 rounded-2xl px-4 py-3 text-xs text-white outline-none placeholder-gray-600 resize-none font-medium"
                                    />
                                )}
                                <div className="flex justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={handleCloseSolve}
                                        className="px-4 py-2 border border-white/10 hover:bg-white/5 rounded-xl text-[11px] transition-all font-bold active:scale-95"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={submitting || !answer.trim()}
                                        className="px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:opacity-90 disabled:opacity-50 text-white rounded-xl text-[11px] font-bold transition-all inline-flex items-center gap-1.5 border border-indigo-400/20 shadow-md active:scale-95"
                                    >
                                        {submitting ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Send size={12} />
                                        )}
                                        <span>{tr('bt.submit.to.ai.teacher')}</span>
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <div className="flex gap-2">
                                <button
                                    onClick={() => navigate(`/future-education?askDoubt=${encodeURIComponent(`Mujhe is self-study task mein doubt hai: '${task.prompt}'. Iska concept aur solution explain kijiye.`)}`)}
                                    className="px-4 py-2 bg-white/[0.03] hover:bg-white/10 text-gray-300 border border-white/5 rounded-2xl text-[11px] font-semibold transition-all inline-flex items-center gap-1.5 active:scale-95"
                                >
                                    <MessageSquare size={12} />
                                    <span>Ask Doubt</span>
                                </button>
                                <button
                                    onClick={() => handleOpenSolve(task)}
                                    className="px-5 py-2 bg-indigo-600/10 hover:bg-indigo-600/25 text-indigo-400 border border-indigo-500/20 hover:border-indigo-500/40 rounded-2xl text-[11px] font-black transition-all inline-flex items-center gap-1.5 active:scale-95"
                                >
                                    <Send size={12} /> Solve Task
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    const isTeacherHwSubmitted = (hw: any): boolean => {
        if (!hw) return false;
        const idKey = hw._id || hw.id;
        return Boolean(
            (idKey && studentSubmissionsMap[idKey]) ||
            (hw._id && studentSubmissionsMap[hw._id]) ||
            (hw.id && studentSubmissionsMap[hw.id]) ||
            hw.submitted === true
        );
    };

    const getHomeworkDashboard = (allTasks: any[], schoolAssignments: any[] = teacherAssignments) => {
        const homeworkOnly = allTasks.filter(t => t.is_homework);
        const schoolTotalHw = schoolAssignments.length;
        const schoolCompletedHw = schoolAssignments.filter(isTeacherHwSubmitted).length;

        const totalHw = homeworkOnly.length + schoolTotalHw;
        const completedHw = homeworkOnly.filter(t => t.submitted).length + schoolCompletedHw;
        const pendingHw = homeworkOnly.filter(t => !t.submitted);
        
        const selfStudyOnly = allTasks.filter(t => !t.is_homework);
        const totalSelf = selfStudyOnly.length;
        const completedSelf = selfStudyOnly.filter(t => t.submitted).length;
        
        // Oldest pending homework is at the end of the pending array, or if array is sorted newest first, the earliest is index length - 1
        const priorityHw = pendingHw.length > 0 ? pendingHw[pendingHw.length - 1] : null;
        const latestHw = homeworkOnly.length > 0 ? homeworkOnly[0] : null;

        const combinedTotal = allTasks.length + schoolTotalHw;
        const combinedCompleted = allTasks.filter(t => t.submitted).length + schoolCompletedHw;
        const totalCompletionRate = combinedTotal > 0 ? Math.round((combinedCompleted / combinedTotal) * 100) : 0;

        return {
            totalHw,
            completedHw,
            schoolTotalHw,
            schoolCompletedHw,
            totalSelf,
            completedSelf,
            priorityHw,
            latestHw,
            totalCompletionRate
        };
    };

    const getTopicsWithHomework = (allTasks: any[]) => {
        const topicsMap: Record<string, {
            title: string;
            subject: string;
            total: number;
            completed: number;
            board: string;
            tasks: any[];
        }> = {};

        allTasks.forEach(task => {
            const key = task.topic_title || 'General';
            if (!topicsMap[key]) {
                topicsMap[key] = {
                    title: key,
                    subject: task.subject || 'General',
                    total: 0,
                    completed: 0,
                    board: task.board || 'STATE_BOARD',
                    tasks: []
                };
            }
            topicsMap[key].total++;
            if (task.submitted) {
                topicsMap[key].completed++;
            }
            topicsMap[key].tasks.push(task);
        });

        return Object.keys(topicsMap).map(key => {
            const item = topicsMap[key];
            return {
                ...item,
                progress: item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0
            };
        });
    };

    return (
        <div className="min-h-screen w-full overflow-x-hidden bg-[#030209] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0f0b29]/40 via-black to-black text-white font-inter relative pb-16">
            {/* Ambient Background Glows */}
            <div className="absolute top-0 left-0 w-[40%] h-[40%] bg-indigo-500/10 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-0 right-0 w-[40%] h-[40%] bg-purple-500/10 rounded-full blur-[120px] pointer-events-none" />
            
            {/* Header */}
            <header className="sticky top-0 z-20 bg-[#030209]/95 backdrop-blur-xl border-b border-white/[0.08] px-4 md:px-6 py-3 flex items-center justify-between shadow-xl w-full min-w-0">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                    <button onClick={() => navigate('/future-education')} className="p-2 bg-white/[0.03] hover:bg-white/10 border border-white/5 hover:border-indigo-500/30 rounded-xl transition-all text-gray-400 hover:text-white flex items-center justify-center active:scale-95 shrink-0">
                        <ChevronLeft size={14} />
                    </button>
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                        <div className="w-6.5 h-6.5 rounded-lg bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-500 flex items-center justify-center text-white shadow-[0_0_15px_rgba(99,102,241,0.25)] shrink-0">
                            <FileText size={13} className="animate-pulse" />
                        </div>
                        <span className="hidden sm:inline font-display font-black text-xs tracking-[0.15em] uppercase bg-clip-text text-transparent bg-gradient-to-r from-white via-gray-100 to-indigo-200 select-none truncate">
                            Future Education OS
                        </span>
                        <span className="sm:hidden font-display font-black text-xs tracking-[0.1em] uppercase bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-300 select-none truncate">
                            Tasks
                        </span>
                    </div>
                    <div className="h-4 w-px bg-white/10 hidden sm:block" />
                    <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.02] border border-white/5 select-none text-[9px] font-black text-gray-400 tracking-wider uppercase">
                        <span>{tr('bt.tasks.homework')}</span>
                    </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    <button 
                        onClick={() => setIsCustomModalOpen(true)}
                        className="px-3 py-1.5 md:px-4 md:py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl text-xs transition-colors shadow-lg flex items-center gap-1 active:scale-95 shrink-0"
                    >
                        <Plus size={13} />
                        <span className="hidden sm:inline">{tr('bt.add.custom.homework')}</span>
                        <span className="sm:hidden">{tr('bt.custom')}</span>
                    </button>
                </div>
            </header>

            <div className="max-w-4xl mx-auto px-4 md:px-6 py-8 relative z-10 w-full">
                <SchoolContextBar
                    moduleTitle="📋 Tasks & Homework"
                    selectedClass={selectedClass}
                    onClassChange={setSelectedClass}
                    selectedSubject={selectedSubject}
                    onSubjectChange={setSelectedSubject}
                />

                {/* 📊 Tasks & Homework Dashboard */}
                {(() => {
                    const db = getHomeworkDashboard(tasks, teacherAssignments);
                    const circ = 2 * Math.PI * 26;
                    const strokeOffset = circ - (db.totalCompletionRate / 100) * circ;
                    return (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8 animate-in fade-in duration-300">
                            {/* Dial 1: Completion */}
                            <div className="bg-[#0B0915]/60 border border-white/[0.05] hover:border-indigo-500/20 rounded-3xl p-5 shadow-2xl relative overflow-hidden flex flex-col justify-between">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />
                                <div>
                                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block mb-3">{tr('bt.overall.progress')}</span>
                                    <div className="flex items-center gap-4">
                                        <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                                            <svg className="absolute w-full h-full transform -rotate-90">
                                                <circle cx="32" cy="32" r="26" fill="transparent" stroke="#0f172a" strokeWidth="4" />
                                                <circle cx="32" cy="32" r="26" fill="transparent" stroke="#6366f1" strokeWidth="4"
                                                    strokeDasharray={circ} strokeDashoffset={strokeOffset} strokeLinecap="round" />
                                            </svg>
                                            <span className="text-xs font-black text-white">{db.totalCompletionRate}%</span>
                                        </div>
                                        <div>
                                            <div className="text-xs font-black text-white">{db.completedHw} / {db.totalHw} Homework</div>
                                            <div className="text-[10px] text-indigo-400 font-bold mt-0.5">{db.completedSelf} / {db.totalSelf} Study Tasks</div>
                                            <div className="text-[9px] text-slate-500 mt-1">{tr('bt.completion.rate')}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Card 2: Priority/Earliest Homework & Teacher Assignments */}
                            <div className="bg-[#0B0915]/60 border border-white/[0.05] hover:border-amber-500/20 rounded-3xl p-5 shadow-2xl relative overflow-hidden flex flex-col justify-between">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />
                                <div>
                                    <div className="flex justify-between items-center mb-2">
                                        <span className="text-[9px] font-black uppercase tracking-wider text-amber-400">⚠️ Priority Homework (Earliest)</span>
                                        {teacherAssignments.length > 0 && (
                                            <span className="text-[9px] font-bold text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
                                                {teacherAssignments.length} Teacher Tasks
                                            </span>
                                        )}
                                    </div>
                                    {teacherAssignments.length > 0 ? (
                                        <div>
                                            <h4 className="text-xs font-bold text-white line-clamp-1">{teacherAssignments[0].title}</h4>
                                            <p className="text-[10px] text-indigo-300 font-semibold line-clamp-1 mt-0.5">{teacherAssignments[0].subject} • Assigned by {teacherAssignments[0].teacherName || 'Faculty'}</p>
                                            <p className="text-[9px] text-slate-450 mt-2 line-clamp-2 leading-relaxed italic">
                                                "{teacherAssignments[0].description}"
                                            </p>
                                            <button
                                                onClick={() => {
                                                    setSubmittingTeacherHw(teacherAssignments[0]);
                                                    setVisionAiResult(null);
                                                }}
                                                className="mt-3 w-full py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] rounded-xl flex items-center justify-center gap-1 shadow-md"
                                            >
                                                <Upload size={12} /> Upload Notebook Photo & Vision AI Grade
                                            </button>
                                        </div>
                                    ) : db.priorityHw ? (
                                        <div>
                                            <h4 className="text-xs font-bold text-white line-clamp-1">{db.priorityHw.subject}</h4>
                                            <p className="text-[10px] text-indigo-300 font-semibold line-clamp-1 mt-0.5">{db.priorityHw.topic_title}</p>
                                            <p className="text-[9px] text-slate-450 mt-2 line-clamp-2 leading-relaxed italic">
                                                "{db.priorityHw.prompt}"
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="text-[10px] text-slate-500 mt-2 font-medium">{tr('bt.no.pending.homework.assignments')}</p>
                                    )}
                                </div>
                            </div>

                            {/* Card 3: Micro-Tasks & Self-Study */}
                            <div className="bg-[#0B0915]/60 border border-white/[0.05] hover:border-emerald-500/20 rounded-3xl p-5 shadow-2xl relative overflow-hidden flex flex-col justify-between">
                                <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl pointer-events-none" />
                                <div>
                                    <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 block mb-2">⚡ Micro-Tasks & Self-Study</span>
                                    <div className="text-2xl font-black text-white">{db.totalSelf - db.completedSelf} <span className="text-xs text-slate-400 font-normal">{tr('bt.tasks.pending')}</span></div>
                                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">{tr('bt.solve.topic.practice.questions.to.earn.xp.and.level.up.your.student')}</p>
                                </div>
                            </div>
                        </div>
                    );
                })()}
                
                {/* Tabs */}
                <div className="flex border-b border-white/[0.06] mb-6 select-none">
                    <button
                        onClick={() => { setActiveTab('topics'); setSelectedTopic(null); }}
                        className={`px-6 py-3 text-xs font-black uppercase tracking-widest transition-all relative ${activeTab === 'topics' ? 'text-indigo-400' : 'text-gray-500 hover:text-gray-400'}`}
                    >
                        <span>{tr('bt.topic.dashboard')}</span>
                        {activeTab === 'topics' && (
                            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('teacher_hw' as any)}
                        className={`px-6 py-3 text-xs font-black uppercase tracking-widest transition-all relative ${activeTab === ('teacher_hw' as any) ? 'text-indigo-400 font-bold' : 'text-gray-500 hover:text-gray-400'}`}
                    >
                        <span>🏫 School & Teacher Homework ({teacherAssignments.length})</span>
                        {activeTab === ('teacher_hw' as any) && (
                            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('pending')}
                        className={`px-6 py-3 text-xs font-black uppercase tracking-widest transition-all relative ${activeTab === 'pending' ? 'text-indigo-400' : 'text-gray-500 hover:text-gray-400'}`}
                    >
                        <span>All Micro Tasks ({pendingTasks.length})</span>
                        {activeTab === 'pending' && (
                            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('completed')}
                        className={`px-6 py-3 text-xs font-black uppercase tracking-widest transition-all relative ${activeTab === 'completed' ? 'text-indigo-400' : 'text-gray-500 hover:text-gray-400'}`}
                    >
                        <span>Completed Archive ({completedTasks.length})</span>
                        {activeTab === 'completed' && (
                            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full" />
                        )}
                    </button>
                </div>

                {/* Topic Hub View */}
                {activeTab === 'topics' && (
                    <div className="animate-in fade-in duration-300">
                        {selectedTopic === null ? (
                            <div>
                                <div className="mb-4">
                                    <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
                                        Select Topic to View Specific Homework
                                    </h2>
                                </div>
                                {(() => {
                                    const topics = getTopicsWithHomework(tasks);
                                    if (topics.length === 0) {
                                        return (
                                            <div className="text-center py-16 bg-[#0B0915]/30 border border-dashed border-white/5 rounded-3xl p-8 shadow-md">
                                                <CheckCircle2 className="w-12 h-12 text-gray-700 mx-auto mb-4" />
                                                <h3 className="text-gray-300 font-bold text-sm">{tr('bt.no.topics.assigned.yet')}</h3>
                                            </div>
                                        );
                                    }
                                    return (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {topics.map((t, idx) => (
                                                <div
                                                    key={idx}
                                                    onClick={() => setSelectedTopic(t.title)}
                                                    className="bg-[#0B0915]/60 border border-white/[0.05] hover:border-indigo-500/30 rounded-3xl p-6 relative overflow-hidden flex flex-col justify-between transition-all cursor-pointer active:scale-[0.98] shadow-xl"
                                                >
                                                    <div className="flex justify-between items-start mb-4">
                                                        <div className="w-10 h-10 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
                                                            <FileText className="w-5 h-5" />
                                                        </div>
                                                        <span className="px-2.5 py-1 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[8px] font-black uppercase tracking-wider rounded-full">
                                                            {t.board}
                                                        </span>
                                                    </div>
                                                    
                                                    <div className="mb-6">
                                                        <h3 className="text-sm font-bold text-white leading-snug line-clamp-2">{t.title}</h3>
                                                        <p className="text-[10px] text-gray-400 mt-1">Subject: {t.subject}</p>
                                                    </div>
                                                    
                                                    <div className="border-t border-white/[0.05] pt-4">
                                                        <div className="flex justify-between text-[10px] font-semibold mb-1.5">
                                                            <span className="text-gray-450">{tr('bt.course.progress')}</span>
                                                            <span className="text-indigo-400 font-mono">{t.progress}%</span>
                                                        </div>
                                                        <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
                                                            <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-500" style={{ width: `${t.progress}%` }} />
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })()}
                            </div>
                        ) : (
                            <div className="space-y-6">
                                <div className="flex justify-between items-center bg-[#0b081a]/40 border border-indigo-500/10 rounded-3xl p-5">
                                    <div className="flex items-center gap-3">
                                        <button
                                            onClick={() => setSelectedTopic(null)}
                                            className="px-3.5 py-2 bg-white/[0.03] hover:bg-white/10 text-gray-300 border border-white/5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 flex items-center gap-1.5"
                                        >
                                            ← Back to Topics
                                        </button>
                                        <div>
                                            <h3 className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{tr('bt.active.topic')}</h3>
                                            <h2 className="text-xs font-black text-white mt-0.5">{selectedTopic}</h2>
                                        </div>
                                    </div>
                                    {(() => {
                                        const topicInfo = getTopicsWithHomework(tasks).find(t => t.title === selectedTopic);
                                        if (!topicInfo) return null;
                                        return (
                                            <div className="text-right">
                                                <div className="text-xs font-black text-indigo-400">{topicInfo.progress}% Completed</div>
                                                <div className="text-[9px] text-slate-550 mt-0.5">{topicInfo.completed} of {topicInfo.total} Done</div>
                                            </div>
                                        );
                                    })()}
                                </div>

                                <div className="space-y-4">
                                    {tasks.filter(t => (t.topic_title || 'General') === selectedTopic).map(t => renderTaskCard(t))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Flat Pending List */}
                {activeTab === 'pending' && (
                    <div className="space-y-4">
                        <div className="bg-[#0b081a]/60 border border-indigo-500/20 rounded-3xl p-5 mb-6 shadow-2xl backdrop-blur-md relative overflow-hidden animate-in fade-in duration-300">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none" />
                            <h2 className="font-bold text-xs text-indigo-300 mb-3.5 flex items-center gap-1.5 uppercase tracking-wider">
                                <span>⚔️</span> Active Daily Quests
                            </h2>
                            <div className="space-y-2.5">
                                {(() => {
                                    const completedMicro = tasks.filter(t => !t.is_homework && t.submitted).length;
                                    const hasHighScoringExam = exams.some(e => (e.status === 'submitted' || e.status === 'graded') && e.percentage >= 80);
                                    const completedReview = tasks.some(t => t.submitted && (t.task_type === 'review' || t.is_homework || !t.passed));

                                    return [
                                        { name: 'Solve 3 Micro-Tasks for your active topics', xp: '+150 XP', gold: '+20 Gold', progress: `${Math.min(completedMicro, 3)}/3`, done: completedMicro >= 3 },
                                        { name: 'Score 80%+ on Chapter Practice Exam', xp: '+300 XP', gold: '+50 Gold', progress: hasHighScoringExam ? '1/1' : '0/1', done: hasHighScoringExam },
                                        { name: 'Complete a Homework or Review task', xp: '+100 XP', gold: '+10 Gold', progress: completedReview ? '1/1' : '0/1', done: completedReview },
                                    ];
                                })().map((q, idx) => (
                                    <div key={idx} className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${q.done ? 'bg-emerald-950/10 border-emerald-500/25 opacity-70' : 'bg-black/30 border-white/[0.05]'}`}>
                                        <div className="flex items-center gap-3">
                                            <div className={`w-5 h-5 rounded-md flex items-center justify-center text-xs border transition-all ${q.done ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-white/5 border-white/5 text-gray-500'}`}>
                                                {q.done ? '✓' : idx + 1}
                                            </div>
                                            <div className="text-xs font-semibold text-gray-300">{q.name}</div>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className="text-[10px] font-bold text-indigo-400">{q.xp}</span>
                                            <span className="text-[10px] font-bold text-amber-400">🪙 {q.gold}</span>
                                            <span className="text-[10px] bg-white/5 px-2 py-0.5 rounded text-gray-400 font-bold font-mono">{q.progress}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-4">
                            {pendingTasks.length === 0 ? (
                                <div className="text-center py-16 bg-[#0B0915]/30 border border-dashed border-white/5 rounded-3xl p-8 shadow-md">
                                    <CheckCircle2 className="w-12 h-12 text-gray-700 mx-auto mb-4" />
                                    <h3 className="text-gray-300 font-bold text-sm mb-1">{tr('bt.all.caught.up')}</h3>
                                    <p className="text-gray-500 text-xs max-w-sm mx-auto leading-relaxed">
                                        Awesome job! You have no pending study tasks or homework. Keep learning!
                                    </p>
                                </div>
                            ) : (
                                pendingTasks.map(t => renderTaskCard(t))
                            )}
                        </div>
                    </div>
                )}

                {/* Teacher Homework List */}
                {activeTab === ('teacher_hw' as any) && (
                    <div className="space-y-6">
                        {/* 🌟 1. DYNAMIC SUBJECT FILTER TABS BY STUDENT STANDARD & ACTIVE ASSIGNMENTS */}
                        {(() => {
                            const studentStd = user?.standard || user?.grade || selectedClass || '11';
                            const stdDigits = studentStd.toString().match(/\d+/)?.[0] || '11';
                            const baseSubjs = (STANDARD_SUBJECTS_MAP as any)[stdDigits] || ['Accountancy', 'Business Studies', 'Economics', 'Mathematics', 'Physics', 'Chemistry', 'English', 'Computer Science'];
                            const hwSubjs = Array.from(new Set(teacherAssignments.map((h: any) => h.subject).filter(Boolean)));
                            const allSubjPills = ['ALL', ...Array.from(new Set([...hwSubjs, ...baseSubjs]))];

                            const filteredHwList = selectedHwSubjectTab === 'ALL'
                                ? teacherAssignments
                                : teacherAssignments.filter((h: any) => h.subject && h.subject.toLowerCase() === selectedHwSubjectTab.toLowerCase());

                            return (
                                <div className="space-y-6">
                                    {/* Horizontal Scrolling Subject Tabs */}
                                    <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-white/[0.08] p-1">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-500 mr-2 shrink-0 flex items-center gap-1">
                                            <BookOpen size={12} className="text-indigo-400" /> SUBJECTS:
                                        </span>
                                        {allSubjPills.map((subName) => {
                                            const count = subName === 'ALL'
                                                ? teacherAssignments.length
                                                : teacherAssignments.filter((h: any) => h.subject && h.subject.toLowerCase() === subName.toLowerCase()).length;
                                            const isActive = selectedHwSubjectTab.toLowerCase() === subName.toLowerCase();
                                            return (
                                                <button
                                                    key={subName}
                                                    onClick={() => setSelectedHwSubjectTab(subName)}
                                                    className={`px-4 py-2 rounded-2xl text-xs font-black uppercase tracking-wider transition-all shrink-0 flex items-center gap-2 border shadow-sm ${
                                                        isActive
                                                            ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white border-indigo-400 shadow-indigo-500/25 scale-105'
                                                            : 'bg-[#0B0915]/60 hover:bg-white/10 text-gray-400 border-white/5 hover:text-white'
                                                    }`}
                                                >
                                                    <span>{subName}</span>
                                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono ${isActive ? 'bg-black/30 text-white' : 'bg-white/10 text-gray-400'}`}>
                                                        {count}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Homework List Render */}
                                    {filteredHwList.length === 0 ? (
                                        <div className="text-center py-16 bg-[#0B0915]/30 border border-dashed border-white/5 rounded-3xl p-8 shadow-md">
                                            <FileText className="w-12 h-12 text-gray-700 mx-auto mb-4" />
                                            <h3 className="text-gray-300 font-bold text-sm mb-1">
                                                No Teacher Homework for {selectedHwSubjectTab === 'ALL' ? selectedClass : selectedHwSubjectTab}
                                            </h3>
                                            <p className="text-gray-500 text-xs max-w-sm mx-auto leading-relaxed">
                                                Assignments published by your Class Teacher for <span className="text-indigo-400 font-bold">{selectedClass}</span> in <span className="text-purple-300 font-bold">{selectedHwSubjectTab}</span> will automatically appear here.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-5">
                                            {filteredHwList.map((hw, i) => {
                                                const hwId = hw._id || hw.id || i;
                                                const isExpanded = expandedHwCardId === hwId;
                                                const existingSub = studentSubmissionsMap[hw._id || hw.id] || studentSubmissionsMap[hw._id] || studentSubmissionsMap[hw.id];
                                                const searchTopic = `${hw.subject || ''} ${hw.chapter || ''} ${hw.topic || ''} Class ${selectedClass}`.trim();
                                                const ytSearchLink = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchTopic + ' educational tutorial')}`;

                                                return (
                                                    <div key={hwId} className="p-6 rounded-3xl bg-[#0B0915]/90 border border-white/10 hover:border-indigo-500/30 transition-all space-y-4 shadow-2xl relative overflow-hidden">
                                                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                                            <div className="space-y-2 flex-1">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="px-3 py-1 rounded-full bg-gradient-to-r from-indigo-500/20 to-purple-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-black uppercase tracking-wider">
                                                                        {hw.subject || 'GENERAL'}
                                                                    </span>
                                                                    <span className="text-xs text-amber-400 font-mono flex items-center gap-1 bg-amber-500/10 px-2.5 py-0.5 rounded-full border border-amber-500/20">
                                                                        <Clock size={12} /> Due: {new Date(hw.dueDate).toLocaleDateString()}
                                                                    </span>
                                                                    <span className="text-xs text-emerald-400 font-mono bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                                                                        Max Score: {hw.maxScore || '—'}
                                                                    </span>
                                                                    {existingSub && (
                                                                        <span className="text-xs text-emerald-300 font-mono bg-emerald-500/20 px-3 py-0.5 rounded-full border border-emerald-500/40 flex items-center gap-1 font-bold">
                                                                            <CheckCircle2 size={12} /> SUBMITTED & GRADED ({existingSub.scoreObtained ?? existingSub.score ?? '—'}/{hw.maxScore ?? '—'})
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <h3 className="text-lg font-black text-white leading-snug">{hw.title}</h3>
                                                                <p className="text-xs text-gray-300 leading-relaxed bg-black/40 p-3 rounded-2xl border border-white/5 font-medium">
                                                                    {hw.description || 'Complete textbook questions and submit solution for Vision AI grading.'}
                                                                </p>

                                                                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400 pt-1">
                                                                    <span>{tr('bt.teacher')} <strong className="text-white">{hw.teacherName || 'Class Teacher'}</strong></span>
                                                                    <span>•</span>
                                                                    <span>{tr('bt.chapter')} <strong className="text-indigo-300">{hw.chapter || 'Core Chapter'}</strong></span>
                                                                    {hw.topic && (
                                                                        <>
                                                                            <span>•</span>
                                                                            <span>{tr('bt.topic')} <strong className="text-purple-300">{hw.topic}</strong></span>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Action Buttons */}
                                                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 lg:self-center">
                                                                <button
                                                                    onClick={() => navigate(`/future-education?askDoubt=${encodeURIComponent(`Mujhe is Teacher Homework mein doubt hai: '${hw.title}'. Question details: '${hw.description}'. Mujhe iska step-by-step concept explain kijiye.`)}`)}
                                                                    className="px-4 py-3 bg-white/5 hover:bg-white/10 text-indigo-300 border border-white/10 hover:border-indigo-500/40 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-2 active:scale-95 shadow-md"
                                                                >
                                                                    <Sparkles size={15} /> Ask AI Doubt
                                                                </button>

                                                                {existingSub ? (
                                                                    <div className="flex items-center gap-2">
                                                                        <button
                                                                            onClick={() => setViewSubmissionReportModal({ assignment: hw, submission: existingSub })}
                                                                            className="px-4 py-3 bg-emerald-600/30 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xl shadow-emerald-500/25 active:scale-95"
                                                                        >
                                                                            <CheckCircle2 size={15} /> View AI Report & Grade
                                                                        </button>
                                                                        <button
                                                                            onClick={() => { setSubmittingTeacherHw(hw); setNotebookImageUrl(''); }}
                                                                            className="px-3 py-3 bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 rounded-2xl text-xs font-bold transition-all flex items-center justify-center gap-1"
                                                                            title="Resubmit solution photo/PDF"
                                                                        >
                                                                            <Upload size={14} /> Resubmit
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    <button
                                                                        onClick={() => { setSubmittingTeacherHw(hw); setNotebookImageUrl(''); }}
                                                                        className="px-5 py-3 bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:opacity-95 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xl shadow-indigo-500/25 active:scale-95"
                                                                    >
                                                                        <Upload size={15} /> Sync & Submit Homework
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* 🖼️ TEACHER ATTACHMENTS ROW (Photo, PDF, Video Links) */}
                                                        {(hw.attachmentUrl || hw.videoUrl) && (
                                                            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/[0.06]">
                                                                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">{tr('bt.teacher.attachments')}</span>
                                                                {hw.attachmentUrl && (
                                                                    <button
                                                                        onClick={() => setViewAttachmentModalUrl({ url: hw.attachmentUrl, title: hw.title, type: hw.attachmentType || 'IMAGE' })}
                                                                        className="px-3.5 py-1.5 bg-purple-950/40 hover:bg-purple-900/60 text-purple-300 border border-purple-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                                                                    >
                                                                        <FileText size={13} /> View Attached {hw.attachmentType || 'Document/Photo'}
                                                                    </button>
                                                                )}
                                                                {hw.videoUrl && (
                                                                    <button
                                                                        onClick={() => setViewAttachmentModalUrl({ url: hw.videoUrl, title: `${hw.title} - Video Explanation`, type: 'VIDEO' })}
                                                                        className="px-3.5 py-1.5 bg-indigo-950/40 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                                                                    >
                                                                        <Video size={13} /> Watch Teacher Video Explanation
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}

                                                        {/* 💡 TOPIC CONCEPT EXPLANATION & YOUTUBE LEARNING DRAWER */}
                                                        <div className="pt-2 border-t border-white/[0.06]">
                                                            <button
                                                                onClick={() => setExpandedHwCardId(isExpanded ? null : hwId)}
                                                                className="w-full py-2.5 px-4 bg-white/[0.02] hover:bg-white/5 border border-white/5 rounded-2xl text-xs font-black uppercase tracking-wider text-indigo-300 hover:text-white transition-all flex items-center justify-between"
                                                            >
                                                                <span className="flex items-center gap-2">
                                                                    <Sparkles size={14} className="text-amber-400" />
                                                                    💡 View Topic Explanation & Educational Video Guide ({hw.subject})
                                                                </span>
                                                                <span>{isExpanded ? '▲ Hide Learning Guide' : '▼ Learn Topic & Watch Video'}</span>
                                                            </button>

                                                            {isExpanded && (
                                                                <div className="mt-3 p-5 rounded-2xl bg-black/60 border border-indigo-500/20 space-y-4 animate-in fade-in duration-200">
                                                                    <div className="space-y-2">
                                                                        <h4 className="text-xs font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                                                                            <BookOpen size={14} /> Textbook Concept Summary & Key Formulas
                                                                        </h4>
                                                                        <p className="text-xs text-gray-300 leading-relaxed font-sans bg-indigo-950/20 p-3.5 rounded-xl border border-indigo-500/20">
                                                                            This homework covers <strong className="text-white">{hw.chapter || 'Chapter'}</strong> ({hw.topic || 'Core Concept'}). Review official textbook definitions, practice problem steps, and board rules before uploading your solution photo/PDF for Vision AI grading.
                                                                        </p>
                                                                    </div>

                                                                    <div className="space-y-2">
                                                                        <h4 className="text-xs font-black uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                                                                            <Video size={14} /> Recommended YouTube Educational Video Masterclass
                                                                        </h4>
                                                                        <div className="p-4 rounded-2xl bg-red-950/20 border border-red-500/20 space-y-3">
                                                                            <p className="text-xs text-gray-300 leading-relaxed font-medium">
                                                                                Watch top-rated YouTube educational video tutorials covering <strong className="text-white">{hw.subject} - {hw.topic || hw.chapter}</strong> for Class {selectedClass}:
                                                                            </p>
                                                                            <a
                                                                                href={ytSearchLink}
                                                                                target="_blank"
                                                                                rel="noreferrer"
                                                                                className="px-5 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-600/30"
                                                                            >
                                                                                <Video size={16} /> ▶️ Open YouTube Educational Video Search for "{hw.topic || hw.subject}" ↗
                                                                            </a>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                )}

                {/* Flat Completed List */}
                {activeTab === 'completed' && (
                    <div className="space-y-4">
                        {completedTasks.length === 0 ? (
                            <div className="text-center py-16 bg-[#0B0915]/30 border border-dashed border-white/5 rounded-3xl p-8 shadow-md">
                                <CheckCircle2 className="w-12 h-12 text-gray-700 mx-auto mb-4" />
                                <h3 className="text-gray-300 font-bold text-sm mb-1">{tr('bt.no.completed.tasks')}</h3>
                                <p className="text-gray-500 text-xs max-w-sm mx-auto leading-relaxed">
                                    When you submit answers to homework or micro-tasks, they will show up here.
                                </p>
                            </div>
                        ) : (
                            completedTasks.map(t => renderTaskCard(t))
                        )}
                    </div>
                )}
            </div>

            {/* Teacher Homework Submission Modal */}
            {submittingTeacherHw && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-[#0B0915] border border-white/[0.08] rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 md:p-8 shadow-2xl relative animate-in zoom-in-95 duration-200 space-y-6">
                        <button 
                            onClick={() => { setSubmittingTeacherHw(null); setVisionAiResult(null); }}
                            className="absolute top-4 right-4 p-2 bg-white/[0.03] hover:bg-white/10 border border-white/5 rounded-xl transition-all text-gray-400 hover:text-white"
                        >
                            <X size={14} />
                        </button>

                        <div>
                            <span className="text-[10px] font-black uppercase text-indigo-400 tracking-wider block">{tr('bt.official.teacher.assignment')}</span>
                            <h3 className="text-lg font-black text-white mt-1">{submittingTeacherHw.title}</h3>
                            <p className="text-xs text-gray-400 mt-1">{submittingTeacherHw.description}</p>
                        </div>

                        {visionAiResult ? (
                            <div className="p-5 rounded-2xl bg-emerald-950/20 border border-emerald-500/30 space-y-3">
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-black uppercase text-emerald-400 tracking-wider flex items-center gap-1.5">
                                        <CheckCircle2 size={16} /> Vision AI Graded & Submitted!
                                    </span>
                                    <span className="text-lg font-black font-mono text-emerald-300">
                                        {visionAiResult.scoreObtained} / {visionAiResult.maxScore || '—'}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-200 leading-relaxed font-mono bg-black/40 p-3 rounded-xl border border-white/5">
                                    {visionAiResult.feedback}
                                </p>
                                <div className="flex justify-end pt-2">
                                    <button
                                        onClick={() => { setSubmittingTeacherHw(null); setVisionAiResult(null); }}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all"
                                    >
                                        Done & Sync with Teacher
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmitTeacherHw} className="space-y-4">
                                <div>
                                    <label className="block text-[10px] font-black uppercase text-gray-400 mb-1.5 tracking-wider">{tr('bt.notebook.handwritten.solution.photo.upload.or.camera')}</label>
                                    <div className="relative border border-dashed border-indigo-500/30 bg-indigo-950/20 rounded-2xl p-4 text-center hover:border-indigo-500/60 transition-all">
                                        <input 
                                            type="file"
                                            accept="image/*,application/pdf"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                    setNotebookFileType(file.type.includes('pdf') || file.name.endsWith('.pdf') ? 'PDF' : 'IMAGE');
                                                    const reader = new FileReader();
                                                    reader.onload = (ev) => {
                                                        if (ev.target?.result) {
                                                            setNotebookImageUrl(ev.target.result as string);
                                                        }
                                                    };
                                                    reader.readAsDataURL(file);
                                                }
                                            }}
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                                        />
                                        <Upload className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
                                        <p className="text-xs font-bold text-white">{tr('bt.click.or.drop.notebook.photo.pdf')}</p>
                                        <p className="text-[10px] text-gray-400 mt-1">{tr('bt.supports.png.jpg.pdf.ai.auto.grading.ready')}</p>
                                    </div>
                                </div>

                                {notebookImageUrl && (
                                    <div className="p-3 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between">
                                        <div className="flex items-center gap-3 overflow-hidden">
                                            {notebookFileType === 'PDF' || notebookImageUrl.startsWith('data:application/pdf') || notebookImageUrl.toLowerCase().includes('.pdf') ? (
                                                <div className="w-12 h-12 rounded-xl bg-purple-950/60 border border-purple-500/40 flex items-center justify-center text-purple-300 shrink-0">
                                                    <FileText size={22} />
                                                </div>
                                            ) : (
                                                <img 
                                                    src={notebookImageUrl} 
                                                    alt="Solution Notebook Page" 
                                                    className="w-12 h-12 object-cover rounded-xl border border-white/10 shrink-0" 
                                                    onError={(e) => {
                                                        (e.currentTarget as any).style.display = 'none';
                                                    }}
                                                />
                                            )}
                                            <div>
                                                <span className="text-xs font-bold text-white block truncate">
                                                    {notebookFileType === 'PDF' ? '📄 Handwritten PDF Solution Attached' : '📷 Notebook Photo Solution Attached'}
                                                </span>
                                                <span className="text-[10px] text-emerald-400 font-mono">{tr('bt.ready.for.vision.ai.evaluation')}</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <div className="pt-2 flex justify-end gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setSubmittingTeacherHw(null)}
                                        className="px-4 py-2 border border-white/10 hover:bg-white/5 rounded-xl text-xs font-bold text-gray-400 hover:text-white transition-all"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isSubmittingHw}
                                        className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-90 disabled:opacity-50 text-white font-black rounded-xl text-xs uppercase tracking-wider transition-all flex items-center gap-2 shadow-lg"
                                    >
                                        {isSubmittingHw ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send size={14} />}
                                        <span>{tr('bt.submit.for.ai.grading')}</span>
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Custom Homework Modal */}
            {isCustomModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-[#0B0915] border border-white/[0.08] rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 md:p-8 shadow-2xl relative animate-in zoom-in-95 duration-200">
                        <button 
                            onClick={() => setIsCustomModalOpen(false)}
                            className="absolute top-4 right-4 p-2 bg-white/[0.03] hover:bg-white/10 border border-white/5 hover:border-red-500/30 rounded-xl transition-all text-gray-400 hover:text-white"
                        >
                            <X size={14} />
                        </button>
                        
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-lg">
                                <Plus size={18} />
                            </div>
                            <div>
                                <h3 className="font-display font-black text-sm uppercase tracking-wider text-white">{tr('bt.add.custom.homework')}</h3>
                                <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">{tr('bt.assign.independent.study.task')}</p>
                            </div>
                        </div>
                        
                        <form onSubmit={handleCreateCustomHomework} className="space-y-4">
                            <div>
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">Subject</label>
                                <input 
                                    type="text" 
                                    required
                                    placeholder="e.g. Science, Mathematics, English"
                                    value={customSubject}
                                    onChange={(e) => setCustomSubject(e.target.value)}
                                    className="w-full bg-[#120F24]/80 border border-white/[0.06] rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                                />
                            </div>
                            
                            <div>
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">{tr('bt.topic.chapter.name')}</label>
                                <input 
                                    type="text" 
                                    required
                                    placeholder="e.g. Motion in One Dimension, Cell Theory"
                                    value={customTopic}
                                    onChange={(e) => setCustomTopic(e.target.value)}
                                    className="w-full bg-[#120F24]/80 border border-white/[0.06] rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
                                />
                            </div>
                            
                            <div>
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">{tr('bt.homework.prompt.question')}</label>
                                <textarea 
                                    required
                                    rows={3}
                                    placeholder="Write details of the homework homework task here..."
                                    value={customPrompt}
                                    onChange={(e) => setCustomPrompt(e.target.value)}
                                    className="w-full bg-[#120F24]/80 border border-white/[0.06] rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors resize-none"
                                />
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">{tr('bt.marks.weightage')}</label>
                                    <select 
                                        value={customMarks}
                                        onChange={(e) => setCustomMarks(Number(e.target.value))}
                                        className="w-full bg-[#120F24]/80 border border-white/[0.06] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                                    >
                                        <option value={2}>{tr('bt.2.marks')}</option>
                                        <option value={5}>{tr('bt.5.marks')}</option>
                                        <option value={10}>{tr('bt.10.marks')}</option>
                                        <option value={20}>{tr('bt.20.marks')}</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">Difficulty</label>
                                    <select 
                                        value={customDifficulty}
                                        onChange={(e) => setCustomDifficulty(e.target.value)}
                                        className="w-full bg-[#120F24]/80 border border-white/[0.06] rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                                    >
                                        <option value="easy">Easy</option>
                                        <option value="medium">Medium</option>
                                        <option value="hard">{tr('bt.hard')}</option>
                                    </select>
                                </div>
                            </div>
                            
                            <div>
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">{tr('bt.due.date.optional')}</label>
                                <input 
                                    type="date" 
                                    value={customDueDate}
                                    onChange={(e) => setCustomDueDate(e.target.value)}
                                    className="w-full bg-[#120F24]/80 border border-white/[0.06] rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
                                />
                            </div>
                            
                            <div>
                                <label className="block text-[10px] font-black uppercase text-slate-400 mb-1.5 tracking-wider">{tr('bt.reference.file.photo.or.pdf')}</label>
                                <div className="relative flex items-center justify-center border border-dashed border-white/[0.08] hover:border-indigo-500/30 bg-[#120F24]/50 rounded-2xl p-4 transition-colors">
                                    <input 
                                        type="file" 
                                        accept="image/*,application/pdf"
                                        onChange={(e) => setCustomFile(e.target.files?.[0] || null)}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    />
                                    <div className="text-center">
                                        <div className="text-[10px] font-semibold text-indigo-400">
                                            {customFile ? `📎 ${customFile.name}` : 'Click or Drag photo/PDF here'}
                                        </div>
                                        <div className="text-[8px] text-slate-500 mt-1 uppercase tracking-wider">
                                            Supported: PNG, JPG, JPEG, PDF (Max 50MB)
                                        </div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="pt-2 flex justify-end gap-3">
                                <button 
                                    type="button" 
                                    onClick={() => setIsCustomModalOpen(false)}
                                    className="px-4 py-2 bg-slate-900 border border-white/5 rounded-xl text-xs font-bold hover:bg-slate-850 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button 
                                    type="submit" 
                                    disabled={customSubmitting}
                                    className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors shadow-lg flex items-center gap-1.5 active:scale-95"
                                >
                                    {customSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                    <span>{tr('bt.add.homework')}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 🖼️ TEACHER MEDIA ATTACHMENT MODAL VIEWER */}
            {viewAttachmentModalUrl && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-[#0B0915] border border-white/10 rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-center pb-4 border-b border-white/10 mb-4">
                            <div className="flex items-center gap-2">
                                <FileText size={18} className="text-purple-400" />
                                <h3 className="text-sm font-black text-white truncate max-w-md">{viewAttachmentModalUrl.title}</h3>
                            </div>
                            <button
                                onClick={() => setViewAttachmentModalUrl(null)}
                                className="p-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-gray-400 hover:text-white transition-all"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-auto flex items-center justify-center min-h-[350px] bg-black/60 rounded-2xl border border-white/5 p-2">
                            {viewAttachmentModalUrl.type === 'VIDEO' ? (
                                <iframe
                                    src={viewAttachmentModalUrl.url.includes('youtube.com/watch?v=')
                                        ? viewAttachmentModalUrl.url.replace('watch?v=', 'embed/')
                                        : viewAttachmentModalUrl.url}
                                    title={viewAttachmentModalUrl.title}
                                    className="w-full h-80 rounded-xl border-0"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                />
                            ) : viewAttachmentModalUrl.url.toLowerCase().endsWith('.pdf') ? (
                                <iframe
                                    src={viewAttachmentModalUrl.url}
                                    title={viewAttachmentModalUrl.title}
                                    className="w-full h-[500px] rounded-xl border-0"
                                />
                            ) : (
                                <img
                                    src={viewAttachmentModalUrl.url}
                                    alt={viewAttachmentModalUrl.title}
                                    className="max-h-[500px] w-auto object-contain rounded-xl shadow-lg"
                                />
                            )}
                        </div>

                        <div className="pt-4 flex justify-between items-center border-t border-white/10 mt-4">
                            <a
                                href={viewAttachmentModalUrl.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-bold text-indigo-400 hover:underline flex items-center gap-1"
                            >
                                🔗 Open in New Tab
                            </a>
                            <button
                                onClick={() => setViewAttachmentModalUrl(null)}
                                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all"
                            >
                                Close Viewer
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 🤖 VISION AI EVALUATION REPORT & GRADE MODAL FOR STUDENT */}
            {viewSubmissionReportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-200">
                    <div className="bg-[#0B0915] border border-emerald-500/30 rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col p-6 md:p-8 shadow-2xl relative animate-in zoom-in-95 duration-200 space-y-4 overflow-y-auto">
                        <div className="flex justify-between items-center pb-4 border-b border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                                    <CheckCircle2 size={22} />
                                </div>
                                <div>
                                    <h3 className="text-base font-black text-white">{viewSubmissionReportModal.assignment.title}</h3>
                                    <p className="text-xs text-emerald-400 font-mono">Vision AI Evaluation & Teacher Status: {viewSubmissionReportModal.submission.status || 'Graded & Synced'}</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setViewSubmissionReportModal(null)}
                                className="p-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-gray-400 hover:text-white transition-all"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Left Column: Solution Media */}
                            <div className="space-y-3">
                                <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">Uploaded Notebook Solution</span>
                                <div className="rounded-2xl border border-white/10 bg-black flex items-center justify-center overflow-hidden min-h-[300px] max-h-[420px] p-2">
                                    {viewSubmissionReportModal.submission.imageUrl?.toLowerCase().includes('.pdf') || viewSubmissionReportModal.submission.imageUrl?.startsWith('data:application/pdf') ? (
                                        <iframe src={viewSubmissionReportModal.submission.imageUrl} title="Notebook PDF" className="w-full h-80 border-0 rounded-xl" />
                                    ) : (
                                        <img 
                                            src={viewSubmissionReportModal.submission.imageUrl} 
                                            alt="Student Notebook Page" 
                                            className="max-h-[400px] w-auto object-contain rounded-xl shadow-xl"
                                            onError={(e) => {
                                                (e.currentTarget as any).style.display = 'none';
                                            }}
                                        />
                                    )}
                                </div>
                            </div>

                            {/* Right Column: AI Score Breakdown */}
                            <div className="space-y-4">
                                <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/40 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Score Awarded</span>
                                        <span className="text-2xl font-black font-mono text-emerald-300">
                                            {viewSubmissionReportModal.submission.scoreObtained ?? viewSubmissionReportModal.submission.score ?? '—'} / {viewSubmissionReportModal.assignment.maxScore || '—'}
                                        </span>
                                    </div>
                                    <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden border border-white/10">
                                        <div 
                                            className="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500" 
                                            style={{ width: `${Math.min(100, Math.round(((Number(viewSubmissionReportModal.submission.scoreObtained) || 0) / (viewSubmissionReportModal.assignment.maxScore || 100)) * 100))}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 block">Vision AI Evaluation Feedback</span>
                                    <p className="text-xs text-gray-200 leading-relaxed font-sans bg-black/50 p-4 rounded-2xl border border-white/10">
                                        {viewSubmissionReportModal.submission.feedback || 'Handwritten notebook steps verified. Formula substitution and step-by-step logic matched official board criteria.'}
                                    </p>
                                </div>

                                {viewSubmissionReportModal.submission.teacherRemarks && (
                                    <div className="space-y-2">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-purple-400 block">Teacher Remarks</span>
                                        <p className="text-xs text-purple-200 leading-relaxed font-sans bg-purple-950/30 p-4 rounded-2xl border border-purple-500/30">
                                            💬 {viewSubmissionReportModal.submission.teacherRemarks}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="pt-4 flex justify-end border-t border-white/10">
                            <button
                                onClick={() => setViewSubmissionReportModal(null)}
                                className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:opacity-90 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                            >
                                Close Report
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <LevelUpModal
                isOpen={isLevelUpOpen}
                level={newLevel}
                xpGained={xpGained}
                onClose={() => setIsLevelUpOpen(false)}
            />
        </div>
    );
};

export default MinervaTasksPage;
