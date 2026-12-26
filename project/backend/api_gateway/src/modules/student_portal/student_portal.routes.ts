import express from 'express';
import { authMiddleware } from '../../shared/middleware/auth.middleware';
import { StudentPortalController } from './student_portal.controller';

const router = express.Router();

// The portal of one student: the profile, the attendance, the homework, the results, the fees
// and the timetable of THAT student. The id of the student comes from the token, never from the
// query, so nobody can read the data of another student.
router.get('/profile', authMiddleware, StudentPortalController.profile);
router.get('/attendance', authMiddleware, StudentPortalController.attendance);
router.get('/homework', authMiddleware, StudentPortalController.homework);
router.get('/results', authMiddleware, StudentPortalController.results);
router.get('/fees', authMiddleware, StudentPortalController.fees);
router.get('/timetable', authMiddleware, StudentPortalController.timetable);
// The exam ticket, the exam attendance and the fee receipts (the ERP owns them).
router.get('/hall-tickets', authMiddleware, StudentPortalController.hallTickets);
router.get('/exam-attendance', authMiddleware, StudentPortalController.examAttendance);
router.get('/fee-receipts', authMiddleware, StudentPortalController.feeReceipts);
// The school branding of the student's school: logo, principal's signature, school stamp (the ERP owns it).
router.get('/school-branding', authMiddleware, StudentPortalController.schoolBranding);
// The school syllabus roadmap and AI-visible study materials (the ERP owns them).
router.get('/school-roadmap', authMiddleware, StudentPortalController.schoolRoadmap);
router.get('/materials', authMiddleware, StudentPortalController.materials);

export default router;
