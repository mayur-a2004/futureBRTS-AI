import express from 'express';
import mongoose from 'mongoose';
import { authMiddleware } from '../../shared/middleware/auth.middleware';
import { sendError, HttpError } from '../../shared/utils/sendError';
import MinervaExam from './models/minerva_exam.model';
import User from '../auth/user.model';
import { totalsOf, areasOf, reportOf, isPending, GradedAnswer } from './examResult';

// A teacher checks the written answers of the students of their own school (same tenantOrgId)
// and sets the marks. The AI's marks are only a suggestion ("AI ka andaaza, teacher jaanchega").
// Nobody changes the marks of their own exam, and a teacher never sees another school's exams.

const router = express.Router();

const isTeacher = (u: any) => !!u && (String(u.role || '').toLowerCase() === 'teacher' || u.isTeacher === true);
const schoolOf = (u: any) => String(u?.tenantOrgId || '').trim();

const teacherOnly = (req: any) => {
    if (!isTeacher(req.user)) throw new HttpError(403, 'TEACHER_ONLY', 'Only a teacher can check exam answers.');
    const school = schoolOf(req.user);
    if (!school) throw new HttpError(403, 'NO_SCHOOL', 'Your account is not linked to a school, so there are no students to check.');
    return school;
};

/** The exam, when its student is in the teacher's school (else 404: another school's exam does not exist for them). */
const examOfMySchool = async (req: any, id: string) => {
    const school = teacherOnly(req);
    if (!mongoose.Types.ObjectId.isValid(id)) throw new HttpError(400, 'VALIDATION_FAILED', 'Bad exam id.');
    const exam: any = await MinervaExam.findById(id);
    if (!exam) throw new HttpError(404, 'NOT_FOUND', 'Exam not found.');
    const student: any = await User.findById(exam.userId).select('firstName lastName tenantOrgId').lean();
    if (!student || schoolOf(student) !== school) throw new HttpError(404, 'NOT_FOUND', 'Exam not found.');
    if (String(exam.userId) === String(req.user._id)) throw new HttpError(403, 'OWN_EXAM', 'You cannot change the marks of your own exam.');
    return { exam, student };
};

// the submitted exams of my school that have written answers
router.get('/exam-review', authMiddleware, async (req: any, res) => {
    try {
        const school = teacherOnly(req);
        const students = await User.find({ tenantOrgId: school, _id: { $ne: req.user._id } }).select('firstName lastName').lean();
        const names = new Map(students.map((s: any) => [String(s._id), `${s.firstName || ''} ${s.lastName || ''}`.trim()]));
        const exams = await MinervaExam.find({ userId: { $in: students.map((s: any) => s._id) }, status: { $in: ['submitted', 'graded'] }, 'questions.type': { $ne: null } })
            .select('userId title subject grade_level total_marks total_obtained percentage grade review_status submitted_at student_answers')
            .sort({ submitted_at: -1 }).limit(200).lean();
        const rows = exams.map((e: any) => {
            const answers: GradedAnswer[] = Array.isArray(e.student_answers) ? e.student_answers : [];
            return {
                id: String(e._id), student: names.get(String(e.userId)) || '', title: e.title, subject: e.subject,
                total_marks: e.total_marks, total_obtained: e.total_obtained, percentage: e.percentage, grade: e.grade,
                review_status: e.review_status || '', pending: answers.filter(isPending).length,
                written: answers.filter(a => a.marks_source && a.marks_source !== 'KEY').length, submitted_at: e.submitted_at,
            };
        }).filter(r => r.written > 0);
        return res.json({ success: true, data: rows });
    } catch (err) { return sendError(res, err, 'exam-review'); }
});

router.get('/exam-review/:id', authMiddleware, async (req: any, res) => {
    try {
        const { exam, student } = await examOfMySchool(req, req.params.id);
        return res.json({ success: true, data: { exam, student: { name: `${student.firstName || ''} ${student.lastName || ''}`.trim() } } });
    } catch (err) { return sendError(res, err, 'exam-review'); }
});

// the teacher's marks for one written answer; totals, grade and report are worked out again
router.post('/exam-review/:id/marks', authMiddleware, async (req: any, res) => {
    try {
        const { exam } = await examOfMySchool(req, req.params.id);
        const qn = Number(req.body?.question_number);
        const marks = Number(req.body?.marks);
        const note = String(req.body?.note ?? '').trim().slice(0, 1000);
        const answers: GradedAnswer[] = Array.isArray(exam.student_answers) ? exam.student_answers.map((a: any) => ({ ...a })) : [];
        const i = answers.findIndex(a => a.question_number === qn);
        if (!Number.isInteger(qn) || i < 0) throw new HttpError(400, 'VALIDATION_FAILED', 'question_number is not a question of this exam.');
        const q = exam.questions.find((x: any) => x.question_number === qn);
        if (q?.type === 'mcq') throw new HttpError(400, 'VALIDATION_FAILED', 'An MCQ is marked by its answer key.');
        if (!Number.isFinite(marks) || marks < 0 || marks > answers[i].total_marks) throw new HttpError(400, 'VALIDATION_FAILED', `marks must be between 0 and ${answers[i].total_marks}.`);
        if (exam.status !== 'submitted' && exam.status !== 'graded') throw new HttpError(409, 'NOT_SUBMITTED', 'The exam is not submitted yet.');

        answers[i] = {
            ...answers[i], obtained_marks: marks, teacher_marks: marks, teacher_note: note, marks_source: 'TEACHER',
            reviewed_by: String(req.user._id), reviewed_by_name: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(), reviewed_at: new Date(),
        };
        const totals = totalsOf(answers, exam.total_marks, Number(exam.tab_switches) || 0);
        const { weak, strong } = areasOf(exam, answers);
        // an appeal of this answer is answered by these marks
        const appeals = (Array.isArray(exam.appeals) ? exam.appeals : []).map((a: any) => a.question_number === qn && a.status === 'PENDING_TEACHER'
            ? { ...a, status: 'REVIEWED', new_obtained_marks: marks, teacher_note: note, reviewed_at: new Date() } : a);
        const updated = await MinervaExam.findOneAndUpdate({ _id: exam._id, updatedAt: exam.updatedAt }, {
            $set: {
                appeals,
                student_answers: answers, total_obtained: totals.final, percentage: totals.percentage, grade: totals.grade,
                review_status: totals.reviewStatus,   // the exam stays 'submitted'; review_status says if it is final
                weak_areas: weak, strong_areas: strong, ai_report: reportOf(exam, answers, totals, weak, strong, Number(exam.tab_switches) || 0),
            },
        }, { new: true });
        if (!updated) throw new HttpError(409, 'CHANGED', 'The exam was changed by someone else just now. Open it again.');
        return res.json({ success: true, data: { exam: updated, totals } });
    } catch (err) { return sendError(res, err, 'exam-review'); }
});

export default router;
