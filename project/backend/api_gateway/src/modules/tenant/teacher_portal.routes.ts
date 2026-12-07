import { Router } from 'express';
import { TeacherPortalController } from './teacher_portal.controller';
import { authMiddleware, guestOrAuthMiddleware } from '../../shared/middleware/auth.middleware';
import teacherRoadmapRoutes from './teacherRoadmaps.routes';

const router = Router();

// Role-based protection middleware: restricts non-teachers from modifying teacher portal records
const teacherOnlyGuard = (req: any, res: any, next: any) => {
  // P0-4: Role must come from authenticated user token, not from client headers/body.
  // Default is 'GUEST' - no access without proper authentication.
  const userRole = (req.user?.role || 'GUEST').toString().toUpperCase();

  if (userRole !== 'TEACHER') {
    return res.status(403).json({
      success: false,
      error: 'ACCESS_DENIED',
      message: 'Teacher Workspace requires authenticated teacher role.'
    });
  }
  next();
};

// Course roadmaps (in the school's database; students see the published ones)
router.use(teacherRoadmapRoutes);

// Homework & Assignments
router.post('/create-assignment', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.createAssignment);
router.post('/ai-generate-homework', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.aiGenerateHomework);
router.get('/assignments', authMiddleware, TeacherPortalController.getAssignments);
router.post('/submit-homework', authMiddleware, TeacherPortalController.submitHomework);
router.get('/submissions/:assignmentId', authMiddleware, TeacherPortalController.getSubmissions);
router.get('/student-homework-grades', authMiddleware, TeacherPortalController.getStudentSubmissions);
router.post('/update-submission-grade', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.updateSubmissionGrade);

// Attendance System
router.post('/mark-attendance', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.markAttendance);
router.get('/attendance-report', authMiddleware, TeacherPortalController.getAttendanceReport);
router.get('/student-attendance-summary', authMiddleware, TeacherPortalController.getStudentAttendanceSummary);
router.post('/sync-daily-data', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.syncDailySchoolData);
router.get('/student-audit', authMiddleware, TeacherPortalController.getStudentAuditTimeline);

// Calendar & Events
router.post('/calendar/event', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.addCalendarEvent);
router.get('/calendar/events', authMiddleware, TeacherPortalController.getCalendarEvents);
router.delete('/calendar/event/:id', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.deleteCalendarEvent);

// Exam Schedules
router.post('/exam-schedule', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.addExamSchedule);
router.get('/exam-schedules', authMiddleware, TeacherPortalController.getExamSchedules);
router.delete('/exam-schedule/:id', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.deleteExamSchedule);

// Timetable Schedule
router.get('/timetable', authMiddleware, TeacherPortalController.getTimetable);
router.post('/timetable', authMiddleware, teacherOnlyGuard, TeacherPortalController.saveTimetable);

// AI Exam Paper Generator
router.post('/generate-exam-paper', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.generateExamPaper);

// Live Exam Rooms (Real-Time Database Persistence)
router.post('/live-rooms/create', authMiddleware, teacherOnlyGuard, TeacherPortalController.createLiveRoom);
router.get('/live-rooms/:roomCode', authMiddleware, TeacherPortalController.getLiveRoom);
router.post('/live-rooms/join', authMiddleware, TeacherPortalController.joinLiveRoom);
router.post('/live-rooms/start', authMiddleware, teacherOnlyGuard, TeacherPortalController.startLiveRoom);
router.post('/live-rooms/end', authMiddleware, teacherOnlyGuard, TeacherPortalController.endLiveRoom);
router.post('/live-rooms/submit-answer', authMiddleware, TeacherPortalController.submitLiveAnswer);

// Data Reset / Purge Endpoint
router.delete('/clear-all-data', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.clearAllData);
router.post('/clear-all-data', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.clearAllData);

// Auth Routes
// School users (ERP linked) MUST use ERP SSO — no local register/login.
// Direct BRTS users (external tutors, content creators) can register/login locally.

// POST /auth/register — Direct BRTS user registration (external tutors only)
router.post('/auth/register', authMiddleware, TeacherPortalController.registerDirectUser);

// POST /auth/login — Direct BRTS user login (external tutors only)
router.post('/auth/login', TeacherPortalController.loginDirectUser);

// POST /register (legacy) — kept for backward compat, but requires auth
router.post('/register', authMiddleware, TeacherPortalController.registerTeacher);
router.post('/teacher/register', authMiddleware, TeacherPortalController.registerTeacher);

// Class Roster & Custom Roll Number Configuration
router.get('/class-roster', authMiddleware, TeacherPortalController.getClassStudentsRoster);
router.get('/assigned-teachers-for-student', authMiddleware, TeacherPortalController.getStudentAssignedTeachers);
router.get('/rollno-config', authMiddleware, TeacherPortalController.getRollNoConfig);
router.post('/rollno-config', guestOrAuthMiddleware, teacherOnlyGuard, TeacherPortalController.updateRollNoConfig);
router.post('/student-school-profile', authMiddleware, TeacherPortalController.updateStudentSchoolProfile);

export default router;
