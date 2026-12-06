import { WebhookDispatcherService } from '../tenant/webhook_dispatcher.service';

export interface HomeworkGradingResult {
  studentName: string;
  subject: string;
  chapter: string;
  scoreObtained: number;
  maxScore: number;
  accuracyPercentage: number;
  stepByStepFeedback: Array<{
    stepNumber: number;
    userWriting: string;
    isCorrect: boolean;
    correctionHint?: string;
  }>;
  aiSummary: string;
  gradedAt: string;
}

export class VisionHomeworkCheckerService {
  /**
   * DISABLED (P0-8): Fake homework checker returning fixed 9.5 score.
   * Real implementation needed - returns NOT_CONFIGURED until built.
   */
  static async gradeNotebookImage(params: {
    imageUrl: string;
    subject?: string;
    chapter?: string;
    studentName?: string;
    externalId?: string;
    tenantId?: string;
    webhookUrl?: string;
  }): Promise<HomeworkGradingResult> {
    throw new Error('NOT_CONFIGURED: Vision homework checker not implemented. Returns 501 until real AI grading is built.');
  }
}
