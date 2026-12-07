import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { TenantService } from './tenant.service';
import { TenantOrgModel } from './tenant.model';
import { WebhookDispatcherService } from './webhook_dispatcher.service';
import { sendError, HttpError } from '../../shared/utils/sendError';

// The B2B tenant API (a school's own ERP calling BRTS) and its admin screens.
//   - The admin routes need a BRTS admin login (see tenant.routes.ts).
//   - The integration routes need the school's own keys: X-Tenant-Org-ID, X-API-Key and
//     X-Secret-Key. The school comes only from the checked keys, never from the body.
//   - Nothing here is made up: a feature that is not built answers 501 NOT_CONFIGURED.

const str = (v: any, max = 200) => String(v ?? '').trim().slice(0, max);
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const sameHex = (a: string, b: string) => {
  const x = Buffer.from(a, 'hex'), y = Buffer.from(b, 'hex');
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};

/** Checks the school's keys and sets req.tenantOrgId. 401 for missing or wrong keys. */
export const tenantKeyMiddleware = async (req: any, res: Response, next: NextFunction) => {
  try {
    const orgId = str(req.headers['x-tenant-org-id']);
    const apiKey = str(req.headers['x-api-key'], 300);
    const secret = str(req.headers['x-secret-key'], 300);
    if (!orgId || !apiKey || !secret) {
      throw new HttpError(401, 'TENANT_KEYS_REQUIRED', 'Send X-Tenant-Org-ID, X-API-Key and X-Secret-Key.');
    }
    const tenant: any = await TenantOrgModel.findOne({ orgId, apiKey }).select('+secretKeyHash').lean();
    if (!tenant || !sameHex(sha256(secret), String(tenant.secretKeyHash || ''))) {
      throw new HttpError(401, 'TENANT_KEYS_INVALID', 'The school keys are not valid.');
    }
    req.tenantOrgId = tenant.orgId;
    next();
  } catch (err) { sendError(res, err, 'tenant-keys'); }
};

const FEATURE_NAMES: Record<string, string> = {
  visionHomework: 'Vision AI Homework Auto-Grader',
  aiTutor: 'AI Tutor Chat Bot',
  studyRoadmaps: 'Syllabus & Study Roadmaps',
  parentTeacherHub: 'Parent & Teacher Portal Access',
  quizBattles: '1v1 Student Quiz Battles',
  principalDossier: '360° Principal Search Dossier',
};

/** 403 when the feature is switched off for this school, else 501 (the feature is not built for the tenant API). */
const notConnected = (feature: string, message: string) => async (req: any, res: Response) => {
  try {
    const orgId = req.tenantOrgId;
    const perm = await TenantService.checkFeaturePermission(orgId, feature);
    if (!perm.allowed) {
      throw new HttpError(403, 'FEATURE_DISABLED', `'${FEATURE_NAMES[feature] || feature}' is switched off for school '${orgId}'. Ask the BRTS admin to switch it on.`);
    }
    res.status(501).json({ success: false, code: 'NOT_CONFIGURED', error: 'NOT_CONFIGURED', message });
  } catch (err) { sendError(res, err, 'tenant-api'); }
};

const needOrg = (orgId: any) => {
  const id = str(orgId);
  if (!id) throw new HttpError(400, 'VALIDATION_FAILED', 'orgId is required.');
  return id;
};
const found = <T>(x: T | null, orgId: string): T => {
  if (!x) throw new HttpError(404, 'NOT_FOUND', `School '${orgId}' is not registered.`);
  return x;
};

const ORG_TYPES = ['SINGLE_SCHOOL', 'SCHOOL_CHAIN_BRANCH', 'UNIVERSITY_HQ', 'AFFILIATED_COLLEGE', 'FRANCHISE_CENTER', 'COACHING_INSTITUTE'];
const PLAN_TYPES = ['PREPAID_WALLET', 'MONTHLY_PER_STUDENT', 'ENTERPRISE_FLAT'];
const FEATURE_KEYS = ['aiTutor', 'visionHomework', 'studyRoadmaps', 'quizBattles', 'practiceExams', 'principalDossier', 'parentTeacherHub', 'futureEducationOS', 'futureBRTSBuilder'];
const httpsUrl = (v: any) => {
  const u = str(v, 1000);
  if (u && !/^https:\/\//i.test(u)) throw new HttpError(400, 'VALIDATION_FAILED', 'webhookUrl must start with https://');
  return u;
};

export class TenantController {
  /** Register a school (admin). The raw keys are shown once, in this answer only. */
  static async register(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.body?.orgId);
      if (!/^[A-Za-z0-9_-]{2,60}$/.test(orgId)) throw new HttpError(400, 'VALIDATION_FAILED', 'orgId: 2–60 letters, digits, _ or -.');
      const orgName = str(req.body?.orgName);
      if (!orgName) throw new HttpError(400, 'VALIDATION_FAILED', 'orgName is required.');
      const orgType = str(req.body?.orgType) || 'SINGLE_SCHOOL';
      if (!ORG_TYPES.includes(orgType)) throw new HttpError(400, 'VALIDATION_FAILED', 'orgType is not valid.');
      const starRating = req.body?.starRating === undefined ? 0 : Number(req.body.starRating);
      if (!(Number.isFinite(starRating) && starRating >= 0 && starRating <= 5)) throw new HttpError(400, 'VALIDATION_FAILED', 'starRating is 0 to 5.');
      if (await TenantOrgModel.exists({ orgId })) throw new HttpError(409, 'ALREADY_EXISTS', `School '${orgId}' is already registered.`);

      // The secret key is always made by the server (a key typed by the caller is not taken).
      const result = await TenantService.registerTenant({
        orgId, orgName, orgType,
        parentOrgId: str(req.body?.parentOrgId) || undefined,
        city: str(req.body?.city), state: str(req.body?.state), starRating,
        contactEmail: str(req.body?.contactEmail), contactPhone: str(req.body?.contactPhone, 30),
        webhookUrl: httpsUrl(req.body?.webhookUrl),
      });

      res.status(201).json({
        success: true,
        message: 'School registered. Keep the secret key now: it is not shown again.',
        tenant: {
          orgId: result.tenant.orgId,
          orgName: result.tenant.orgName,
          orgType: result.tenant.orgType,
          parentOrgId: result.tenant.parentOrgId,
          apiKey: result.rawApiKey,
          secretKey: result.rawSecretKey,
          webhookUrl: result.tenant.webhookUrl,
          billing: result.tenant.billing,
        },
      });
    } catch (err) { sendError(res, err, 'tenant-register'); }
  }

  /** Checks an ERP login token against the school's keys (integration call). */
  static async verifyToken(req: any, res: Response): Promise<void> {
    try {
      const token = str(req.body?.token, 5000);
      if (!token) throw new HttpError(400, 'VALIDATION_FAILED', 'token is required.');
      const secret = str(req.headers['x-secret-key'], 300);
      let payload: any;
      try { payload = await TenantService.verifyERPJWTToken(token, secret); }
      catch { throw new HttpError(401, 'TOKEN_INVALID', 'The ERP token is not valid or has expired.'); }
      if (payload?.tenantId && payload.tenantId !== req.tenantOrgId) throw new HttpError(401, 'TOKEN_INVALID', 'The ERP token is for another school.');
      res.json({ success: true, valid: true, payload });
    } catch (err) { sendError(res, err, 'tenant-verify'); }
  }

  /** Sends one test call to the webhook saved for this school (admin). Only the saved https URL is used. */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.body?.tenantId || req.body?.orgId);
      const tenant: any = found(await TenantOrgModel.findOne({ orgId }).lean(), orgId);
      const url = String(tenant.webhookUrl || '');
      if (!/^https:\/\//i.test(url)) throw new HttpError(400, 'NO_WEBHOOK', 'This school has no https webhook URL saved.');
      const delivered = await WebhookDispatcherService.dispatchEvent(url, {
        event: 'TEST', tenantId: orgId, externalId: '', gradedAt: new Date().toISOString(), meta: { test: true },
      });
      res.json({ success: delivered, delivered, dispatchedTo: url, message: delivered ? 'The webhook answered.' : 'The webhook did not answer with success.' });
    } catch (err) { sendError(res, err, 'tenant-webhook'); }
  }

  static gradeHomework = notConnected('visionHomework', 'Homework checking from a photo is not connected yet. Teachers check homework in the BRTS teacher workspace.');
  static aiTutorChat = notConnected('aiTutor', 'AI tutor chat is not connected for the tenant API yet. Use the BRTS app screens.');
  static generateRoadmap = notConnected('studyRoadmaps', 'Roadmap generation is not connected for the tenant API yet. Use the BRTS app screens.');
  static pushAssignment = notConnected('parentTeacherHub', 'Assignment push is not connected for the tenant API yet. Teachers post homework from the BRTS teacher workspace.');
  static quizBattle = notConnected('quizBattles', 'Quiz battle matching is not connected for the tenant API yet. Use the BRTS Quiz Arena.');
  static principalDossier = notConnected('principalDossier', 'The principal student dossier is not connected yet: BRTS holds no student records from the school ERP for it.');

  /** Every registered school (admin). The secret key hash is never sent. */
  static async getAll(req: Request, res: Response): Promise<void> {
    try {
      const tenants = await TenantService.getAllTenants();
      res.json({ success: true, tenants });
    } catch (err) { sendError(res, err, 'tenant-list'); }
  }

  static async updateWallet(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.body?.orgId);
      const amount = Number(req.body?.walletBalanceINR);
      if (!Number.isFinite(amount) || amount < 0) throw new HttpError(400, 'VALIDATION_FAILED', 'walletBalanceINR must be a number ≥ 0.');
      const planType = req.body?.planType ? str(req.body.planType) : undefined;
      if (planType && !PLAN_TYPES.includes(planType)) throw new HttpError(400, 'VALIDATION_FAILED', 'planType is not valid.');
      const tenant = found(await TenantService.updateWallet(orgId, amount, planType), orgId);
      res.json({ success: true, tenant: strip(tenant) });
    } catch (err) { sendError(res, err, 'tenant-wallet'); }
  }

  static async updateFeatures(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.body?.orgId);
      const raw = req.body?.featureFlags;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(400, 'VALIDATION_FAILED', 'featureFlags must be an object.');
      const flags: Record<string, boolean> = {};
      for (const k of FEATURE_KEYS) if (typeof raw[k] === 'boolean') flags[k] = raw[k];
      if (!Object.keys(flags).length) throw new HttpError(400, 'VALIDATION_FAILED', `featureFlags holds none of: ${FEATURE_KEYS.join(', ')}.`);
      const tenant = found(await TenantService.updateFeatureFlags(orgId, flags), orgId);
      res.json({ success: true, tenant: strip(tenant) });
    } catch (err) { sendError(res, err, 'tenant-features'); }
  }

  static async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.body?.orgId);
      const b = req.body || {};
      if (b.orgType !== undefined && !ORG_TYPES.includes(b.orgType)) throw new HttpError(400, 'VALIDATION_FAILED', 'orgType is not valid.');
      const star = b.starRating === undefined ? undefined : Number(b.starRating);
      if (star !== undefined && !(Number.isFinite(star) && star >= 0 && star <= 5)) throw new HttpError(400, 'VALIDATION_FAILED', 'starRating is 0 to 5.');
      const tenant = found(await TenantService.updateTenantProfile(orgId, {
        orgName: b.orgName === undefined ? undefined : str(b.orgName),
        orgType: b.orgType, city: b.city === undefined ? undefined : str(b.city), state: b.state === undefined ? undefined : str(b.state),
        starRating: star,
        contactEmail: b.contactEmail === undefined ? undefined : str(b.contactEmail),
        contactPhone: b.contactPhone === undefined ? undefined : str(b.contactPhone, 30),
        webhookUrl: b.webhookUrl === undefined ? undefined : httpsUrl(b.webhookUrl),
      }), orgId);
      res.json({ success: true, tenant: strip(tenant) });
    } catch (err) { sendError(res, err, 'tenant-profile'); }
  }

  /** The school's ERP sends its students and teachers (integration call; the school comes from the keys). */
  static async syncUsers(req: any, res: Response): Promise<void> {
    try {
      const users = req.body?.users;
      if (!Array.isArray(users)) throw new HttpError(400, 'VALIDATION_FAILED', 'users must be a list.');
      if (users.length > 5000) throw new HttpError(400, 'VALIDATION_FAILED', 'At most 5000 users per call.');
      const clean = users.map((u: any) => ({
        externalId: str(u?.externalId, 100), name: str(u?.name), email: str(u?.email),
        role: ['STUDENT', 'TEACHER', 'PARENT', 'PRINCIPAL'].includes(u?.role) ? u.role : 'STUDENT',
        grade: str(u?.grade, 40), subject: str(u?.subject, 80),
        status: ['ACTIVE', 'INACTIVE'].includes(u?.status) ? u.status : 'ACTIVE',
      }));
      const result = await TenantService.syncTenantUsers(req.tenantOrgId, clean);
      res.json({ success: true, tenantId: req.tenantOrgId, syncedCount: result.syncedCount });
    } catch (err) { sendError(res, err, 'tenant-sync'); }
  }

  static async getAnalytics(req: Request, res: Response): Promise<void> {
    try {
      const orgId = str(req.query.orgId) || 'ALL';
      const timeRange = ['1d', '7d', '15d', '30d', 'all'].includes(String(req.query.timeRange)) ? String(req.query.timeRange) : '7d';
      const analytics = await TenantService.getTenantAnalytics(orgId, timeRange);
      res.json({ success: true, analytics });
    } catch (err) { sendError(res, err, 'tenant-analytics'); }
  }

  static async getUsers(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.params.orgId);
      const users = await TenantService.getTenantUsers(orgId);
      res.json({ success: true, orgId, count: users.length, users });
    } catch (err) { sendError(res, err, 'tenant-users'); }
  }

  static async deleteTenant(req: Request, res: Response): Promise<void> {
    try {
      const orgId = needOrg(req.params.orgId);
      const deleted = await TenantService.deleteTenant(orgId);
      if (!deleted) throw new HttpError(404, 'NOT_FOUND', `School '${orgId}' is not registered.`);
      res.json({ success: true, deleted: orgId });
    } catch (err) { sendError(res, err, 'tenant-delete'); }
  }
}

/** A tenant record without its secret key hash. */
const strip = (t: any) => {
  const o = typeof t?.toObject === 'function' ? t.toObject() : { ...t };
  delete o.secretKeyHash;
  return o;
};
