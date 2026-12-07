import { getDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { getProviderResponse } from '../../../shared/services/openai.service';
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
    bloomLevel: 'REMEMBER' | 'UNDERSTAND' | 'APPLY' | 'ANALYZE' | 'EVALUATE' | 'CREATE';
    topic: string;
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
            throw new Error(`Official syllabus not available for ${board}/${medium}/${class_}/${subject}`);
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
    async generateExamFromBlueprint(blueprint: ExamBlueprint, seed?: string, language: string = 'english'): Promise<GeneratedExam> {
        const useSeed = seed || crypto.randomBytes(16).toString('hex');
        const questions: ExamQuestion[] = [];
        const answerKey: Record<number, any> = {};
        let questionNum = 1;

        for (const section of blueprint.sections) {
            for (let i = 0; i < section.questionCount; i++) {
                const question = await this.generateQuestion(
                    blueprint,
                    section,
                    questionNum,
                    useSeed,
                    language
                );

                questions.push(question);
                answerKey[questionNum] = {
                    answer: question.correctAnswer ?? question.question, // For non-MCQ
                    explanation: await this.generateExplanation(question, language),
                    marks: question.marks,
                    difficulty: question.difficulty,
                    bloomLevel: question.bloomLevel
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
                version: '1.0',
                curriculumVersionId: '', // Would be set from curriculum
                seed: useSeed
            }
        };
    },

    async generateQuestion(
        blueprint: ExamBlueprint,
        section: ExamSection,
        questionNum: number,
        seed: string,
        language: string
    ): Promise<ExamQuestion> {
        // Get curriculum topics for context
        const curriculum = await curriculumSyncService.getCurriculum(
            blueprint.board, blueprint.medium, blueprint.class, blueprint.subject
        );

        // Build prompt for AI
        const topicContext = curriculum.chapters.slice(0, 5).map(ch => ({
            chapter: ch.title,
            topics: ch.topics.slice(0, 3).map(t => t.title)
        }));

        const prompt = this.buildQuestionPrompt(blueprint, section, topicContext, questionNum, seed, language);

        try {
            const response = await getProviderResponse([
                {
                    role: 'system',
                    content: `You are an expert ${blueprint.subject} exam paper setter for ${blueprint.board} Board, Class ${blueprint.class}, ${blueprint.medium} medium.
Generate ONE ${section.questionType} question strictly following NEP 2020 guidelines.
RULES:
1. Question MUST be from the official curriculum topics provided
2. Difficulty: ${this.getDifficultyDistribution(blueprint.difficultyDistribution)}
3. Bloom's Level: ${this.getBloomDistribution(blueprint.bloomTaxonomy)}
4. Language: ${language} (write everything in ${language} script)
5. For MCQ: 4 options, exactly 1 correct, plausible distractors
6. For VSA/SA/LA: Clear marking scheme
7. Include detailed explanation
8. NEVER repeat questions - use seed for variation: ${seed}`
                },
                {
                    role: 'user',
                    content: prompt
                }
            ], { jsonMode: true, maxTokens: 2000, temperature: 0.3, taskType: 'exam' });

            const content = response?.choices?.[0]?.message?.content || '{}';
            const parsed = JSON.parse(content);

            return {
                questionNumber: questionNum,
                section: section.name,
                type: section.questionType,
                question: parsed.question,
                options: parsed.options,
                correctAnswer: parsed.correctAnswer,
                marks: section.marks / section.questionCount,
                difficulty: parsed.difficulty || 'MEDIUM',
                bloomLevel: parsed.bloomLevel || 'UNDERSTAND',
                topic: parsed.topic || 'General',
                subTopic: parsed.subTopic,
                language,
                diagramRequired: parsed.diagramRequired || false,
                diagramType: parsed.diagramType
            };
        } catch (err: any) {
            // Fallback question
            return this.getFallbackQuestion(blueprint, section, questionNum, language);
        }
    },

    getDifficultyDistribution(dist: { easy: number; medium: number; hard: number }): string {
        const arr = [];
        if (dist.easy) arr.push(`EASY: ${dist.easy}%`);
        if (dist.medium) arr.push(`MEDIUM: ${dist.medium}%`);
        if (dist.hard) arr.push(`HARD: ${dist.hard}%`);
        return arr.join(', ');
    },

    getBloomDistribution(bloom: Record<string, number>): string {
        const arr = [];
        for (const [level, pct] of Object.entries(bloom)) {
            if (pct) arr.push(`${level.toUpperCase()}: ${pct}%`);
        }
        return arr.join(', ');
    },

    buildQuestionPrompt(
        blueprint: ExamBlueprint,
        section: ExamSection,
        topicContext: any[],
        questionNum: number,
        seed: string,
        language: string
    ): string {
        return `Generate Question ${questionNum} for ${blueprint.subject}:

BLUEPRINT CONTEXT:
- Board: ${blueprint.board} | Class: ${blueprint.class} | Medium: ${blueprint.medium}
- Section: ${section.name} (${section.marks} marks, ${section.questionCount} questions)
- Type: ${section.questionType}
- Time per question: ~${Math.round(section.timeMinutes / section.questionCount)} min

CURRICULUM TOPICS (choose from these):
${JSON.stringify(topicContext, null, 2)}

REQUIREMENTS:
- Question type: ${section.questionType}
- Difficulty distribution: ${this.getDifficultyDistribution(blueprint.difficultyDistribution)}
- Bloom's taxonomy: ${this.getBloomDistribution(blueprint.bloomTaxonomy)}
- Language: ${language} (write question, options, explanation in ${language} script)
- Seed for variation: ${seed}

OUTPUT FORMAT (JSON only):
{
  "question": "Question text in ${language}",
  "options": ["Option A", "Option B", "Option C", "Option D"],  // Only for MCQ
  "correctAnswer": 0,  // 0-based index for MCQ, null for others
  "difficulty": "EASY|MEDIUM|HARD",
  "bloomLevel": "REMEMBER|UNDERSTAND|APPLY|ANALYZE|EVALUATE|CREATE",
  "topic": "Specific chapter/topic from curriculum",
  "subTopic": "Specific sub-topic",
  "explanation": "Detailed solution in ${language}",
  "diagramRequired": false,
  "diagramType": "flowchart|diagram|graph|none"
}`;
    },

    getFallbackQuestion(blueprint: ExamBlueprint, section: ExamSection, questionNum: number, language: string): ExamQuestion {
        return {
            questionNumber: questionNum,
            section: section.name,
            type: section.questionType,
            question: language === 'hindi' ? 'नमूना प्रश्न' : language === 'gujarati' ? 'નમૂનો પ્રશ્ન' : 'Sample question',
            options: language === 'hindi' ? ['विकल्प A', 'विकल्प B', 'विकल्प C', 'विकल्प D'] :
                     language === 'gujarati' ? ['વિકલ્પ A', 'વિકલ્પ B', 'વિકલ્પ C', 'વિકલ્પ D'] :
                     ['Option A', 'Option B', 'Option C', 'Option D'],
            correctAnswer: 0,
            marks: section.marks / section.questionCount,
            difficulty: 'MEDIUM',
            bloomLevel: 'UNDERSTAND',
            topic: 'General',
            language,
            diagramRequired: false
        };
    },

    async generateExplanation(question: ExamQuestion, language: string): Promise<string> {
        const prompt = `Write a detailed step-by-step explanation for this ${question.type} question in ${language}:

Question: ${question.question}
${question.options ? 'Options: ' + question.options.join(', ') : ''}
Correct Answer: ${question.correctAnswer !== undefined ? (question.options?.[question.correctAnswer] || question.correctAnswer) : 'N/A'}
Marks: ${question.marks}
Difficulty: ${question.difficulty}
Topic: ${question.topic}

Provide:
1. Concept explanation
2. Step-by-step solution
3. Common mistakes to avoid
4. Related concepts`;

        try {
            const response = await getProviderResponse([
                { role: 'system', content: 'You are an expert teacher writing clear explanations.' },
                { role: 'user', content: prompt }
            ], { maxTokens: 1000, temperature: 0.2, taskType: 'explanation' });

            return response?.choices?.[0]?.message?.content || 'Explanation not available';
        } catch {
            return 'Explanation not available';
        }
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
        const ClassTest = require('../minerva/models/class_test.model').default;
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
        const ClassTest = require('../minerva/models/class_test.model').default;
        const test = await ClassTest.findById(testId);

        if (!test) throw new Error('Test not found');
        if (new Date() > test.endTime) throw new Error('Test ended');
        if (new Date() < test.startTime) throw new Error('Test not started');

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

        return this.generateExamFromBlueprint(blueprint, config.seed, 'english');
    }
};