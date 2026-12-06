import { Request, Response } from 'express';
import { TenantService } from './tenant.service';
import { WebhookDispatcherService } from './webhook_dispatcher.service';

// The school a call is about. It comes from the call (the ERP sends it) or from the header.
// There is no default school: a call without a school is refused, so it can never land in a
// school that does not exist (the demo school of the earlier rounds is gone).
const orgOf = (req: Request, bodyTenant?: string): string =>
  String(bodyTenant || (req.headers['x-tenant-org-id'] as string) || '').trim();

const requireOrg = (req: Request, res: Response, bodyTenant?: string): string | null => {
  const orgId = orgOf(req, bodyTenant);
  if (!orgId) {
    res.status(400).json({
      success: false,
      error: 'TENANT_REQUIRED',
      message: 'The school is not known: send the school id in the body or in the X-Tenant-Org-ID header.',
    });
    return null;
  }
  return orgId;
};

export class TenantController {
  /**
   * Register a new B2B Organization (School, College, University)
   */
  static async register(req: Request, res: Response): Promise<void> {
    try {
      const { orgId, orgName, orgType, parentOrgId, webhookUrl, secretKey } = req.body;
      if (!orgId || !orgName) {
        res.status(400).json({ error: 'orgId and orgName are required' });
        return;
      }

      const result = await TenantService.registerTenant({
        orgId,
        orgName,
        orgType,
        parentOrgId,
        webhookUrl,
        secretKey
      });

      res.status(201).json({
        success: true,
        message: 'B2B Tenant Organization onboarded successfully',
        tenant: {
          orgId: result.tenant.orgId,
          orgName: result.tenant.orgName,
          orgType: result.tenant.orgType,
          parentOrgId: result.tenant.parentOrgId,
          apiKey: result.rawApiKey,
          secretKey: result.rawSecretKey,
          webhookUrl: result.tenant.webhookUrl,
          billing: result.tenant.billing
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Verify an ERP JWT Token
   */
  static async verifyToken(req: Request, res: Response): Promise<void> {
    try {
      const { token, secretKey } = req.body;
      if (!token || !secretKey) {
        res.status(400).json({ error: 'token and secretKey are required' });
        return;
      }

      const decoded = await TenantService.verifyERPJWTToken(token, secretKey);
      res.json({ success: true, valid: true, payload: decoded });
    } catch (err: any) {
      res.status(401).json({ success: false, valid: false, error: err.message });
    }
  }

  /**
   * Test Webhook Dispatcher
   */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    try {
      const { webhookUrl, event, tenantId, externalId, studentName, scoreObtained, maxScore } = req.body;
      const success = await WebhookDispatcherService.dispatchEvent(webhookUrl, {
        event: event || 'HOMEWORK_GRADED',
        tenantId: tenantId || 'test_tenant',
        externalId: externalId || 'STU-001',
        studentName: studentName || 'Test Student',
        scoreObtained: scoreObtained || 9.0,
        maxScore: maxScore || 10.0,
        gradedAt: new Date().toISOString()
      });

      res.json({ success, dispatchedTo: webhookUrl });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Vision AI Homework Auto-Checker
   */
  static async gradeHomework(req: Request, res: Response): Promise<void> {
    try {
      const { imageUrl, subject, chapter, studentName, externalId, tenantId, webhookUrl } = req.body;
      const orgId = requireOrg(req, res, tenantId);
      if (!orgId) return;

      // Check Feature Permission
      const perm = await TenantService.checkFeaturePermission(orgId, 'visionHomework');
      if (!perm.allowed) {
        res.status(403).json({
          success: false,
          error: `⛔ Feature Permission Denied: 'Vision AI Homework Auto-Grader' is currently DISABLED for school organization '${orgId}'. Contact Admin to enable this module.`
        });
        return;
      }

      const { VisionHomeworkCheckerService } = require('../homework/vision_homework_checker.service');
      const result = await VisionHomeworkCheckerService.gradeNotebookImage({
        imageUrl,
        subject,
        chapter,
        studentName,
        externalId,
        tenantId: orgId,
        webhookUrl
      });
      res.json({ success: true, result });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * AI Tutor Interactive Chat Bot Endpoint (Permission Enforced)
   */
  static async aiTutorChat(req: Request, res: Response): Promise<void> {
    try {
      const { tenantId } = req.body;
      const orgId = requireOrg(req, res, tenantId);
      if (!orgId) return;

      // Check Feature Permission
      const perm = await TenantService.checkFeaturePermission(orgId, 'aiTutor');
      if (!perm.allowed) {
        res.status(403).json({
          success: false,
          error: `⛔ Feature Permission Denied: 'AI Tutor Chat Bot' is currently DISABLED for school organization '${orgId}'. Contact Admin to enable this module.`
        });
        return;
      }

      // AI tutor chat: there is no real answer behind this public endpoint yet, so none is made up.
      res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'AI tutor chat is not connected for the tenant API yet. Use the BRTS app screens.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Syllabus & Study Roadmap Generator Endpoint (Permission Enforced)
   */
  static async generateRoadmap(req: Request, res: Response): Promise<void> {
    try {
      const { tenantId } = req.body;
      const orgId = requireOrg(req, res, tenantId);
      if (!orgId) return;

      // Check Feature Permission
      const perm = await TenantService.checkFeaturePermission(orgId, 'studyRoadmaps');
      if (!perm.allowed) {
        res.status(403).json({
          success: false,
          error: `⛔ Feature Permission Denied: 'Syllabus & Study Roadmaps' is currently DISABLED for school organization '${orgId}'. Contact Admin to enable this module.`
        });
        return;
      }

      // No roadmap is made up here; the real roadmaps are built in the BRTS app.
      res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'Roadmap generation is not connected for the tenant API yet. Use the BRTS app screens.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Teacher-to-Student Assignment Push API Endpoint (Permission Enforced)
   */
  static async pushAssignment(req: Request, res: Response): Promise<void> {
    try {
      const { tenantId } = req.body;
      const orgId = requireOrg(req, res, tenantId);
      if (!orgId) return;

      // Check Feature Permission
      const perm = await TenantService.checkFeaturePermission(orgId, 'parentTeacherHub');
      if (!perm.allowed) {
        res.status(403).json({
          success: false,
          error: `⛔ Feature Permission Denied: 'Parent & Teacher Portal Access' is currently DISABLED for school organization '${orgId}'. Contact Admin to enable this module.`
        });
        return;
      }

      // Nothing is saved by this endpoint, so it never answers "pushed".
      res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'Assignment push is not connected for the tenant API yet. Teachers post homework from the BRTS teacher workspace.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * 1v1 Student Quiz Battle Arena Endpoint (Permission Enforced)
   */
  static async quizBattle(req: Request, res: Response): Promise<void> {
    try {
      const { tenantId } = req.body;
      const orgId = requireOrg(req, res, tenantId);
      if (!orgId) return;

      // Check Feature Permission
      const perm = await TenantService.checkFeaturePermission(orgId, 'quizBattles');
      if (!perm.allowed) {
        res.status(403).json({
          success: false,
          error: `⛔ Feature Permission Denied: '1v1 Student Quiz Battles' is currently DISABLED for school organization '${orgId}'. Contact Admin to enable this module.`
        });
        return;
      }

      // No opponent is invented: real battles are matched in the BRTS Quiz Arena.
      res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'Quiz battle matching is not connected for the tenant API yet. Use the BRTS Quiz Arena.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * 360° Principal Search Dossier (Permission Enforced)
   */
  static async principalDossier(req: Request, res: Response): Promise<void> {
    try {
      const studentId = String(req.query.studentId || '').trim();
      const studentName = req.query.name as string;
      if (!studentId && !studentName) {
        res.status(400).json({ success: false, error: 'STUDENT_REQUIRED', message: 'Send the studentId (or name) to look up.' });
        return;
      }
      const orgId = requireOrg(req, res);
      if (!orgId) return;

      // Check Feature Permission
      const perm = await TenantService.checkFeaturePermission(orgId, 'principalDossier');
      if (!perm.allowed) {
        res.status(403).json({
          success: false,
          error: `⛔ Feature Permission Denied: '360° Principal Search Dossier' is currently DISABLED for school organization '${orgId}'. Contact Admin to enable this module.`
        });
        return;
      }

      const { PrincipalSearchService } = require('../principal/principal_search.service');
      const dossier = await PrincipalSearchService.getStudentDossier(studentId, studentName);
      res.json({ success: true, dossier });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * List all registered B2B Tenants for Admin Panel
   */
  static async getAll(req: Request, res: Response): Promise<void> {
    try {
      const tenants = await TenantService.getAllTenants();
      res.json({ success: true, tenants });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Update Tenant Wallet Balance
   */
  static async updateWallet(req: Request, res: Response): Promise<void> {
    try {
      const { orgId, walletBalanceINR, planType } = req.body;
      if (!orgId || walletBalanceINR === undefined) {
        res.status(400).json({ error: 'orgId and walletBalanceINR are required' });
        return;
      }

      const tenant = await TenantService.updateWallet(orgId, walletBalanceINR, planType);
      res.json({ success: true, tenant });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Update Tenant Feature Flags (ON/OFF Permissions per School)
   */
  static async updateFeatures(req: Request, res: Response): Promise<void> {
    try {
      const { orgId, featureFlags } = req.body;
      if (!orgId || !featureFlags) {
        res.status(400).json({ error: 'orgId and featureFlags are required' });
        return;
      }

      const tenant = await TenantService.updateFeatureFlags(orgId, featureFlags);
      res.json({ success: true, tenant });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Update Tenant School Profile
   */
  static async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const { orgId, orgName, orgType, city, state, starRating, contactEmail, contactPhone, webhookUrl } = req.body;
      if (!orgId) {
        res.status(400).json({ error: 'orgId is required' });
        return;
      }

      const tenant = await TenantService.updateTenantProfile(orgId, {
        orgName, orgType, city, state, starRating, contactEmail, contactPhone, webhookUrl
      });
      res.json({ success: true, tenant });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Sync ERP Student & Teacher Database User Records into MongoDB
   */
  static async syncUsers(req: Request, res: Response): Promise<void> {
    try {
      const { tenantId, users } = req.body;
      const orgId = tenantId || (req.headers['x-tenant-org-id'] as string);
      if (!orgId || !users || !Array.isArray(users)) {
        res.status(400).json({ error: 'tenantId and users array are required' });
        return;
      }

      const result = await TenantService.syncTenantUsers(orgId, users);
      res.json({ success: true, tenantId: orgId, syncedCount: result.syncedCount });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get Telemetry Usage Analytics & Clicks Breakdown by Time Range (1d, 7d, 15d, 30d, all)
   */
  static async getAnalytics(req: Request, res: Response): Promise<void> {
    try {
      const orgId = (req.query.orgId as string) || 'ALL';
      const timeRange = (req.query.timeRange as string) || '7d';
      const analytics = await TenantService.getTenantAnalytics(orgId, timeRange);
      res.json({ success: true, analytics });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get connected Student & Teacher User records for a School Tenant
   */
  static async getUsers(req: Request, res: Response): Promise<void> {
    try {
      const { orgId } = req.params;
      const users = await TenantService.getTenantUsers(orgId);
      res.json({ success: true, orgId, count: users.length, users });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  /**
   * Delete B2B Tenant Organization
   */
  static async deleteTenant(req: Request, res: Response): Promise<void> {
    try {
      const { orgId } = req.params;
      const success = await TenantService.deleteTenant(orgId);
      res.json({ success });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
}


