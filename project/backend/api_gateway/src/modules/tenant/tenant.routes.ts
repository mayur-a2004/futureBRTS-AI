import { Router } from 'express';
import { TenantController, tenantKeyMiddleware } from './tenant.controller';
import { TeacherPortalController } from './teacher_portal.controller';
import { authMiddleware, adminMiddleware } from '../../shared/middleware/auth.middleware';

// Every route here needs either a BRTS admin login or the school's own keys. None is open.
const router = Router();
const admin = [authMiddleware, adminMiddleware];

router.post('/teacher/register', authMiddleware, TeacherPortalController.registerTeacher);

// Called by a school's own ERP with X-Tenant-Org-ID + X-API-Key + X-Secret-Key.
router.post('/verify-token', tenantKeyMiddleware, TenantController.verifyToken);
router.post('/grade-homework', tenantKeyMiddleware, TenantController.gradeHomework);
router.post('/ai-tutor-chat', tenantKeyMiddleware, TenantController.aiTutorChat);
router.post('/generate-roadmap', tenantKeyMiddleware, TenantController.generateRoadmap);
router.post('/push-assignment', tenantKeyMiddleware, TenantController.pushAssignment);
router.post('/quiz-battle', tenantKeyMiddleware, TenantController.quizBattle);
router.get('/principal-dossier', tenantKeyMiddleware, TenantController.principalDossier);
router.post('/sync-users', tenantKeyMiddleware, TenantController.syncUsers);

// BRTS admin: school management.
router.post('/register', ...admin, TenantController.register);
router.post('/test-webhook', ...admin, TenantController.testWebhook);
router.get('/all', ...admin, TenantController.getAll);
router.get('/list', ...admin, TenantController.getAll);
router.post('/update-wallet', ...admin, TenantController.updateWallet);
router.post('/update-features', ...admin, TenantController.updateFeatures);
router.post('/update-profile', ...admin, TenantController.updateProfile);
router.get('/analytics', ...admin, TenantController.getAnalytics);
router.get('/:orgId/users', ...admin, TenantController.getUsers);
router.delete('/:orgId', ...admin, TenantController.deleteTenant);

export default router;
