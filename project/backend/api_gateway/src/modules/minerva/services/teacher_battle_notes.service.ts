import mongoose, { Schema, Document } from 'mongoose';
import { createERPMeClient } from '../../erp_integration/erp_me_api.service';
import { erpOutboxService, ResultKind } from '../../erp_integration/erp_outbox.service';
import { getProviderResponse } from '../../../shared/services/openai.service';
import * as crypto from 'crypto';
import User from '../../auth/user.model';

/**
 * Teacher Class Battle + Note Sharing Service (B-18)
 * Implements: Teacher-started class quiz battle and sharing BRTS notes/cheat sheets with a class (OD11, section 35)
 */

export interface ISharedNote extends Document {
    noteId: string;
    title: string;
    content: string; // Markdown or JSON
    subject: string;
    chapter: string;
    topic: string;
    sharedBy: mongoose.Types.ObjectId; // Teacher
    sharedWithSections: string[]; // ERP section IDs
    sharedAt: Date;
    brtsLink: string; // Deep link to note in BRTS
    isActive: boolean;
    viewCount: number;
    createdAt: Date;
    updatedAt: Date;
}

const SharedNoteSchema = new Schema({
    noteId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    content: { type: String, required: true },
    subject: { type: String, required: true, index: true },
    chapter: { type: String, required: true },
    topic: { type: String, required: true },
    sharedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sharedWithSections: [{ type: String, index: true }],
    sharedAt: { type: Date, default: Date.now },
    brtsLink: { type: String },
    isActive: { type: Boolean, default: true, index: true },
    viewCount: { type: Number, default: 0 }
}, { timestamps: true });

SharedNoteSchema.index({ sharedBy: 1, isActive: 1 });
SharedNoteSchema.index({ subject: 1, chapter: 1, isActive: 1 });

export const SharedNoteModel = mongoose.model<ISharedNote>('SharedNote', SharedNoteSchema);

export interface IClassBattle extends Document {
    battleId: string;
    title: string;
    subject: string;
    topic: string;
    teacherId: mongoose.Types.ObjectId;
    sectionId: string; // ERP section ID
    status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED';
    scheduledAt: Date;
    startedAt?: Date;
    endedAt?: Date;
    durationMinutes: number;
    totalQuestions: number;
    language: string;
    sets: Array<{
        setCode: string;
        studentIds: mongoose.Types.ObjectId[];
    }>;
    questions?: any[]; // Battle questions (with answers for teacher)
    answerKey?: Record<number, any>;
    results: Array<{
        studentId: mongoose.Types.ObjectId;
        setCode: string;
        score: number;
        percentage: number;
        rank: number;
        answers: Record<number, any>;
    }>;
    createdAt: Date;
    updatedAt: Date;
}

const ClassBattleSchema = new Schema({
    battleId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    subject: { type: String, required: true, index: true },
    topic: { type: String, required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sectionId: { type: String, required: true, index: true },
    status: { type: String, enum: ['SCHEDULED', 'ACTIVE', 'ENDED', 'CANCELLED'], default: 'SCHEDULED', index: true },
    scheduledAt: { type: Date, required: true, index: true },
    startedAt: { type: Date },
    endedAt: { type: Date },
    durationMinutes: { type: Number, default: 20 },
    totalQuestions: { type: Number, default: 20 },
    language: { type: String, default: 'english' },
    sets: [{
        setCode: { type: String },
        studentIds: [{ type: Schema.Types.ObjectId, ref: 'User' }]
    }],
    questions: [{ type: Schema.Types.Mixed }],
    answerKey: { type: Schema.Types.Mixed },
    results: [{
        studentId: { type: Schema.Types.ObjectId, ref: 'User' },
        setCode: { type: String },
        score: { type: Number },
        percentage: { type: Number },
        rank: { type: Number },
        answers: { type: Schema.Types.Mixed }
    }]
}, { timestamps: true });

ClassBattleSchema.index({ teacherId: 1, status: 1 });
ClassBattleSchema.index({ sectionId: 1, status: 1 });

export const ClassBattleModel = mongoose.model<IClassBattle>('ClassBattle', ClassBattleSchema);

export const teacherBattleNotesService = {
    // ============================================================
    // NOTE SHARING (OD11)
    // ============================================================

    /**
     * Share a BRTS note/cheat sheet with ERP sections
     * Visible inside BRTS to that section; ERP gets NOTE_SHARED (no file) and lists it for the section
     */
    async shareNote(teacherId: string, data: {
        title: string;
        content: string; // Markdown content
        subject: string;
        chapter: string;
        topic: string;
        sectionIds: string[]; // ERP section IDs
    }): Promise<any> {
        // Verify teacher has access to these sections
        const erpClient = await createERPMeClient(teacherId);
        if (!erpClient) {
            throw new Error('No ERP connection');
        }

        const sectionsResponse = await erpClient.getTeacherSections();
        if (!sectionsResponse.success) {
            throw new Error('Failed to verify teacher sections');
        }

        const teacherSections = sectionsResponse.data.map((s: any) => s.sectionId);
        const validSections = data.sectionIds.filter(id => teacherSections.includes(id));

        if (validSections.length === 0) {
            throw new Error('You are not assigned to any of the selected sections');
        }

        // Create shared note
        const noteId = `NOTE_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const brtsLink = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/notes/${noteId}`;

        const note = await SharedNoteModel.create({
            noteId,
            title: data.title,
            content: data.content,
            subject: data.subject,
            chapter: data.chapter,
            topic: data.topic,
            sharedBy: teacherId,
            sharedWithSections: validSections,
            brtsLink,
            isActive: true
        });

        // Send NOTE_SHARED to ERP (10.2)
        await erpOutboxService.queueResults([{
            idempotencyKey: `note_shared_${noteId}`,
            schemaVersion: 1,
            kind: 'NOTE_SHARED' as ResultKind,
            permanentBrtsId: '', // Will be filled per student
            schoolId: '', // Will be filled
            occurredAt: new Date().toISOString(),
            data: {
                noteId,
                title: data.title,
                sectionId: validSections[0], // Primary section
                subjectId: data.subject,
                sharedAt: new Date().toISOString(),
                brtsLink
            }
        }]);

        return {
            success: true,
            note,
            message: `Note shared with ${validSections.length} section(s)`
        };
    },

    /**
     * Get notes shared with a student's section
     */
    async getNotesForStudent(studentId: string): Promise<any[]> {
        const User = (await import('../../auth/user.model')).default;
        const student = await User.findById(studentId);
        if (!student?.erpTokens?.sections) return [];

        const sectionIds = student.erpTokens.sections.map((s: any) => s.erpSectionId);

        const notes = await SharedNoteModel.find({
            sharedWithSections: { $in: sectionIds },
            isActive: true
        }).sort({ sharedAt: -1 }).lean();

        return notes;
    },

    /**
     * Get notes shared by a teacher
     */
    async getTeacherSharedNotes(teacherId: string): Promise<any[]> {
        return SharedNoteModel.find({ sharedBy: teacherId, isActive: true })
            .sort({ sharedAt: -1 })
            .lean();
    },

    /**
     * Increment view count when student views note
     */
    async recordNoteView(noteId: string): Promise<void> {
        await SharedNoteModel.findOneAndUpdate(
            { noteId },
            { $inc: { viewCount: 1 } }
        );
    },

    /**
     * Deactivate a shared note
     */
    async deactivateNote(noteId: string, teacherId: string): Promise<boolean> {
        const note = await SharedNoteModel.findOne({ noteId, sharedBy: teacherId });
        if (!note) return false;
        note.isActive = false;
        await note.save();
        return true;
    },

    // ============================================================
    // CLASS BATTLE (OD11)
    // ============================================================

    /**
     * Create a class battle (teacher starts quiz battle for one section)
     */
    async createClassBattle(teacherId: string, data: {
        title: string;
        subject: string;
        topic: string;
        sectionId: string; // ERP section ID
        scheduledAt: Date;
        durationMinutes: number;
        totalQuestions: number;
        language: string;
        numberOfSets?: number; // 1-4, default 2
    }): Promise<any> {
        // Verify teacher has access to this section
        const erpClient = await createERPMeClient(teacherId);
        if (!erpClient) {
            throw new Error('No ERP connection');
        }

        const sectionsResponse = await erpClient.getTeacherSections();
        if (!sectionsResponse.success) {
            throw new Error('Failed to verify teacher sections');
        }

        const teacherSections = sectionsResponse.data.map((s: any) => s.sectionId);
        if (!teacherSections.includes(data.sectionId)) {
            throw new Error('You are not assigned to this section');
        }

        // Get students in section with consent
        const studentsResponse = await erpClient.getSectionStudents(data.sectionId);
        if (!studentsResponse.success || !studentsResponse.data?.length) {
            throw new Error('No students with consent in this section');
        }

        const consentedStudents = studentsResponse.data.filter((s: any) => s.consentState === 'GIVEN');
        if (consentedStudents.length === 0) {
            throw new Error('No students with consent GIVEN in this section');
        }

        // Create battle
        const battleId = `BATTLE_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const numberOfSets = Math.min(4, Math.max(1, data.numberOfSets || 2));

        // Assign sets to students (CT-5 logic: balanced, neighboring roll numbers different)
        const sets = this.assignSets(consentedStudents.map(s => s.permanentBrtsId), numberOfSets);

        const battle = await ClassBattleModel.create({
            battleId,
            title: data.title,
            subject: data.subject,
            topic: data.topic,
            teacherId,
            sectionId: data.sectionId,
            status: 'SCHEDULED',
            scheduledAt: data.scheduledAt,
            durationMinutes: data.durationMinutes,
            totalQuestions: data.totalQuestions,
            language: data.language,
            sets
        });

        return {
            success: true,
            battle,
            message: `Class battle created for ${consentedStudents.length} students across ${numberOfSets} sets`
        };
    },

    assignSets(studentIds: string[], numberOfSets: number): Array<{ setCode: string; studentIds: string[] }> {
        const sets: Array<{ setCode: string; studentIds: string[] }> = [];
        for (let i = 0; i < numberOfSets; i++) {
            sets.push({ setCode: String.fromCharCode(65 + i), studentIds: [] });
        }

        // Sort by roll number equivalent (using permanentBrtsId for deterministic assignment)
        const sorted = [...studentIds].sort();

        // Assign alternating to avoid neighbors having same set
        sorted.forEach((id, idx) => {
            const setIndex = idx % numberOfSets;
            sets[setIndex].studentIds.push(id);
        });

        return sets;
    },

    /**
     * Start a scheduled class battle
     */
    async startClassBattle(battleId: string, teacherId: string): Promise<any> {
        const battle = await ClassBattleModel.findOne({ battleId, teacherId });
        if (!battle) throw new Error('Battle not found or unauthorized');
        if (battle.status !== 'SCHEDULED') throw new Error(`Battle cannot be started in status: ${battle.status}`);

        // Generate questions using exam system
        const { examSystemService } = await import('./exam_system.service');

        // Create a blueprint for the battle
        const blueprint = await examSystemService.generateBlueprint(
            'CBSE', 'english', '10', battle.subject // Would get from teacher's config
        );

        // Override for battle
        blueprint.sections = [{
            name: 'Battle Round',
            marks: battle.totalQuestions,
            questionCount: battle.totalQuestions,
            questionType: 'MCQ',
            timeMinutes: battle.durationMinutes
        }];

        // Generate exam with fixed seed for fairness
        const seed = crypto.createHash('sha256')
            .update(battleId + '_SEED')
            .digest('hex')
            .slice(0, 16);

        const exam = await examSystemService.generateExamFromBlueprint(blueprint, seed, battle.language);

        // Store questions in battle (without answers for students)
        battle.status = 'ACTIVE';
        battle.startedAt = new Date();
        battle.questions = exam.questions;
        battle.answerKey = exam.answerKey;
        await battle.save();

        // Notify students (in-app notification would go here)
        return {
            success: true,
            battleId: battle.battleId,
            totalQuestions: exam.questions.length,
            durationMinutes: battle.durationMinutes,
            endTime: new Date(Date.now() + battle.durationMinutes * 60000),
            message: 'Battle started! Students can now join.'
        };
    },

    /**
     * Student joins class battle
     */
    async joinClassBattle(battleId: string, studentId: string): Promise<any> {
        const battle = await ClassBattleModel.findOne({ battleId });
        if (!battle) throw new Error('Battle not found');
        if (battle.status !== 'ACTIVE') throw new Error('Battle not active');
        if (new Date() > new Date(battle.startedAt!.getTime() + battle.durationMinutes * 60000)) {
            throw new Error('Battle ended');
        }

        // Find student's assigned set
        let assignedSet = battle.sets.find(s => s.studentIds.some((id: any) => id.toString() === studentId));
        if (!assignedSet) throw new Error('You are not assigned to this battle');

        // Check if already submitted
        const existingResult = battle.results.find(r => r.studentId.toString() === studentId);
        if (existingResult) throw new Error('Already submitted');

        // Return questions for this set (without answers)
        const setQuestions = battle.questions.filter((q: any, idx: number) => {
            // Each set gets subset of questions - simplified for now
            return true; // All questions for now
        }).map((q: any) => ({
            questionNumber: q.questionNumber,
            type: q.type,
            question: q.question,
            options: q.options,
            marks: q.marks
        }));

        return {
            battleId: battle.battleId,
            title: battle.title,
            subject: battle.subject,
            topic: battle.topic,
            setCode: assignedSet.setCode,
            durationMinutes: battle.durationMinutes,
            endTime: new Date(battle.startedAt!.getTime() + battle.durationMinutes * 60000),
            questions: setQuestions
        };
    },

    /**
     * Submit battle answers
     */
    async submitBattleAnswers(battleId: string, studentId: string, answers: Record<number, any>): Promise<any> {
        const battle = await ClassBattleModel.findOne({ battleId });
        if (!battle) throw new Error('Battle not found');
        if (battle.status !== 'ACTIVE') throw new Error('Battle not active');

        const existingResult = battle.results.find(r => r.studentId.toString() === studentId);
        if (existingResult) throw new Error('Already submitted');

        // Find assigned set
        const assignedSet = battle.sets.find(s => s.studentIds.some((id: any) => id.toString() === studentId));
        if (!assignedSet) throw new Error('Not assigned to this battle');

        // Calculate score
        let score = 0;
        const results: any[] = [];

        for (const [qNum, studentAnswer] of Object.entries(answers)) {
            const key = battle.answerKey[qNum];
            const isCorrect = studentAnswer === key?.answer;
            const marks = isCorrect ? (key?.marks || 1) : 0;
            score += marks;

            results.push({
                questionNumber: parseInt(qNum),
                studentAnswer,
                correctAnswer: key?.answer,
                isCorrect,
                marksObtained: marks,
                maxMarks: key?.marks || 1
            });
        }

        const percentage = battle.totalQuestions > 0 ? (score / battle.totalQuestions) * 100 : 0;

        // Add to results
        battle.results.push({
            studentId: new mongoose.Types.ObjectId(String(studentId)),
            setCode: assignedSet.setCode,
            score,
            percentage,
            rank: 0, // Will calculate after all submissions
            answers
        });

        await battle.save();

        return {
            score,
            percentage,
            results,
            message: 'Answers submitted. Results will be available after battle ends.'
        };
    },

    /**
     * End battle and calculate rankings
     */
    async endClassBattle(battleId: string, teacherId: string): Promise<any> {
        const battle = await ClassBattleModel.findOne({ battleId, teacherId });
        if (!battle) throw new Error('Battle not found or unauthorized');
        if (battle.status !== 'ACTIVE') throw new Error('Battle not active');

        // Calculate ranks per set
        for (const set of battle.sets) {
            const setResults = battle.results
                .filter(r => r.setCode === set.setCode)
                .sort((a, b) => b.score - a.score);

            setResults.forEach((r, idx) => {
                r.rank = idx + 1;
            });
        }

        battle.status = 'ENDED';
        battle.endedAt = new Date();
        await battle.save();

        // Send QUIZ_SUMMARY to ERP (10.2, source: CLASS_BATTLE)
        await this.sendBattleResultsToERP(battle);

        return {
            success: true,
            message: 'Battle ended. Results sent to ERP.',
            results: battle.results
        };
    },

    async sendBattleResultsToERP(battle: any): Promise<void> {
        const items: any[] = [];

        for (const result of battle.results) {
            const User = (await import('../../auth/user.model')).default;
            const student = await User.findById(result.studentId);
            if (!student?.permanentBrtsId) continue;

            items.push({
                idempotencyKey: `quiz_battle_${battle.battleId}_${student.permanentBrtsId}`,
                schemaVersion: 1,
                kind: 'QUIZ_SUMMARY' as ResultKind,
                permanentBrtsId: student.permanentBrtsId,
                schoolId: student.erpTokens?.schoolId || student.tenantOrgId,
                occurredAt: battle.endedAt?.toISOString() || new Date().toISOString(),
                data: {
                    date: battle.endedAt?.toISOString().split('T')[0] || new Date().toISOString().split('T')[0],
                    battles: 1,
                    wins: result.rank === 1 ? 1 : 0,
                    subjects: [battle.subject],
                    source: 'CLASS_BATTLE',
                    sectionId: battle.sectionId
                }
            });
        }

        if (items.length > 0) {
            await erpOutboxService.queueResults(items);
        }
    },

    /**
     * Get battle results for teacher
     */
    async getBattleResults(battleId: string, teacherId: string): Promise<any> {
        const battle = await ClassBattleModel.findOne({ battleId, teacherId });
        if (!battle) throw new Error('Battle not found or unauthorized');

        // Enrich with student names
        const User = (await import('../../auth/user.model')).default;
        const studentIds = battle.results.map(r => r.studentId);
        const students = await User.find({ _id: { $in: studentIds } }).select('firstName lastName permanentBrtsId').lean();
        const studentMap = new Map(students.map(s => [s._id.toString(), s]));

        const enrichedResults = battle.results.map(r => ({
            ...(typeof (r as any).toObject === 'function' ? (r as any).toObject() : r),
            studentName: studentMap.get(r.studentId.toString())?.firstName + ' ' + studentMap.get(r.studentId.toString())?.lastName,
            permanentBrtsId: studentMap.get(r.studentId.toString())?.permanentBrtsId
        }));

        return {
            battle: {
                battleId: battle.battleId,
                title: battle.title,
                subject: battle.subject,
                topic: battle.topic,
                sectionId: battle.sectionId,
                status: battle.status,
                scheduledAt: battle.scheduledAt,
                startedAt: battle.startedAt,
                endedAt: battle.endedAt,
                durationMinutes: battle.durationMinutes,
                totalQuestions: battle.totalQuestions
            },
            results: enrichedResults
        };
    },

    /**
     * Get teacher's battles
     */
    async getTeacherBattles(teacherId: string, status?: string): Promise<any[]> {
        const query: any = { teacherId };
        if (status) query.status = status;
        return ClassBattleModel.find(query).sort({ scheduledAt: -1 }).lean();
    }
};