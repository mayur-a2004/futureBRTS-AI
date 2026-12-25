import express from 'express';
import { erpIntegrationController } from './erp_integration.controller';
import { authMiddleware, serviceAuthMiddleware } from '../../shared/middleware/auth.middleware';

const router = express.Router();

// ERP Health Check (public - for ERP to verify BRTS is up)
router.get('/status', erpIntegrationController.getStatus);

// BRTS -> ERP: Initiate SSO (redirects to ERP /oauth/authorize with PKCE)
router.get('/auth/link', authMiddleware, erpIntegrationController.initiateSso);
// Journey A: "Login with FutureBuilder" (public; redirects to the ERP)
router.get('/auth/start', erpIntegrationController.startSso);

// ERP -> BRTS: OAuth Callback (handles PKCE code exchange)
router.get('/auth/callback', erpIntegrationController.handleCallback);

// ERP -> BRTS: Receive Signed Events (HMAC verification)
router.post('/events', erpIntegrationController.receiveEvents);

// Entitlement check (internal - used by auth middleware on login)
router.get('/entitlement/:permanentBrtsId', authMiddleware, erpIntegrationController.checkEntitlement);

// Student proxy routes
router.get('/student/id-card', authMiddleware, erpIntegrationController.getStudentIdCard);
router.get('/student/fee-receipts', authMiddleware, erpIntegrationController.getFeeReceipts);
router.get('/student/hall-tickets', authMiddleware, erpIntegrationController.getHallTickets);
router.get('/student/school-branding', authMiddleware, erpIntegrationController.getSchoolBranding);
router.get('/live-classes', authMiddleware, erpIntegrationController.getLiveClasses);
router.post('/live-classes/:liveClassId/join', authMiddleware, erpIntegrationController.joinLiveClass);
router.get('/videos', authMiddleware, erpIntegrationController.getVideos);

// Results API (BRTS -> ERP)
router.post('/results', authMiddleware, erpIntegrationController.sendResults);

// Links API (BRTS -> ERP)
router.post('/links', authMiddleware, erpIntegrationController.sendLinks);

// ERP -> BRTS: "Open BRTS AI" entry from ERP portals
router.get('/connect/erp', erpIntegrationController.connectErp);

// ============================================================
// ERP AI Proxy Routes (ERP /ai/* -> BRTS Minerva)
// These match ERP's brtsAiClient.ts endpoints
// Service-to-service calls from ERP (requires BRTS_SERVICE_JWT)
// ============================================================
router.post('/ai/tutor', serviceAuthMiddleware, erpIntegrationController.proxyToMinervaChat);
router.post('/ai/content', serviceAuthMiddleware, erpIntegrationController.proxyToGenerateMaterial);
router.post('/ai/labs-guide', serviceAuthMiddleware, erpIntegrationController.proxyToLabModule);
router.post('/ai/reports-remarks', serviceAuthMiddleware, erpIntegrationController.proxyToReports);
router.post('/ai/copilot', serviceAuthMiddleware, erpIntegrationController.proxyToCopilot);
router.post('/ai/insights-narrative', serviceAuthMiddleware, erpIntegrationController.proxyToInsights);

export default router;