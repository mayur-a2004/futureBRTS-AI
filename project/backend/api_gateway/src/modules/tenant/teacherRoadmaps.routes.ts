import { Router } from 'express';
import mongoose, { Schema } from 'mongoose';
import { authMiddleware } from '../../shared/middleware/auth.middleware';
import { sendError, HttpError } from '../../shared/utils/sendError';

// A teacher's course roadmaps (chapters of the official book, or chapters the teacher typed).
// They live in the database of the teacher's school, not in the browser: a roadmap the teacher
// publishes is what the students of the same school see, on any device. Nothing is filled in here:
// a new roadmap holds exactly the chapters the teacher chose.

const ChapterSchema = new Schema({
    id: { type: Number, default: 0 },
    title: { type: String, default: '' },
    duration: { type: String, default: '' },
    subtopics: { type: [String], default: [] },
    pdfUrl: { type: String, default: '' },
    status: { type: String, enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED'], default: 'PENDING' },
}, { _id: false });

const TeacherRoadmapSchema = new Schema({
    tenantOrgId: { type: String, required: true, index: true },
    teacherId: { type: String, required: true, index: true },
    teacherName: { type: String, default: '' },
    title: { type: String, required: true },
    standard: { type: String, default: '' },
    board: { type: String, default: '' },
    subject: { type: String, default: '' },
    language: { type: String, default: '' },
    status: { type: String, enum: ['DRAFT', 'PUBLISHED'], default: 'DRAFT' },
    chapters: { type: [ChapterSchema], default: [] },
}, { timestamps: true, collection: 'teacher_roadmaps' });

export const TeacherRoadmap: mongoose.Model<any> = (mongoose.models.TeacherRoadmap as mongoose.Model<any>) || mongoose.model<any>('TeacherRoadmap', TeacherRoadmapSchema);

const str = (v: any, max: number) => String(v ?? '').trim().slice(0, max);
const isTeacher = (u: any) => !!u && !u.isGuest && String(u.role || '').toLowerCase() === 'teacher';
const schoolOf = (u: any) => (u && !u.isGuest ? String(u.tenantOrgId || '').trim() : '');

/** Only the fields a roadmap may hold, checked. */
const cleanChapters = (raw: any): any[] => {
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) throw new HttpError(400, 'VALIDATION_FAILED', 'chapters must be a list.');
    if (raw.length > 200) throw new HttpError(400, 'VALIDATION_FAILED', 'A roadmap holds at most 200 chapters.');
    return raw.map((c: any, i: number) => {
        const title = str(c?.title, 300);
        if (!title) throw new HttpError(400, 'VALIDATION_FAILED', `chapters[${i}].title is required.`);
        const url = str(c?.pdfUrl, 1000);
        const status = ['PENDING', 'IN_PROGRESS', 'COMPLETED'].includes(c?.status) ? c.status : 'PENDING';
        return {
            id: Number.isFinite(Number(c?.id)) ? Number(c.id) : i + 1,
            title,
            duration: str(c?.duration, 40),
            subtopics: (Array.isArray(c?.subtopics) ? c.subtopics : []).slice(0, 60).map((s: any) => str(s, 300)).filter(Boolean),
            pdfUrl: /^https:\/\//i.test(url) ? url : '',
            status,
        };
    });
};

const teacher = (req: any) => {
    if (!isTeacher(req.user)) throw new HttpError(403, 'TEACHER_ONLY', 'Only a teacher can make roadmaps.');
    const school = schoolOf(req.user);
    if (!school) throw new HttpError(403, 'NO_SCHOOL', 'Your login is not linked to a school.');
    return { school, id: String(req.user._id || req.user.id) };
};

/** My roadmap with this id (404 for another teacher's or another school's). */
const mine = async (req: any) => {
    const me = teacher(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) throw new HttpError(400, 'VALIDATION_FAILED', 'Bad roadmap id.');
    const rm = await TeacherRoadmap.findOne({ _id: req.params.id, tenantOrgId: me.school, teacherId: me.id });
    if (!rm) throw new HttpError(404, 'NOT_FOUND', 'Roadmap not found.');
    return rm;
};

const router = Router();

// the published roadmaps of my school (students and teachers)
router.get('/roadmaps/published', authMiddleware, async (req: any, res) => {
    try {
        const school = schoolOf(req.user);
        if (!school) return res.json({ success: true, roadmaps: [], message: 'Your login is not linked to a school, so there is no teacher roadmap.' });
        const roadmaps = await TeacherRoadmap.find({ tenantOrgId: school, status: 'PUBLISHED' }).sort({ updatedAt: -1 }).limit(100).lean();
        return res.json({ success: true, roadmaps });
    } catch (err) { return sendError(res, err, 'teacher-roadmaps'); }
});

router.get('/roadmaps', authMiddleware, async (req: any, res) => {
    try {
        const me = teacher(req);
        const roadmaps = await TeacherRoadmap.find({ tenantOrgId: me.school, teacherId: me.id }).sort({ updatedAt: -1 }).limit(200).lean();
        return res.json({ success: true, roadmaps });
    } catch (err) { return sendError(res, err, 'teacher-roadmaps'); }
});

router.post('/roadmaps', authMiddleware, async (req: any, res) => {
    try {
        const me = teacher(req);
        const title = str(req.body?.title, 300);
        if (!title) throw new HttpError(400, 'VALIDATION_FAILED', 'title is required.');
        const rm = await TeacherRoadmap.create({
            tenantOrgId: me.school, teacherId: me.id,
            teacherName: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(),
            title,
            standard: str(req.body?.standard, 80), board: str(req.body?.board, 80),
            subject: str(req.body?.subject, 120), language: str(req.body?.language, 40),
            status: 'DRAFT',
            chapters: cleanChapters(req.body?.chapters),
        });
        return res.status(201).json({ success: true, roadmap: rm });
    } catch (err) { return sendError(res, err, 'teacher-roadmaps'); }
});

router.put('/roadmaps/:id', authMiddleware, async (req: any, res) => {
    try {
        const rm: any = await mine(req);
        const b = req.body || {};
        if (b.title !== undefined) { const t = str(b.title, 300); if (!t) throw new HttpError(400, 'VALIDATION_FAILED', 'title cannot be empty.'); rm.title = t; }
        if (b.chapters !== undefined) rm.chapters = cleanChapters(b.chapters);
        if (b.status !== undefined) {
            if (!['DRAFT', 'PUBLISHED'].includes(b.status)) throw new HttpError(400, 'VALIDATION_FAILED', 'status is DRAFT or PUBLISHED.');
            if (b.status === 'PUBLISHED' && !(b.chapters ?? rm.chapters).length) throw new HttpError(400, 'VALIDATION_FAILED', 'A roadmap with no chapter cannot be published.');
            rm.status = b.status;
        }
        await rm.save();
        return res.json({ success: true, roadmap: rm });
    } catch (err) { return sendError(res, err, 'teacher-roadmaps'); }
});

router.delete('/roadmaps/:id', authMiddleware, async (req: any, res) => {
    try {
        const rm: any = await mine(req);
        await TeacherRoadmap.deleteOne({ _id: rm._id });
        return res.json({ success: true, deleted: String(rm._id) });
    } catch (err) { return sendError(res, err, 'teacher-roadmaps'); }
});

export default router;
