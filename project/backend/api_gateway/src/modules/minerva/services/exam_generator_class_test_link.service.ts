import mongoose, { Schema, Document } from 'mongoose';
import { examSystemService } from './exam_system.service';
import { classTestScheduler } from './class_test_scheduler.service';
import { getProviderResponse } from '../../../shared/services/openai.service';
import * as crypto from 'crypto';

/**
 * Exam Generator <-> Class Test Link Service (B-19)
 * Allows using a generated exam paper as a class test source
 * Implements: Exam Generator <-> class test link (a generator paper as a test source)
 */

export interface IExamGeneratorPaper extends Document {
    paperId: string;
    title: string;
    teacherId: mongoose.Types.ObjectId;
    board: string;
    medium: string;
    class: string;
    subject: string;
    mode: 'SYLLABUS' | 'OLD_PAPER'; // Generator mode
    blueprint: any;
    questions: any[];
    answerKey: Record<number, any>;
    sourceMaterial: {
        type: 'PDF' | 'SYLLABUS' | 'OLD_PAPER';
        fileName?: string;
        fileUrl?: string;
        topics?: string[];
        chapters?: string[];
    };
    status: 'GENERATED' | 'USED_AS_TEST' | 'ARCHIVED';
    usedAsClassTestId?: mongoose.Types.ObjectId;
    generatedAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

const ExamGeneratorPaperSchema = new Schema({
    paperId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    board: { type: String, required: true, index: true },
    medium: { type: String, required: true },
    class: { type: String, required: true, index: true },
    subject: { type: String, required: true, index: true },
    mode: { type: String, enum: ['SYLLABUS', 'OLD_PAPER'], required: true },
    blueprint: { type: Schema.Types.Mixed, required: true },
    questions: [{ type: Schema.Types.Mixed }],
    answerKey: { type: Schema.Types.Mixed, required: true },
    sourceMaterial: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['GENERATED', 'USED_AS_TEST', 'ARCHIVED'], default: 'GENERATED', index: true },
    usedAsClassTestId: { type: Schema.Types.ObjectId, ref: 'ClassTest' }
}, { timestamps: true });

ExamGeneratorPaperSchema.index({ teacherId: 1, status: 1 });
ExamGeneratorPaperSchema.index({ board: 1, class: 1, subject: 1, status: 1 });

export const ExamGeneratorPaperModel = mongoose.model<IExamGeneratorPaper>('ExamGeneratorPaper', ExamGeneratorPaperSchema);

export const examGeneratorClassTestLink = {
    // ---------------------------------------------------------
    // 1. Save Generated Paper (from Exam Generator)
    // ---------------------------------------------------------
    async saveGeneratedPaper(teacherId: string, data: {
        title: string;
        board: string;
        medium: string;
        class: string;
        subject: string;
        mode: 'SYLLABUS' | 'OLD_PAPER';
        blueprint: any;
        questions: any[];
        answerKey: Record<number, any>;
        sourceMaterial: {
            type: 'PDF' | 'SYLLABUS' | 'OLD_PAPER';
            fileName?: string;
            fileUrl?: string;
            topics?: string[];
            chapters?: string[];
        };
    }): Promise<any> {
        const paperId = `EXAM_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const paper = await ExamGeneratorPaperModel.create({
            paperId,
            title: data.title,
            teacherId,
            board: data.board,
            medium: data.medium,
            class: data.class,
            subject: data.subject,
            mode: data.mode,
            blueprint: data.blueprint,
            questions: data.questions,
            answerKey: data.answerKey,
            sourceMaterial: data.sourceMaterial,
            status: 'GENERATED'
        });

        return {
            success: true,
            paper,
            message: 'Paper saved. Can be used as a class test source.'
        };
    },

    // ---------------------------------------------------------
    // 2. List Teacher's Generated Papers
    // ---------------------------------------------------------
    async getTeacherPapers(teacherId: string, status?: string): Promise<any[]> {
        const query: any = { teacherId };
        if (status) query.status = status;
        return ExamGeneratorPaperModel.find(query).sort({ generatedAt: -1 }).lean();
    },

    // ---------------------------------------------------------
    // 3. Use Paper as Class Test (B-19)
    // ---------------------------------------------------------
    async createClassTestFromPaper(teacherId: string, data: {
        paperId: string;
        classTestConfig: {
            title: string;
            assignedSections: string[];
            startTime: Date;
            endTime: Date;
            allowRetake: boolean;
            shuffleQuestions: boolean;
            numberOfSets: number;
            language: string;
        };
    }): Promise<any> {
        const paper = await ExamGeneratorPaperModel.findOne({ paperId: data.paperId, teacherId });
        if (!paper) throw new Error('Paper not found or unauthorized');

        if (paper.status === 'USED_AS_TEST') {
            throw new Error('This paper has already been used as a class test');
        }

        // Use paper's questions and blueprint for class test
        const test = await classTestScheduler.scheduleClassTest(teacherId, {
            title: data.classTestConfig.title,
            subject: paper.subject,
            board: paper.board,
            medium: paper.medium,
            class: paper.class,
            date: data.classTestConfig.startTime,
            startTime: data.classTestConfig.startTime.toTimeString().slice(0, 5),
            durationMinutes: Math.round((data.classTestConfig.endTime.getTime() - data.classTestConfig.startTime.getTime()) / 60000),
            joinWindowMinutes: 10,
            numberOfSets: data.classTestConfig.numberOfSets,
            language: data.classTestConfig.language,
            questionTypes: 'AUTO_ONLY',
            blueprintOverrides: paper.blueprint,
            sourceMaterials: []
        });

        // Update paper status
        paper.status = 'USED_AS_TEST';
        paper.usedAsClassTestId = test.testId;
        await paper.save();

        // Update class test with paper's questions
        const ClassTest = (await import('../models/class_test.model')).default;
        await ClassTest.findByIdAndUpdate(test.testId, {
            questions: paper.questions,
            answerKey: paper.answerKey,
            blueprint: paper.blueprint,
            sourcePaperId: paper._id
        });

        return {
            success: true,
            classTestId: test.testId,
            paperId: paper.paperId,
            message: 'Class test created from exam paper'
        };
    },

    // ---------------------------------------------------------
    // 4. Get Paper Details
    // ---------------------------------------------------------
    async getPaper(paperId: string, teacherId: string): Promise<any> {
        const paper = await ExamGeneratorPaperModel.findOne({ paperId, teacherId });
        if (!paper) throw new Error('Paper not found');
        return paper;
    },

    // ---------------------------------------------------------
    // 5. Generate Paper from Syllabus (Exam Generator SYLLABUS mode)
    // ---------------------------------------------------------
    async generateFromSyllabus(teacherId: string, data: {
        title: string;
        board: string;
        medium: string;
        class: string;
        subject: string;
        chapters?: string[];
        topics?: string[];
        blueprintOverrides?: any;
    }): Promise<any> {
        // Get curriculum
        const curriculum = await (await import('./curriculum_sync.service')).curriculumSyncService.getCurriculum(
            data.board, data.medium, data.class, data.subject
        );

        // Build blueprint
        const blueprint = await examSystemService.generateBlueprint(
            data.board, data.medium, data.class, data.subject, data.blueprintOverrides
        );

        // Filter chapters if specified
        let relevantChapters = curriculum.chapters;
        if (data.chapters && data.chapters.length > 0) {
            relevantChapters = curriculum.chapters.filter(ch => data.chapters!.includes(ch.title));
        }

        // Distribute questions across selected chapters
        blueprint.sections = this.distributeQuestionsAcrossChapters(blueprint, relevantChapters);

        // Generate exam
        const exam = await examSystemService.generateExamFromBlueprint(blueprint);

        // Save as generated paper
        const paper = await this.saveGeneratedPaper(teacherId, {
            title: data.title,
            board: data.board,
            medium: data.medium,
            class: data.class,
            subject: data.subject,
            mode: 'SYLLABUS',
            blueprint,
            questions: exam.questions,
            answerKey: exam.answerKey,
            sourceMaterial: {
                type: 'SYLLABUS',
                chapters: relevantChapters.map(c => c.title),
                topics: data.topics
            }
        });

        return paper;
    },

    // ---------------------------------------------------------
    // 6. Generate Paper from Old Paper (Exam Generator OLD_PAPER mode)
    // ---------------------------------------------------------
    async generateFromOldPaper(teacherId: string, data: {
        title: string;
        board: string;
        medium: string;
        class: string;
        subject: string;
        fileBuffer: Buffer;
        fileName: string;
        blueprintOverrides?: any;
    }): Promise<any> {
        // Parse old paper
        const parsed = await examSystemService.parseOldPaper(data.fileBuffer, data.fileName);

        // Build blueprint from parsed paper or use overrides
        const blueprint = await examSystemService.generateBlueprint(
            data.board, data.medium, data.class, data.subject, data.blueprintOverrides
        );

        // Use parsed questions as style reference, generate new ones
        const styleContext = {
            questionStyle: parsed.questions.slice(0, 5).map(q => ({
                type: q.type,
                difficulty: q.difficulty,
                bloomLevel: q.bloomLevel,
                marks: q.marks
            })),
            topics: parsed.metadata
        };

        // Generate new exam with similar style
        const exam = await examSystemService.generateExamFromBlueprint(blueprint);

        // Save as generated paper
        const paper = await this.saveGeneratedPaper(teacherId, {
            title: data.title,
            board: data.board,
            medium: data.medium,
            class: data.class,
            subject: data.subject,
            mode: 'OLD_PAPER',
            blueprint,
            questions: exam.questions,
            answerKey: exam.answerKey,
            sourceMaterial: {
                type: 'OLD_PAPER',
                fileName: data.fileName,
                topics: parsed.questions.map(q => q.topic)
            }
        });

        return paper;
    },

    distributeQuestionsAcrossChapters(blueprint: any, chapters: any[]): any {
        const totalQuestions = blueprint.sections.reduce((sum: number, s: any) => sum + s.questionCount, 0);
        const questionsPerChapter = Math.max(1, Math.floor(totalQuestions / chapters.length));

        blueprint.sections = blueprint.sections.map((section: any) => ({
            ...section,
            questionCount: Math.min(section.questionCount, questionsPerChapter * chapters.length),
            chapterDistribution: chapters.map((ch: any, idx: number) => ({
                chapter: ch.title,
                questionCount: Math.floor(section.questionCount / chapters.length) + (idx < section.questionCount % chapters.length ? 1 : 0)
            }))
        }));

        return blueprint;
    },

    // ---------------------------------------------------------
    // 7. Archive Paper
    // ---------------------------------------------------------
    async archivePaper(paperId: string, teacherId: string): Promise<boolean> {
        const paper = await ExamGeneratorPaperModel.findOne({ paperId, teacherId });
        if (!paper) return false;
        paper.status = 'ARCHIVED';
        await paper.save();
        return true;
    },

    // ---------------------------------------------------------
    // 8. Export Paper (for sharing/backup)
    // ---------------------------------------------------------
    async exportPaper(paperId: string, teacherId: string): Promise<string> {
        const paper = await ExamGeneratorPaperModel.findOne({ paperId, teacherId });
        if (!paper) throw new Error('Paper not found');
        return JSON.stringify(paper.toObject(), null, 2);
    }
};