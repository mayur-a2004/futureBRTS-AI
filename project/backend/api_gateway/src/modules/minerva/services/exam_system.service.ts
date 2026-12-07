import { getDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { questionsFromBook } from '../bookQuestions';
import { HttpError } from '../../../shared/utils/sendError';
import CurriculumSync from '../models/curriculum_sync.model';
import { curriculumSyncService } from './curriculum_sync.service';
import { mediaLanguageEngine } from './media_language_engine.service';
import * as crypto from 'crypto';
import * as cheerio from 'cheerio';

/**
 * Exam System (Track X)
 * - NEP Blueprint paper generator
 * - DOCX/PPTX reader for old papers
 * - Generator ↔ Class Test core
 * - Battle fairness (R6: same paper for all)
 */

interface ExamBlueprint {
    board: string;
    medium: string;
    class: string;
    subject: string;
    totalMarks: number;
    durationMinutes: number;
    sections: ExamSection[];
    difficultyDistribution: { easy: number; medium: number; hard: number };
    bloomTaxonomy: { remember: number; understand: number; apply: number; analyze: number; evaluate: number; create: number };
    topic?: string;   // one chapter; without it the paper reads pages from the whole book
}

interface ExamSection {
    name: string;
    marks: number;
    questionCount: number;
    questionType: 'MCQ' | 'VSA' | 'SA' | 'LA' | 'CASE_STUDY';
    timeMinutes: number;
}

interface GeneratedExam {
    blueprint: ExamBlueprint;
    questions: ExamQuestion[];
    answerKey: Record<number, { answer: any; explanation: string; marks: number; difficulty: string; bloomLevel: string }>;
    metadata: {
        generatedAt: Date;
        version: string;
        curriculumVersionId: string;
        seed: string;
        source?: 'TEXTBOOK' | 'AI_GENERAL';
        shortSections?: { section: string; wanted: number; made: number }[];
        droppedUnsure?: number;
    };
}

interface ExamQuestion {
    questionNumber: number;
    section: string;
    type: 'MCQ' | 'VSA' | 'SA' | 'LA' | 'CASE_STUDY';
    question: string;
    options?: string[];
    correctAnswer?: number;
    marks: number;
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    bloomLevel?: 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'ANALYZE' | 'EVALUATE' | 'CREATE';
    topic: string;
    source?: 'TEXTBOOK' | 'AI_GENERAL';
    page?: number;
    bookTitle?: string;
    sourceUrl?: string;
    chapter?: string;
    evidence?: string;
    subTopic?: string;
    language: string;
    diagramRequired?: boolean;
    diagramType?: string;
}

export const examSystemService = {
    // ---------------------------------------------------------
    // 1. NEP Blueprint Generator
    // ---------------------------------------------------------
    async generateBlueprint(board: string, medium: string, class_: string, subject: string, overrides?: Partial<ExamBlueprint>): Promise<ExamBlueprint> {
        // Get official curriculum
        const curriculum = await curriculumSyncService.getCurriculum(board, medium, class_, subject);

        if (curriculum.status === 'NOT_AVAILABLE') {
            throw new HttpError(422, 'NO_SYLLABUS', `The official syllabus for ${board} ${medium} Class ${class_} ${subject} is not in the curriculum master yet.`);
        }

        // NEP-based default blueprints per subject
        const defaultBlueprints: Record<string, ExamBlueprint> = {
            mathematics: {
                board, medium, class: class_, subject,
                totalMarks: 80,
                durationMinutes: 180,
                sections: [
                    { name: 'Section A - MCQ', marks: 20, questionCount: 20, questionType: 'MCQ', timeMinutes: 30 },
                    { name: 'Section B - VSA', marks: 10, questionCount: 5, questionType: 'VSA', timeMinutes: 20 },
                    { name: 'Section C - SA', marks: 18, questionCount: 6, questionType: 'SA', timeMinutes: 50 },
                    { name: 'Section D - LA', marks: 32, questionCount: 4, questionType: 'LA', timeMinutes: 80 }
                ],
                difficultyDistribution: { easy: 30, medium: 50, hard: 20 },
                bloomTaxonomy: { remember: 15, understand: 25, apply: 30, analyze: 20, evaluate: 5, create: 5 }
            },
            science: {
                board, medium, class: class_, subject,
                totalMarks: 80,
                durationMinutes: 180,
                sections: [
                    { name: 'Section A - MCQ', marks: 20, questionCount: 20, questionType: 'MCQ', timeMinutes: 30 },
                    { name: 'Section B - VSA', marks: 12, questionCount: 6, questionType: 'VSA', timeMinutes: 25 },
                    { name: 'Section C - SA', marks: 21, questionCount: 7, questionType: 'SA', timeMinutes: 55 },
                    { name: 'Section D - LA', marks: 27, questionCount: 3, questionType: 'LA', timeMinutes: 70 }
                ],
                difficultyDistribution: { easy: 25, medium: 50, hard: 25 },
                bloomTaxonomy: { remember: 20, understand: 25, apply: 25, analyze: 20, evaluate: 5, create: 5 }
            },
            social_science: {
                board, medium, class: class_, subject,
                totalMarks: 80,
                durationMinutes: 180,
                sections: [
                    { name: 'Section A - MCQ', marks: 20, questionCount: 20, questionType: 'MCQ', timeMinutes: 30 },
                    { name: 'Section B - SA', marks: 30, questionCount: 10, questionType: 'SA', timeMinutes: 60 },
                    { name: 'Section C - LA', marks: 30, questionCount: 3, questionType: 'LA', timeMinutes: 90 }
                ],
                difficultyDistribution: { easy: 30, medium: 50, hard: 20 },
                bloomTaxonomy: { remember: 25, understand: 30, apply: 20, analyze: 15, evaluate: 5, create: 5 }
            },
            english: {
                board, medium, class: class_, subject,
                totalMarks: 80,
                durationMinutes: 180,
                sections: [
                    { name: 'Section A - Reading', marks: 20, questionCount: 10, questionType: 'MCQ', timeMinutes: 30 },
                    { name: 'Section B - Writing', marks: 20, questionCount: 2, questionType: 'LA', timeMinutes: 50 },
                    { name: 'Section C - Grammar', marks: 15, questionCount: 15, questionType: 'VSA', timeMinutes: 30 },
                    { name: 'Section D - Literature', marks: 25, questionCount: 5, questionType: 'SA', timeMinutes: 70 }
                ],
                difficultyDistribution: { easy: 30, medium: 50, hard: 20 },
                bloomTaxonomy: { remember: 20, understand: 30, apply: 20, analyze: 20, evaluate: 5, create: 5 }
            }
        };

        const baseBlueprint = defaultBlueprints[subject.toLowerCase()] || defaultBlueprints.mathematics;

        // Adjust based on curriculum chapters
        const chapterCount = curriculum.chapters.length;
        if (chapterCount > 0) {
            // Distribute questions across chapters proportionally
            baseBlueprint.sections = this.distributeQuestionsAcrossChapters(baseBlueprint, curriculum.chapters);
        }

        return { ...baseBlueprint, ...overrides };
    },

    distributeQuestionsAcrossChapters(blueprint: ExamBlueprint, chapters: any[]): ExamSection[] {
        const totalQuestions = blueprint.sections.reduce((sum, s) => sum + s.questionCount, 0);
        const questionsPerChapter = Math.max(1, Math.floor(totalQuestions / chapters.length));

        return blueprint.sections.map(section => ({
            ...section,
            questionCount: Math.min(section.questionCount, questionsPerChapter * chapters.length)
        }));
    },

    // ---------------------------------------------------------
    // 2. Question Generation from Blueprint
    // ---------------------------------------------------------
    // Each section is written from the pages of the official textbook (each question names its
    // page and the words of the page that hold the answer) and checked by the server: the quote is
    // on the page, number answers are worked out on the calculator, MCQ answers are read a second
    // time. No book for a school class → NO_TEXTBOOK. Nothing is filled in: a section that came
    // back short says so in metadata.shortSections, and no "sample question" is ever made up.
    async generateExamFromBlueprint(blueprint: ExamBlueprint, seed?: string, language: string = 'english'): Promise<GeneratedExam> {
        const useSeed = seed || crypto.randomBytes(16).toString('hex');
        const questions: ExamQuestion[] = [];
        const answerKey: Record<number, any> = {};
        const shortSections: { section: string; wanted: number; made: number }[] = [];
        const dropped: { reason: string; question: string }[] = [];
        let source: 'TEXTBOOK' | 'AI_GENERAL' = 'TEXTBOOK';
        let questionNum = 1;

        for (const section of blueprint.sections) {
            const set = await questionsFromBook({
                board: blueprint.board, standard: blueprint.class, subject: blueprint.subject,
                topic: blueprint.topic, language: language || blueprint.medium,
                count: section.questionCount, type: section.questionType,
            });
            source = set.source;
            dropped.push(...set.dropped);
            if (set.questions.length < section.questionCount) shortSections.push({ section: section.name, wanted: section.questionCount, made: set.questions.length });
            const each = section.questionCount ? section.marks / section.questionCount : 0;
            for (const q of set.questions) {
                questions.push({
                    questionNumber: questionNum,
                    section: section.name,
                    type: section.questionType,
                    question: q.question,
                    options: q.options,
                    correctAnswer: q.correctAnswer,
                    marks: each,
                    difficulty: q.difficulty.toUpperCase() as ExamQuestion['difficulty'],
                    topic: blueprint.topic || q.chapter || blueprint.subject,
                    language,
                    source: q.source,
                    page: q.page,
                    bookTitle: q.bookTitle,
                    sourceUrl: q.sourceUrl,
                    chapter: q.chapter,
                    evidence: q.evidence,
                });
                answerKey[questionNum] = {
                    answer: section.questionType === 'MCQ' ? q.correctAnswer : q.modelAnswer,
                    explanation: q.explanation,
                    evidence: q.evidence || '',
                    page: q.page ?? null,
                    marks: each,
                    difficulty: q.difficulty.toUpperCase(),
                };
                questionNum++;
            }
        }

        return {
            blueprint,
            questions,
            answerKey,
            metadata: {
                generatedAt: new Date(),
                version: '2.0',
                curriculumVersionId: '',
                seed: useSeed,
                source,
                shortSections,
                droppedUnsure: dropped.length,
            }
        };
    },

    // ---------------------------------------------------------
    // 3. DOCX/PPTX Reader for Old Papers
    // ---------------------------------------------------------
    async parseOldPaper(fileBuffer: Buffer, fileName: string): Promise<{
        questions: ExamQuestion[];
        metadata: { board?: string; class?: string; subject?: string; year?: number; totalMarks?: number };
    }> {
        const ext = fileName.split('.').pop()?.toLowerCase();

        if (ext === 'docx') {
            return this.parseDocx(fileBuffer);
        } else if (ext === 'pptx') {
            return this.parsePptx(fileBuffer);
        } else if (ext === 'pdf') {
            return this.parsePdf(fileBuffer);
        }

        throw new Error(`Unsupported file format: ${ext}`);
    },

    async parseDocx(buffer: Buffer): Promise<any> {
        // Would use mammoth.js or similar
        // Placeholder implementation
        return {
            questions: [],
            metadata: {}
        };
    },

    async parsePptx(buffer: Buffer): Promise<any> {
        // Would use pptx-genjs or similar
        return {
            questions: [],
            metadata: {}
        };
    },

    async parsePdf(buffer: Buffer): Promise<any> {
        const { parsePdf } = await import('../../../shared/services/files/readFile');
        const data = await parsePdf(buffer);

        // Extract questions from PDF text
        const text = data.text;
        // Would implement question extraction logic
        return {
            questions: [],
            metadata: { pages: data.numpages }
        };
    },

    // ---------------------------------------------------------
    // 4. Class Test Core (Teacher ↔ Student)
    // ---------------------------------------------------------
    async createClassTest(teacherId: string, config: {
        blueprint: ExamBlueprint;
        assignedSections: string[];
        startTime: Date;
        endTime: Date;
        allowRetake: boolean;
        shuffleQuestions: boolean;
    }): Promise<any> {
        // Generate exam (same paper for all - R6)
        const exam = await this.generateExamFromBlueprint(config.blueprint);

        // Store with teacher reference
        const ClassTest = require('../models/class_test.model').default;
        const test = await ClassTest.create({
            teacherId,
            blueprint: config.blueprint,
            questions: exam.questions,
            answerKey: exam.answerKey,
            assignedSections: config.assignedSections,
            startTime: config.startTime,
            endTime: config.endTime,
            allowRetake: config.allowRetake,
            shuffleQuestions: config.shuffleQuestions,
            status: 'SCHEDULED',
            seed: exam.metadata.seed // Store seed for reproducibility
        });

        return test;
    },

    async submitClassTest(testId: string, studentId: string, answers: Record<number, any>): Promise<any> {
        const ClassTest = require('../models/class_test.model').default;
        const test = await ClassTest.findById(testId);

        if (!test) throw new HttpError(404, 'NOT_FOUND', 'Test not found');
        if (new Date() > test.endTime) throw new HttpError(409, 'TEST_ENDED', 'Test ended');
        if (new Date() < test.startTime) throw new HttpError(409, 'TEST_NOT_STARTED', 'Test not started');

        // Calculate score
        let score = 0;
        const results: any[] = [];

        for (const [qNum, studentAnswer] of Object.entries(answers)) {
            const key = test.answerKey[qNum];
            const isCorrect = this.checkAnswer(key, studentAnswer, test.questions.find(q => q.questionNumber === parseInt(qNum)));
            const marks = isCorrect ? key.marks : 0;
            score += marks;

            results.push({
                questionNumber: parseInt(qNum),
                studentAnswer,
                correctAnswer: key.answer,
                isCorrect,
                marksObtained: marks,
                maxMarks: key.marks
            });
        }

        const percentage = (score / test.blueprint.totalMarks) * 100;

        // Save submission
        const Submission = require('../minerva/models/class_test_submission.model').default;
        await Submission.create({
            testId,
            studentId,
            answers,
            results,
            score,
            percentage,
            submittedAt: new Date()
        });

        return { score, percentage, results, totalMarks: test.blueprint.totalMarks };
    },

    checkAnswer(key: any, studentAnswer: any, question: ExamQuestion): boolean {
        if (question.type === 'MCQ') {
            return studentAnswer === key.answer;
        }
        // For subjective - would use AI grading
        return false;
    },

    // ---------------------------------------------------------
    // 5. Battle Fairness (R6: Same Paper for All)
    // ---------------------------------------------------------
    async generateBattlePaper(config: {
        subject: string;
        board: string;
        class: string;
        topic: string;
        difficulty: string;
        totalQuestions: number;
        seed: string; // Same seed for all participants
    }): Promise<GeneratedExam> {
        // Use fixed seed for all participants in battle
        const blueprint = await this.generateBlueprint(config.board, 'english', config.class, config.subject);

        // Override for battle
        blueprint.sections = [{
            name: 'Battle Round',
            marks: config.totalQuestions,
            questionCount: config.totalQuestions,
            questionType: 'MCQ',
            timeMinutes: config.totalQuestions * 1
        }];
        blueprint.difficultyDistribution = { easy: 20, medium: 60, hard: 20 };
        blueprint.topic = config.topic;

        return this.generateExamFromBlueprint(blueprint, config.seed, 'english');
    }
};