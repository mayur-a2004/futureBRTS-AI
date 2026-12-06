import { getDynamicConfig } from '../../../shared/utils/dynamicConfig';
import { getProviderResponse } from '../../../shared/services/openai.service';
import { mediaLanguageEngine } from './media_language_engine.service';
import { curriculumSyncService } from './curriculum_sync.service';
import * as crypto from 'crypto';

/**
 * Real Homework Checker (Track Z)
 * - AI grading of handwritten notebook images
 * - Step-by-step feedback
 * - Calibration mode for teacher verification
 * - Integration with curriculum for topic alignment
 */

interface HomeworkSubmission {
    studentId: string;
    imageUrl: string;
    subject: string;
    chapter: string;
    topic: string;
    board: string;
    medium: string;
    class: string | number;
    language: string;
    assignedBy?: string; // Teacher ID
    assignmentId?: string;
    metadata?: {
        dueDate?: Date;
        maxMarks?: number;
        instructions?: string;
    };
}

interface GradingResult {
    submissionId: string;
    studentId: string;
    status: 'GRADED' | 'PENDING_CALIBRATION' | 'UNREADABLE' | 'ERROR';
    overallScore: number; // 0-100
    maxScore: number;
    percentage: number;
    stepByStepFeedback: StepFeedback[];
    aiSummary: string;
    aiConfidence: number; // 0-1
    calibratedBy?: string; // Teacher ID
    calibratedAt?: Date;
    calibratedScore?: number;
    gradedAt: Date;
}

interface StepFeedback {
    stepNumber: number;
    stepType: 'CALCULATION' | 'CONCEPT' | 'DIAGRAM' | 'EXPLANATION' | 'FORMULA' | 'UNIT';
    studentWork: string; // What student wrote (extracted from image)
    isCorrect: boolean;
    correctAnswer: string;
    marksAwarded: number;
    maxMarks: number;
    feedback: string;
    feedbackLocal?: Record<string, string>;
    hint?: string;
    commonMistake?: string;
}

interface CalibrationRequest {
    submissionId: string;
    teacherId: string;
    adjustments: StepAdjustment[];
    overallComment: string;
}

interface StepAdjustment {
    stepNumber: number;
    newMarks: number;
    newIsCorrect: boolean;
    teacherFeedback: string;
}

export const homeworkCheckerService = {
    // ---------------------------------------------------------
    // 1. Grade Notebook Image (Main Entry)
    // ---------------------------------------------------------
    async gradeNotebookImage(submission: HomeworkSubmission): Promise<GradingResult> {
        const submissionId = `HW_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

        try {
            // 1. Extract text/math from image using AI Vision
            const extracted = await this.extractFromImage(submission.imageUrl, submission.language);

            if (!extracted || extracted.text.length < 10) {
                return this.createResult(submissionId, submission.studentId, 'UNREADABLE', 0, 0, 0, [],
                    'Could not read the notebook image. Please upload a clearer photo.', 0);
            }

            // 2. Get curriculum context for this topic
            const curriculum = await curriculumSyncService.getCurriculum(
                submission.board, submission.medium, String(submission.class), submission.subject
            );

            // 3. Build grading prompt with curriculum context
            const gradingPrompt = this.buildGradingPrompt(submission, extracted, curriculum);

            // 4. Call AI for grading
            const aiResult = await this.callGradingAI(gradingPrompt);

            // 5. Parse and validate AI response
            const parsed = this.parseGradingResponse(aiResult, submission);

            // 6. Check if calibration needed (low confidence or complex problems)
            const needsCalibration = parsed.aiConfidence < 0.7 ||
                parsed.stepByStepFeedback.some(s => s.stepType === 'EXPLANATION' && !s.isCorrect);

            return {
                submissionId,
                studentId: submission.studentId,
                status: needsCalibration ? 'PENDING_CALIBRATION' : 'GRADED',
                overallScore: parsed.overallScore,
                maxScore: parsed.maxScore,
                percentage: Math.round((parsed.overallScore / parsed.maxScore) * 100),
                stepByStepFeedback: parsed.stepByStepFeedback,
                aiSummary: parsed.aiSummary,
                aiConfidence: parsed.aiConfidence,
                gradedAt: new Date()
            };
        } catch (err: any) {
            console.error('[HomeworkChecker] Grading error:', err);
            return this.createResult(submissionId, submission.studentId, 'ERROR', 0, 0, 0, [],
                `Grading failed: ${err.message}`, 0);
        }
    },

    // ---------------------------------------------------------
    // 2. Extract Text/Math from Image (AI Vision)
    // ---------------------------------------------------------
    async extractFromImage(imageUrl: string, language: string): Promise<{ text: string; mathExpressions: string[]; diagrams: string[] } | null> {
        try {
            // Use AI vision to extract text
            const visionPrompt = `Extract ALL text, mathematical expressions, and describe any diagrams from this student's notebook image.
Language: ${language}
Return JSON:
{
  "text": "All readable text content",
  "mathExpressions": ["equation1", "equation2", ...],
  "diagrams": ["description1", "description2", ...],
  "legibilityScore": 0-100
}`;

            const response = await getProviderResponse([
                { role: 'system', content: 'You are an expert at reading student handwriting from notebook photos. Extract text accurately, including mathematical notation.' },
                { role: 'user', content: [{ type: 'text', text: visionPrompt }, { type: 'image_url', image_url: { url: imageUrl } }] }
            ], { jsonMode: true, maxTokens: 3000, temperature: 0.1, taskType: 'vision' });

            const content = response?.choices?.[0]?.message?.content || '{}';
            const parsed = JSON.parse(content);

            if (parsed.legibilityScore < 30) return null;

            return {
                text: parsed.text || '',
                mathExpressions: parsed.mathExpressions || [],
                diagrams: parsed.diagrams || []
            };
        } catch (err) {
            console.error('[HomeworkChecker] Vision extraction failed:', err);
            return null;
        }
    },

    // ---------------------------------------------------------
    // 3. Build Grading Prompt with Curriculum Context
    // ---------------------------------------------------------
    buildGradingPrompt(submission: HomeworkSubmission, extracted: any, curriculum: any): string {
        const chapter = curriculum.chapters.find((ch: any) =>
            ch.title.toLowerCase().includes(submission.chapter.toLowerCase()) ||
            ch.topics.some((t: any) => t.title.toLowerCase().includes(submission.topic.toLowerCase()))
        );

        const expectedConcepts = chapter ? chapter.topics.map((t: any) => t.title).join(', ') : submission.topic;

        return `Grade this student's notebook work for ${submission.subject} - ${submission.topic}.

STUDENT WORK (extracted from image):
Text: ${extracted.text}
Math Expressions: ${extracted.mathExpressions.join(', ') || 'None'}
Diagrams: ${extracted.diagrams.join(', ') || 'None'}

CURRICULUM CONTEXT:
Board: ${submission.board}
Class: ${String(submission.class)}
Subject: ${submission.subject}
Chapter: ${submission.chapter}
Topic: ${submission.topic}
Expected Concepts: ${expectedConcepts}
Medium: ${submission.medium}
Language: ${submission.language}

ASSIGNMENT CONTEXT:
${submission.metadata?.instructions ? `Instructions: ${submission.metadata.instructions}` : ''}
${submission.metadata?.maxMarks ? `Max Marks: ${submission.metadata.maxMarks}` : ''}

GRADING RULES:
1. Compare student work against curriculum expectations
2. Award marks per step (calculation, concept, formula, explanation, diagram, units)
3. Be strict but fair - partial credit for correct method with minor errors
4. Identify specific errors: calculation, concept misunderstanding, missing steps, wrong formula, units
5. Provide constructive feedback for each step
6. Language: ${submission.language} (write feedback in ${submission.language} script)
7. NEVER give full marks for incomplete work

OUTPUT FORMAT (JSON only):
{
  "overallScore": number,
  "maxScore": number,
  "stepByStepFeedback": [
    {
      "stepNumber": 1,
      "stepType": "CALCULATION|CONCEPT|DIAGRAM|EXPLANATION|FORMULA|UNIT",
      "studentWork": "What student wrote for this step",
      "isCorrect": boolean,
      "correctAnswer": "Correct answer/explanation",
      "marksAwarded": number,
      "maxMarks": number,
      "feedback": "Constructive feedback in ${submission.language}",
      "feedbackLocal": { "${submission.language}": "Feedback in ${submission.language}" },
      "hint": "Hint for improvement",
      "commonMistake": "Common error pattern if applicable"
    }
  ],
  "aiSummary": "Overall performance summary in ${submission.language}",
  "aiConfidence": 0.0-1.0
}`;
    },

    // ---------------------------------------------------------
    // 4. Call AI for Grading
    // ---------------------------------------------------------
    async callGradingAI(prompt: string): Promise<any> {
        const response = await getProviderResponse([
            { role: 'system', content: 'You are an expert teacher grading student notebooks. Follow the curriculum strictly. Output ONLY valid JSON.' },
            { role: 'user', content: prompt }
        ], { jsonMode: true, maxTokens: 4000, temperature: 0.1, taskType: 'grading' });

        return response?.choices?.[0]?.message?.content || '{}';
    },

    // ---------------------------------------------------------
    // 5. Parse and Validate AI Response
    // ---------------------------------------------------------
    parseGradingResponse(aiResponse: string, submission: HomeworkSubmission): any {
        try {
            let content = aiResponse.trim();
            if (content.includes('```')) {
                content = content.replace(/```json/gi, '').replace(/```/g, '').trim();
            }

            const parsed = JSON.parse(content);

            // Validate required fields
            if (!parsed.stepByStepFeedback || !Array.isArray(parsed.stepByStepFeedback)) {
                throw new Error('Missing stepByStepFeedback array');
            }

            // Normalize step feedback
            parsed.stepByStepFeedback = parsed.stepByStepFeedback.map((step: any, idx: number) => ({
                stepNumber: step.stepNumber || idx + 1,
                stepType: step.stepType || 'CALCULATION',
                studentWork: step.studentWork || '',
                isCorrect: Boolean(step.isCorrect),
                correctAnswer: step.correctAnswer || '',
                marksAwarded: Number(step.marksAwarded) || 0,
                maxMarks: Number(step.maxMarks) || 1,
                feedback: step.feedback || '',
                feedbackLocal: step.feedbackLocal || {},
                hint: step.hint,
                commonMistake: step.commonMistake
            }));

            // Calculate totals
            parsed.overallScore = parsed.stepByStepFeedback.reduce((sum: number, s: any) => sum + s.marksAwarded, 0);
            parsed.maxScore = parsed.stepByStepFeedback.reduce((sum: number, s: any) => sum + s.maxMarks, 0);
            parsed.aiConfidence = Number(parsed.aiConfidence) || 0.8;
            parsed.aiSummary = parsed.aiSummary || 'Grading completed by AI';

            return parsed;
        } catch (err: any) {
            console.error('[HomeworkChecker] Parse error:', err);
            throw new Error(`Failed to parse AI grading response: ${err.message}`);
        }
    },

    // ---------------------------------------------------------
    // 6. Calibration (Teacher Review)
    // ---------------------------------------------------------
    async calibrateGrade(calibration: CalibrationRequest): Promise<GradingResult> {
        // Fetch original result
        const original = await this.getGradingResult(calibration.submissionId);
        if (!original) throw new Error('Submission not found');

        // Apply teacher adjustments
        let newScore = 0;
        const adjustedFeedback = original.stepByStepFeedback.map(step => {
            const adj = calibration.adjustments.find(a => a.stepNumber === step.stepNumber);
            if (adj) {
                newScore += adj.newMarks;
                return {
                    ...step,
                    isCorrect: adj.newIsCorrect,
                    marksAwarded: adj.newMarks,
                    feedback: adj.teacherFeedback || step.feedback,
                    calibrated: true
                };
            }
            newScore += step.marksAwarded;
            return step;
        });

        const result: GradingResult = {
            ...original,
            status: 'GRADED',
            overallScore: newScore,
            percentage: Math.round((newScore / original.maxScore) * 100),
            stepByStepFeedback: adjustedFeedback,
            calibratedBy: calibration.teacherId,
            calibratedAt: new Date(),
            calibratedScore: newScore
        };

        // Save calibrated result
        await this.saveGradingResult(result);

        // Log audit
        await this.logCalibration(calibration, original, result);

        return result;
    },

    // ---------------------------------------------------------
    // 7. Batch Grading (for teacher assignments)
    // ---------------------------------------------------------
    async batchGrade(submissions: HomeworkSubmission[]): Promise<GradingResult[]> {
        const results: GradingResult[] = [];

        for (const submission of submissions) {
            try {
                const result = await this.gradeNotebookImage(submission);
                results.push(result);

                // Small delay to avoid rate limits
                await new Promise(r => setTimeout(r, 500));
            } catch (err: any) {
                results.push(this.createResult(
                    `HW_${Date.now()}`,
                    submission.studentId,
                    'ERROR', 0, 0, 0, [],
                    `Failed: ${err.message}`, 0
                ));
            }
        }

        return results;
    },

    // ---------------------------------------------------------
    // 8. Get Grading Statistics (for teacher dashboard)
    // ---------------------------------------------------------
    async getGradingStats(teacherId: string, assignmentId?: string): Promise<any> {
        // Would query database for grading results
        return {
            totalGraded: 0,
            pendingCalibration: 0,
            averageScore: 0,
            scoreDistribution: { '0-20': 0, '21-40': 0, '41-60': 0, '61-80': 0, '81-100': 0 },
            commonMistakes: [],
            byTopic: {}
        };
    },

    // ---------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------
    createResult(
        submissionId: string,
        studentId: string,
        status: GradingResult['status'],
        score: number,
        maxScore: number,
        percentage: number,
        feedback: StepFeedback[],
        summary: string,
        confidence: number
    ): GradingResult {
        return {
            submissionId,
            studentId,
            status,
            overallScore: score,
            maxScore,
            percentage,
            stepByStepFeedback: feedback,
            aiSummary: summary,
            aiConfidence: confidence,
            gradedAt: new Date()
        };
    },

    async getGradingResult(submissionId: string): Promise<GradingResult | null> {
        // Would fetch from database
        return null;
    },

    async saveGradingResult(result: GradingResult): Promise<void> {
        // Would save to database
    },

    async logCalibration(calibration: CalibrationRequest, original: GradingResult, calibrated: GradingResult): Promise<void> {
        // Log to audit trail
    }
};