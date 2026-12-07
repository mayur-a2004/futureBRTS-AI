import express from 'express';
import multer from 'multer';
import { textbooks, sendTextbookError } from '../minerva/textbooks';
import { adminController } from './admin.controller';
import { aiSettingsController } from './aiSettings.controller';
import { chatFeedback, sendFeedbackError } from '../analytics/chatFeedback';
import { authMiddleware, adminMiddleware } from '../../shared/middleware/auth.middleware';

const router = express.Router();

// Apply Auth and Admin Middleware to ALL Admin Routes
router.use(authMiddleware);
router.use(adminMiddleware);

// ============================================
// SECTION 1: OVERVIEW
// ============================================
router.get('/overview', adminController.getOverview);

// ============================================
// SECTION 2: USERS & ROLES
// ============================================
router.get('/users', adminController.getAllUsers);
router.put('/users/:userId', adminController.updateUserStatus);
router.get('/users/bulk-synced', adminController.getBulkSyncedUsersCount);
router.post('/users/bulk-synced/toggle', adminController.toggleBulkSyncedFlag);
router.post('/users/:userId/force-logout', adminController.forceUserLogout);
router.get('/users/:userId/detail', adminController.getUserFullDetail);
router.get('/users/:userId/sessions', adminController.getUserDetails);

// ============================================
// SECTION 3: SCHOOLS (ERP)
// ============================================
router.get('/schools', adminController.getSchoolsList);
router.get('/schools/:schoolId', adminController.getSchoolDetail);
router.post('/schools/:schoolId/switch', adminController.toggleSchoolSwitch);

// ============================================
// SECTION 4: LEARNING CONTENT
// ============================================
router.get('/learning/curriculum-status', adminController.getCurriculumSyncStatus);
router.get('/learning/curriculum-review-queue', adminController.getCurriculumReviewQueue);
router.get('/learning/youtube-channels', adminController.getYoutubeChannelLists);
router.get('/learning/3d-model-cache', adminController.get3DModelCache);
router.get('/learning/phet-list', adminController.getPhetList);

// ============================================
// SECTION 5: AI & KEYS
// ============================================
router.get('/ai/settings', aiSettingsController.getAISettings);
router.post('/ai/settings', aiSettingsController.updateAISettings);
router.post('/ai/settings/test', aiSettingsController.testAIProvider);
router.get('/ai/sources', aiSettingsController.getLiveSources);
router.post('/ai/sources/test', aiSettingsController.testLiveSource);
router.get('/settings', aiSettingsController.getSystemSettings);
router.post('/settings', aiSettingsController.updateSystemSetting);
router.post('/settings/batch', aiSettingsController.updateSystemSettingsBatch);
router.get('/ai/keys', aiSettingsController.getAIKeysStatus);
// ratings of chat answers: the 👎 review list ("failure inbox") and its export to the chat evaluation
router.get('/ai/feedback', async (req: any, res) => {
    try { res.json({ success: true, ...(await chatFeedback.list(req.query)) }); } catch (err) { sendFeedbackError(res, err); }
});
router.post('/ai/feedback/:id', async (req: any, res) => {
    try { res.json({ success: true, feedback: await chatFeedback.review(req.params.id, String(req.user?.id || req.user?._id), req.body) }); } catch (err) { sendFeedbackError(res, err); }
});
router.get('/ai/feedback-eval', async (_req, res) => {
    try { res.json({ success: true, questions: await chatFeedback.evalCandidates() }); } catch (err) { sendFeedbackError(res, err); }
});
// official textbooks Minerva teaches from (the admin uploads the PDF from the official site)
const bookUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 60 * 1024 * 1024, files: 1 } });
router.get('/ai/textbooks', async (_req, res) => {
    try { res.json({ success: true, books: await textbooks.list() }); } catch (err) { sendTextbookError(res, err); }
});
router.post('/ai/textbooks', (req: any, res) => {
    bookUpload.single('file')(req, res, async (upErr: any) => {
        if (upErr) return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: upErr.code === 'LIMIT_FILE_SIZE' ? 'The PDF is larger than 60 MB: upload it chapter by chapter.' : 'The upload could not be read.' });
        try { res.json({ success: true, book: await textbooks.add(req.file, req.body || {}, String(req.user?.id || req.user?._id)) }); } catch (err) { sendTextbookError(res, err); }
    });
});
router.delete('/ai/textbooks/:id', async (req, res) => {
    try { res.json({ success: true, ...(await textbooks.remove(req.params.id)) }); } catch (err) { sendTextbookError(res, err); }
});
router.get('/ai/usage', adminController.getAIUsageStats);
router.get('/ai/health', adminController.getAIProviderHealth);

// ============================================
// SECTION 6: BILLING
// ============================================
router.get('/billing/plans', adminController.getPlans);
router.post('/billing/plans', adminController.updatePlan);
router.get('/billing/transactions', adminController.getTransactions);
router.get('/billing/gateways', adminController.getGateways);
router.post('/billing/gateways', adminController.updateGateway);
router.post('/billing/inject-tokens', adminController.injectTokensGlobal);

// ── NEW: Payment gateway settings with test/live mode ──
// The keys are sealed before they are written and the mode (test or live) is checked
// against the key the owner typed.
router.get('/settings/payment-gateway', adminController.getGatewaySettings);
router.put('/settings/payment-gateway', adminController.saveGatewaySettings);
router.post('/settings/payment-gateway/:provider/test', adminController.testGatewaySettings);

// ============================================
// SECTION 7: WEBSITE / SEO
// ============================================
router.get('/website/seo', adminController.getSEOSettings);
router.post('/website/seo', adminController.updateSEOSettings);
router.get('/website/analytics', adminController.getWebsiteAnalytics);
router.get('/website/contact-inquiries', adminController.getContactInquiries);
router.patch('/website/contact-inquiries/:id', adminController.updateContactInquiry);

// ============================================
// SECTION 8: ANALYTICS
// ============================================
router.get('/analytics/visitors', adminController.getVisitors);
router.get('/analytics/dashboard', adminController.getPlatformAnalytics);
router.post('/analytics/track-visitor', adminController.trackVisitor);
router.get('/analytics/system-stats', adminController.getSystemStats);
router.get('/platform-stats', adminController.getPlatformStats);
router.get('/analytics/intelligence', adminController.getIntelligenceAnalytics);
router.get('/analytics/tracking', adminController.getTrackingLogs);
router.get('/analytics/seo-keywords', adminController.getSEOKeywordAnalytics);

// ============================================
// SECTION 9: SAFETY
// ============================================
router.get('/safety/chat-logs', adminController.getChatLogs);
router.get('/safety/sessions/:sessionId/messages', adminController.getSessionMessages);
router.get('/safety/audit-log', adminController.getAdminAuditLog);
router.get('/safety/emergency-lockdown', adminController.getEmergencyLockdownStatus);
router.post('/safety/emergency-lockdown', adminController.toggleEmergencyLockdown);
router.get('/safety/incident-contacts', adminController.getIncidentContacts);

// ============================================
// SECTION 10: INTEGRATION & SYSTEM
// ============================================
router.get('/integration/erp-status', adminController.getERPIntegrationStatus);
router.get('/integration/phase0-proof', adminController.getPhase0Proof);
router.get('/integration/health', adminController.getSystemHealth);
router.get('/integration/live-telemetry', adminController.getLiveTrackingFeed);

// ============================================
// LEGACY ROUTES (for backward compatibility - will be deprecated)
// ============================================
router.get('/stats', adminController.getSystemStats);
router.get('/intelligence', adminController.getIntelligenceAnalytics);
router.post('/broadcast', adminController.sendBroadcast);
router.get('/roadmaps', adminController.getAllRoadmaps);
router.get('/tasks', adminController.getAllTasks);
router.get('/tracking', adminController.getTrackingLogs);
router.get('/gateways', adminController.getGateways);
router.post('/gateways', adminController.updateGateway);
router.get('/plans', adminController.getPlans);
router.post('/plans', adminController.updatePlan);
router.get('/transactions', adminController.getTransactions);
router.post('/inject-tokens', adminController.injectTokensGlobal);
router.get('/visitors', adminController.getVisitors);
router.post('/track-visitor', adminController.trackVisitor);
// ============================================
// SECTION: SEGMENTS, CAMPAIGNS, WORKFLOWS AND THE CHAT SESSIONS
// The records of the platform: the admin screens read them from here.
// ============================================
router.get('/segments', adminController.getSegments);
router.post('/segments', adminController.createSegment);
router.put('/segments/:id', adminController.updateSegment);
router.delete('/segments/:id', adminController.deleteSegment);

router.get('/campaigns', adminController.getCampaigns);
router.post('/campaigns', adminController.createCampaign);
router.put('/campaigns/:id', adminController.updateCampaign);
router.delete('/campaigns/:id', adminController.deleteCampaign);

router.get('/workflows', adminController.getWorkflows);
router.post('/workflows', adminController.createWorkflow);
router.put('/workflows/:id', adminController.updateWorkflow);
router.delete('/workflows/:id', adminController.deleteWorkflow);

router.get('/chat/sessions', adminController.getChatSessions);
router.get('/chat/sessions/:sessionId/messages', adminController.getChatSessionMessages);
router.get('/chat/tool-calls', adminController.getChatToolCalls);
router.get('/ai/feature-mappings', adminController.getFeatureModelMappings);
router.put('/ai/feature-mappings', adminController.updateFeatureModelMapping);

router.get('/chats', adminController.getChatLogs);
router.get('/projects', adminController.getAllCollageProjects);
router.get('/user/:userId', adminController.getUserFullDetail);
router.get('/session/:sessionId/messages', adminController.getSessionMessages);
router.get('/seo-analytics', adminController.getSEOKeywordAnalytics);
router.get('/seo-keyword-analytics', adminController.getSEOKeywordAnalytics);
router.post('/settings/ai', aiSettingsController.updateAISettings);
router.post('/settings/payment-gateway', adminController.updatePaymentGatewayConfig);
router.get('/pipeline', adminController.getChatRoadmapTaskOverview);
router.get('/education/tutor-chats', adminController.getEducationTutorChats);
router.get('/education/roadmaps', adminController.getEducationRoadmaps);
router.get('/education/tasks', adminController.getEducationTasks);
router.get('/education/battles', adminController.getEducationBattles);
router.get('/education/builder', adminController.getEducationBuilderProjects);
router.get('/education/exams', adminController.getEducationExams);
router.get('/education/results', adminController.getEducationResults);
router.get('/education/parents', adminController.getEducationParents);
router.get('/user-details/:userId', adminController.getUserDetails);
router.get('/emergency-lockdown', adminController.getEmergencyLockdownStatus);
router.post('/emergency-lockdown', adminController.toggleEmergencyLockdown);
router.get('/live-telemetry', adminController.getLiveTrackingFeed);
router.post('/request-credential-otp', adminController.requestAdminCredentialOtp);
router.post('/update-credentials-otp', adminController.updateAdminCredentialsWithOtp);
router.post('/user/force-logout', adminController.forceUserLogout);
router.get('/users/bulk-synced', adminController.getBulkSyncedUsersCount);
router.post('/users/bulk-synced/toggle', adminController.toggleBulkSyncedFlag);

export default router;