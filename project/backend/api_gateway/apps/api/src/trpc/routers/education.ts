import { z } from 'zod';
import { router, protectedProcedure, teacherMiddleware, chargeTokensMiddleware } from '../context';
import { TRPCError } from '@trpc/server';
import {
  // Roadmap
  createLearningPath,
  getLearningPaths,
  getLearningPath,
  updateLearningPath,
  deleteLearningPath,
  getNextNodes,
  completeNode,
  // Tasks
  createTask,
  getTasks,
  getTask,
  updateTask,
  submitTask,
  getDueReviews,
  // E-Builder
  createStudyMaterial,
  getStudyMaterials,
  getStudyMaterial,
  generateStudyMaterial,
  // Quiz Battle
  createQuizBattle,
  getQuizBattles,
  getQuizBattle,
  joinQuizBattle,
  submitQuizBattle,
  endQuizBattle,
  getBattleResults,
  // Practice Exam
  createExam,
  getExams,
  getExam,
  startExamAttempt,
  submitExamAttempt,
  getExamAttempt,
  // Results/Analytics
  getStudentAnalytics,
  getMasteryTree,
  getWeakAreas,
  getPredictedScores,
} from '@future-os/education/service';

// Extract quizBattle router to avoid parsing issues with large router objects
const quizBattleRouter = router({
  create: teacherMiddleware
    .input(z.object({
      title: z.string().min(1).max(100),
      subject: z.string(),
      topic: z.string(),
      class: z.string(),
      board: z.string(),
      medium: z.string(),
      mode: z.enum(['CLASS_BATTLE', 'ARENA_1V1', 'ARENA_4PLAYER', 'TOURNAMENT', 'PRACTICE']),
      erpSectionId: z.string().optional(),
      durationMinutes: z.number().min(5).max(60).default(15),
      totalQuestions: z.number().min(5).max(50).default(20),
      numberOfSets: z.number().min(2).max(4).default(4),
      language: z.string().default('english'),
      questions: z.array(z.object({
        questionNumber: z.number(),
        type: z.enum(['MCQ', 'SUBJECTIVE', 'VIVA', 'DIAGRAM']),
        question: z.string(),
        options: z.array(z.string()).optional(),
        correctAnswer: z.unknown(),
        marks: z.number().default(1),
        conceptId: z.string().optional(),
        difficulty: z.number().min(0).max(1).default(0.5),
      })).optional(),
    }))
    .mutation(async ({ input, ctx }) => {
      const battle = await createQuizBattle({ ...input, createdBy: ctx.user.id });
      return { battle };
    }),

  list: protectedProcedure
    .input(z.object({
      mode: z.enum(['CLASS_BATTLE', 'ARENA_1V1', 'ARENA_4PLAYER', 'TOURNAMENT', 'PRACTICE']).optional(),
      status: z.enum(['SCHEDULED', 'ACTIVE', 'ENDED', 'CANCELLED']).optional(),
      erpSectionId: z.string().optional(),
      limit: z.number().min(1).max(50).default(20),
    }))
    .query(async ({ input, ctx }) => {
      const battles = await getQuizBattles(ctx.user.id, input);
      return { battles };
    }),

  get: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input, ctx }) => {
      const battle = await getQuizBattle(input.id, ctx.user.id);
      if (!battle) throw new TRPCError({ code: 'NOT_FOUND', message: 'Battle not found' });
      return { battle };
    }),

  join: protectedProcedure
    .input(z.object({ battleId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const result = await joinQuizBattle(input.battleId, ctx.user.id);
      return { battle: result };
    }),

  submit: protectedProcedure
    .input(z.object({
      battleId: z.string(),
      answers: z.record(z.unknown()),
    }))
    .mutation(async ({ input, ctx }) => {
      const result = await submitQuizBattle(input.battleId, ctx.user.id, input.answers);
      return { result };
    }),

  end: teacherMiddleware
    .input(z.object({ battleId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const result = await endQuizBattle(input.battleId, ctx.user.id);
      return { result };
    }),

  results: protectedProcedure
    .input(z.object({ battleId: z.string() }))
    .query(async ({ input, ctx }) => {
      const results = await getBattleResults(input.battleId, ctx.user.id);
      return { results };
    }),
});

export const educationRouter = router({
  // ============================================================
  // ROADMAP (School Syllabus + Custom)
  // ============================================================
  learningPath: router({
    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1).max(100),
        type: z.enum(['SCHOOL_SYLLABUS', 'COMPETITIVE', 'CUSTOM', 'SKILL']),
        source: z.enum(['ERP_CURRICULUM', 'AI_GENERATED', 'USER_CREATED']),
        targetDate: z.date().optional(),
        erpClassId: z.string().optional(),
        erpSectionId: z.string().optional(),
        erpTrackId: z.string().optional(),
        nodes: z.array(z.object({
          id: z.string(),
          conceptId: z.string(),
          prerequisites: z.array(z.string()).default([]),
          weight: z.number().default(1),
          order: z.number(),
        })).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const path = await createLearningPath({ ...input, userId: ctx.user.id });
        return { learningPath: path };
      }),

    list: protectedProcedure
      .input(z.object({
        type: z.enum(['SCHOOL_SYLLABUS', 'COMPETITIVE', 'CUSTOM', 'SKILL']).optional(),
        active: z.boolean().optional(),
      }))
      .query(async ({ input, ctx }) => {
        const paths = await getLearningPaths(ctx.user.id, input);
        return { learningPaths: paths };
      }),

    get: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const path = await getLearningPath(input.id, ctx.user.id);
        if (!path) throw new TRPCError({ code: 'NOT_FOUND', message: 'Learning path not found' });
        return { learningPath: path };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.string(),
        name: z.string().optional(),
        targetDate: z.date().optional(),
        isActive: z.boolean().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        const path = await updateLearningPath(id, ctx.user.id, data);
        return { learningPath: path };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        await deleteLearningPath(input.id, ctx.user.id);
        return { success: true };
      }),

    // Get next recommended nodes
    getNext: protectedProcedure
      .input(z.object({ learningPathId: z.string(), limit: z.number().default(5) }))
      .query(async ({ input, ctx }) => {
        const nodes = await getNextNodes(input.learningPathId, ctx.user.id, input.limit);
        return { nodes };
      }),

    // Complete a node
    completeNode: protectedProcedure
      .input(z.object({
        learningPathId: z.string(),
        nodeId: z.string(),
        masteryEvidence: z.record(z.unknown()).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        await completeNode(input.learningPathId, ctx.user.id, input.nodeId, input.masteryEvidence);
        return { success: true };
      }),

    // Sync from ERP curriculum
    syncFromERP: protectedProcedure
      .input(z.object({ erpClassId: z.string(), erpSectionId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would fetch from ERP and create/update learning path
        return { success: true };
      }),
  }),

  // ============================================================
  // TASKS (School Homework + Roadmap Tasks)
  // ============================================================
  task: router({
    create: protectedProcedure
      .input(z.object({
        title: z.string().min(1).max(200),
        description: z.string().optional(),
        type: z.enum(['HOMEWORK', 'PRACTICE', 'REVISION', 'CHAPTER_TEST', 'MOCK_TEST', 'PROJECT', 'READING', 'FLASHCARDS', 'MINDMAP']),
        source: z.enum(['ERP_HOMEWORK', 'ROADMAP_PRACTICE', 'ROADMAP_REVISION', 'CHAPTER_TEST', 'MOCK_TEST', 'PROJECT', 'READING', 'USER_CREATED']),
        learningPathId: z.string().optional(),
        erpAssignmentId: z.string().optional(),
        dueDate: z.date().optional(),
        estimatedMinutes: z.number().optional(),
        content: z.record(z.unknown()).optional(),
        attachments: z.array(z.object({
          type: z.enum(['image', 'pdf', 'document', 'code', 'audio', 'video']),
          url: z.string().url(),
          name: z.string(),
          size: z.number(),
          mimeType: z.string(),
        })).default([]),
      }))
      .mutation(async ({ input, ctx }) => {
        const task = await createTask({ ...input, userId: ctx.user.id });
        return { task };
      }),

    list: protectedProcedure
      .input(z.object({
        status: z.enum(['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'GRADED', 'COMPLETED', 'OVERDUE']).optional(),
        source: z.enum(['ERP_HOMEWORK', 'ROADMAP_PRACTICE', 'ROADMAP_REVISION', 'CHAPTER_TEST', 'MOCK_TEST', 'PROJECT', 'READING', 'USER_CREATED']).optional(),
        learningPathId: z.string().optional(),
        dueBefore: z.date().optional(),
        dueAfter: z.date().optional(),
        limit: z.number().min(1).max(100).default(50),
      }))
      .query(async ({ input, ctx }) => {
        const tasks = await getTasks(ctx.user.id, input);
        return { tasks };
      }),

    get: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const task = await getTask(input.id, ctx.user.id);
        if (!task) throw new TRPCError({ code: 'NOT_FOUND', message: 'Task not found' });
        return { task };
      }),

    update: protectedProcedure
      .input(z.object({
        id: z.string(),
        title: z.string().optional(),
        status: z.enum(['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'GRADED', 'COMPLETED', 'OVERDUE']).optional(),
        dueDate: z.date().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const { id, ...data } = input;
        const task = await updateTask(id, ctx.user.id, data);
        return { task };
      }),

    submit: protectedProcedure
      .input(z.object({
        taskId: z.string(),
        content: z.record(z.unknown()).optional(),
        attachments: z.array(z.object({
          type: z.enum(['image', 'pdf', 'document', 'code', 'audio', 'video']),
          url: z.string().url(),
          name: z.string(),
          size: z.number(),
          mimeType: z.string(),
        })).default([]),
        timeSpentMinutes: z.number().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await submitTask(input.taskId, ctx.user.id, input);
        return { submission: result };
      }),

    // Get due spaced repetition reviews
    getDueReviews: protectedProcedure
      .input(z.object({ limit: z.number().default(20) }))
      .query(async ({ input, ctx }) => {
        const reviews = await getDueReviews(ctx.user.id, input.limit);
        return { reviews };
      }),

    // Complete spaced repetition card
    completeReview: protectedProcedure
      .input(z.object({
        cardId: z.string(),
        grade: z.enum(['AGAIN', 'HARD', 'GOOD', 'EASY']),
        timeSpentMs: z.number(),
      }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would update SRCard with SM-2 algorithm
        return { success: true, nextReview: new Date() };
      }),
  }),

  // ============================================================
  // E-BUILDER (Study Materials Generator)
  // ============================================================
  studyMaterial: router({
    create: protectedProcedure
      .input(z.object({
        title: z.string().min(1).max(200),
        type: z.enum(['NOTES', 'MINDMAP', 'FLASHCARDS', 'SUMMARY', 'FORMULA_SHEET', 'DIAGRAM_LABELS', 'PYQ', 'PRACTICE_SHEET', 'VIDEO_PLAYLIST']),
        format: z.enum(['MARKDOWN', 'MERMAID', 'ANKI', 'PDF', 'PNG', 'JSON', 'HTML']),
        learningPathId: z.string().optional(),
        conceptId: z.string().optional(),
        subject: z.string(),
        topic: z.string(),
        chapter: z.string().optional(),
        board: z.string().optional(),
        class: z.string().optional(),
        tags: z.array(z.string()).default([]),
      }))
      .mutation(async ({ input, ctx }) => {
        const material = await createStudyMaterial({ ...input, userId: ctx.user.id });
        return { material };
      }),

    list: protectedProcedure
      .input(z.object({
        type: z.enum(['NOTES', 'MINDMAP', 'FLASHCARDS', 'SUMMARY', 'FORMULA_SHEET', 'DIAGRAM_LABELS', 'PYQ', 'PRACTICE_SHEET', 'VIDEO_PLAYLIST']).optional(),
        subject: z.string().optional(),
        learningPathId: z.string().optional(),
        limit: z.number().min(1).max(100).default(50),
      }))
      .query(async ({ input, ctx }) => {
        const materials = await getStudyMaterials(ctx.user.id, input);
        return { materials };
      }),

    get: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const material = await getStudyMaterial(input.id, ctx.user.id);
        if (!material) throw new TRPCError({ code: 'NOT_FOUND', message: 'Study material not found' });
        return { material };
      }),

    // AI-generated study material
    generate: protectedProcedure
      .input(z.object({
        prompt: z.string().min(10).max(5000),
        type: z.enum(['NOTES', 'MINDMAP', 'FLASHCARDS', 'SUMMARY', 'FORMULA_SHEET', 'DIAGRAM_LABELS', 'PYQ', 'PRACTICE_SHEET', 'VIDEO_PLAYLIST']),
        sourceMaterial: z.array(z.object({
          type: z.enum(['text', 'pdf', 'image', 'url']),
          content: z.string(),
        })).optional(),
        learningPathId: z.string().optional(),
        conceptId: z.string().optional(),
        subject: z.string(),
        topic: z.string(),
        chapter: z.string().optional(),
        board: z.string().optional(),
        class: z.string().optional(),
        language: z.enum(['EN', 'HI', 'GU', 'MR', 'BN', 'TA', 'TE']).default('EN'),
      }))
      .use(chargeTokensMiddleware(20))
      .mutation(async ({ input, ctx }) => {
        const result = await generateStudyMaterial({
          ...input,
          userId: ctx.user.id,
          persona: ctx.user.persona,
          complexity: ctx.user.complexity,
        });
        return { material: result.material, artifacts: result.artifacts };
      }),
  }),

  // ============================================================
  // QUIZ BATTLE
  // ============================================================
  // ============================================================
  // PRACTICE EXAM
  // ============================================================
  exam: router({
    create: teacherMiddleware
      .input(z.object({
        title: z.string().min(1).max(100),
        type: z.enum(['ADAPTIVE_CAT', 'BOARD_PATTERN', 'VIVA', 'CHAPTER_TEST', 'MOCK_TEST']),
        subject: z.string(),
        topic: z.string().optional(),
        chapter: z.string().optional(),
        board: z.string().optional(),
        class: z.string().optional(),
        medium: z.string().optional(),
        blueprint: z.record(z.unknown()).optional(),
        totalMarks: z.number().optional(),
        durationMinutes: z.number().optional(),
        negativeMarking: z.number().optional(),
        targetSE: z.number().optional(),
        maxQuestions: z.number().optional(),
        minQuestions: z.number().optional(),
        questions: z.array(z.object({
          questionNumber: z.number(),
          type: z.enum(['MCQ', 'SUBJECTIVE', 'VIVA', 'DIAGRAM']),
          question: z.string(),
          options: z.array(z.string()).optional(),
          correctAnswer: z.unknown(),
          marks: z.number(),
          conceptId: z.string().optional(),
          difficulty: z.number().min(0).max(1),
          chapter: z.string().optional(),
        })).optional(),
        proctoringEnabled: z.boolean().default(false),
        proctoringConfig: z.record(z.unknown()).optional(),
        vivaConfig: z.record(z.unknown()).optional(),
        isPublic: z.boolean().default(false),
        accessCode: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const exam = await createExam({ ...input, createdBy: ctx.user.id });
        return { exam };
      }),

    list: protectedProcedure
      .input(z.object({
        type: z.enum(['ADAPTIVE_CAT', 'BOARD_PATTERN', 'VIVA', 'CHAPTER_TEST', 'MOCK_TEST']).optional(),
        board: z.string().optional(),
        class: z.string().optional(),
        subject: z.string().optional(),
        isPublic: z.boolean().optional(),
        limit: z.number().min(1).max(50).default(20),
      }))
      .query(async ({ input, ctx }) => {
        const exams = await getExams(ctx.user.id, input);
        return { exams };
      }),

    get: protectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        const exam = await getExam(input.id, ctx.user.id);
        if (!exam) throw new TRPCError({ code: 'NOT_FOUND', message: 'Exam not found' });
        return { exam };
      }),

    startAttempt: protectedProcedure
      .input(z.object({
        examId: z.string(),
        accessCode: z.string().optional(),
      }))
      .use(chargeTokensMiddleware(10))
      .mutation(async ({ input, ctx }) => {
        const attempt = await startExamAttempt(input.examId, ctx.user.id, input.accessCode);
        return { attempt };
      }),

    submitAttempt: protectedProcedure
      .input(z.object({
        attemptId: z.string(),
        answers: z.array(z.object({
          questionNumber: z.number(),
          answer: z.unknown(),
          timeSpentMs: z.number(),
        })),
        proctoringEvents: z.array(z.object({
          timestamp: z.number(),
          type: z.enum(['TAB_SWITCH', 'FACE_ABSENT', 'MULTIPLE_FACES', 'PHONE_DETECTED']),
          details: z.record(z.unknown()).optional(),
        })).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await submitExamAttempt(input.attemptId, ctx.user.id, input);
        return { result };
      }),

    getAttempt: protectedProcedure
      .input(z.object({ attemptId: z.string() }))
      .query(async ({ input, ctx }) => {
        const attempt = await getExamAttempt(input.attemptId, ctx.user.id);
        if (!attempt) throw new TRPCError({ code: 'NOT_FOUND', message: 'Exam attempt not found' });
        return { attempt };
      }),

    // Get question for adaptive CAT
    getNextQuestion: protectedProcedure
      .input(z.object({ attemptId: z.string() }))
      .query(async ({ input, ctx }) => {
        // Implementation would return next question based on IRT
        return { question: null, isComplete: false };
      }),

    // Viva: get next question
    getVivaQuestion: protectedProcedure
      .input(z.object({ attemptId: z.string() }))
      .query(async ({ input, ctx }) => {
        // Implementation would return next viva question
        return { question: null, isComplete: false };
      }),

    submitVivaAnswer: protectedProcedure
      .input(z.object({
        attemptId: z.string(),
        questionNumber: z.number(),
        audioUrl: z.string().url(),
        transcript: z.string(),
      }))
      .mutation(async ({ input, ctx }) => {
        // Implementation would evaluate viva answer
        return { score: 0, feedback: '' };
      }),
  }),

  // ============================================================
  // RESULTS & ANALYTICS
  // ============================================================
  analytics: router({
    getStudentAnalytics: protectedProcedure
      .query(async ({ ctx }) => {
        const analytics = await getStudentAnalytics(ctx.user.id);
        return { analytics };
      }),

    getMasteryTree: protectedProcedure
      .input(z.object({
        subject: z.string().optional(),
        board: z.string().optional(),
        class: z.string().optional(),
      }))
      .query(async ({ input, ctx }) => {
        const tree = await getMasteryTree(ctx.user.id, input);
        return { tree };
      }),

    getWeakAreas: protectedProcedure
      .input(z.object({ limit: z.number().default(10) }))
      .query(async ({ input, ctx }) => {
        const areas = await getWeakAreas(ctx.user.id, input.limit);
        return { weakAreas: areas };
      }),

    getPredictedScores: protectedProcedure
      .query(async ({ ctx }) => {
        const scores = await getPredictedScores(ctx.user.id);
        return { predictedScores: scores };
      }),

    // Parent view
    getChildAnalytics: protectedProcedure
      .input(z.object({ childId: z.string() }))
      .query(async ({ input, ctx }) => {
        // Verify parent-child relationship
        const analytics = await getStudentAnalytics(input.childId);
        return { analytics };
      }),

    // Teacher view
    getClassAnalytics: teacherMiddleware
      .input(z.object({ erpSectionId: z.string() }))
      .query(async ({ input, ctx }) => {
        // Implementation would aggregate class analytics
        return { classAnalytics: null };
      }),
  }),
});