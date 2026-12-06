import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { logger } from '@future-os/shared/logger';
import { SchoolMapping, ERPOutboxEvent, UserModel } from '@future-os/db/mongo';

// Use MongoDB User model
const User = UserModel;

// ============================================================
// CONFIGURATION & SECRETS
// ============================================================

const ERP_WEBHOOK_SECRET = process.env.ERP_WEBHOOK_SECRET;
const ERP_RESULTS_SECRET = process.env.ERP_RESULTS_SECRET;
const ERP_SSO_CLIENT_ID = process.env.ERP_SSO_CLIENT_ID || 'brts_app';
const ERP_SSO_CLIENT_SECRET = process.env.ERP_SSO_CLIENT_SECRET;
const JWT_SECRET = process.env.JWT_SECRET;

if (!ERP_WEBHOOK_SECRET || !ERP_RESULTS_SECRET || !ERP_SSO_CLIENT_SECRET || !JWT_SECRET) {
  logger.warn('ERP Integration secrets not fully configured');
}

// ============================================================
// HMAC VERIFICATION UTILITIES
// ============================================================

function verifyHMAC(payload: string, signature: string, secret: string): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  // Constant-time comparison
  return crypto.timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(expectedSignature, 'hex')
  );
}

function verifyERPEventSignature(req: Request): boolean {
  const signature = req.headers['x-erp-signature'] as string;
  const timestamp = req.headers['x-erp-timestamp'] as string;

  if (!signature || !timestamp) {
    return false;
  }

  // Check timestamp is within 5 minutes (replay protection)
  const eventTime = parseInt(timestamp, 10);
  const now = Date.now();
  if (Math.abs(now - eventTime) > 5 * 60 * 1000) {
    logger.warn({ eventTime, now }, 'ERP event timestamp too old');
    return false;
  }

  // Payload for verification includes timestamp + body
  const payload = timestamp + '.' + JSON.stringify(req.body);
  return verifyHMAC(payload, signature, ERP_WEBHOOK_SECRET!);
}

function verifyResultsSignature(req: Request): boolean {
  const signature = req.headers['x-erp-signature'] as string;
  const idempotencyKey = req.headers['x-idempotency-key'] as string;

  if (!signature || !idempotencyKey) {
    return false;
  }

  const payload = idempotencyKey + '.' + JSON.stringify(req.body);
  return verifyHMAC(payload, signature, ERP_RESULTS_SECRET!);
}

// ============================================================
// B-1: POST /api/erp/oauth/token
// ERP token exchange - Validate ERP client credentials, issue BRTS access token
// ============================================================

export async function handleERPOAuthToken(req: Request, res: Response, next: NextFunction) {
  try {
    const { client_id, client_secret, grant_type, code, code_verifier, redirect_uri } = req.body;

    // Validate client credentials
    if (client_id !== ERP_SSO_CLIENT_ID) {
      return res.status(401).json({
        error: 'invalid_client',
        error_description: 'Invalid client_id'
      });
    }

    if (client_secret !== ERP_SSO_CLIENT_SECRET) {
      return res.status(401).json({
        error: 'invalid_client',
        error_description: 'Invalid client_secret'
      });
    }

    // Validate grant type
    if (grant_type !== 'authorization_code' && grant_type !== 'refresh_token') {
      return res.status(400).json({
        error: 'unsupported_grant_type',
        error_description: 'Only authorization_code and refresh_token supported'
      });
    }

    // For authorization_code grant, we'd validate the code here
    // For now, we'll issue a BRTS access token
    // In production, validate the authorization code and PKCE

    // Generate BRTS access token (JWT)
    const jwt = await import('jsonwebtoken');
    const accessToken = jwt.default.sign(
      {
        client_id: ERP_SSO_CLIENT_ID,
        type: 'erp_integration',
        scope: 'erp:read erp:write'
      },
      JWT_SECRET!,
      { expiresIn: '1h', issuer: 'brts', audience: 'erp' }
    );

    const refreshToken = jwt.default.sign(
      {
        client_id: ERP_SSO_CLIENT_ID,
        type: 'erp_integration_refresh'
      },
      JWT_SECRET!,
      { expiresIn: '30d', issuer: 'brts', audience: 'erp' }
    );

    logger.info({ client_id }, 'ERP OAuth token issued');

    return res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: refreshToken,
      scope: 'erp:read erp:write'
    });

  } catch (error) {
    logger.error({ err: error }, 'ERP OAuth token error');
    return res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error'
    });
  }
}

// ============================================================
// B-2: GET /api/erp/user/:permanentBrtsId
// Return user profile for /me/profile call
// ============================================================

export async function handleGetERPUser(req: Request, res: Response, next: NextFunction) {
  try {
    const { permanentBrtsId } = req.params;

    if (!permanentBrtsId) {
      return res.status(400).json({ error: 'permanentBrtsId required' });
    }

    // Find user by permanentBrtsId
    const user = await User.findOne({ permanentBrtsId }).lean();

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Build response matching ERP's /me/profile format
    const response = {
      identity: {
        permanentBrtsId: user.permanentBrtsId,
        fullName: `${user.firstName} ${user.lastName}`.trim(),
        email: user.email,
        phone: user.mobile_number,
        avatarUrl: user.avatarUrl,
        roles: [user.erpRole || user.role].filter(Boolean),
        premium: user.isPremium,
        subscriptionTier: user.subscriptionTier,
        languagePreference: user.languagePreference,
      },
      memberships: user.erpTokens ? [{
        schoolId: user.erpTokens.schoolId,
        erpSchoolId: user.erpTokens.schoolId, // This would need mapping
        role: user.erpRole || user.role,
        erpClassId: user.erpTokens.erpClassId,
        erpSectionId: user.erpTokens.erpSectionId,
        erpTrackId: user.erpTokens.erpTrackId,
        gradeNumber: user.erpTokens.gradeNumber,
        sections: user.erpTokens.sections,
        studentId: user.erpTokens.studentId,
        brtsView: user.erpTokens.brtsView,
        trackId: user.erpTokens.trackId,
      }] : [],
      consents: user.consentState ? [{
        studentId: user.permanentBrtsId,
        state: user.consentState,
        version: user.consentVersion,
        givenBy: user.consentGivenBy,
        givenAt: user.lastErpSyncAt,
      }] : [],
      linkedStudents: user.linkedStudents || [],
      school: user.erpTokens?.schoolId ? {
        schoolId: user.erpTokens.schoolId,
        // School details would come from SchoolMapping
      } : null,
    };

    logger.info({ permanentBrtsId }, 'ERP user profile fetched');
    return res.json(response);

  } catch (error) {
    logger.error({ err: error, permanentBrtsId: req.params.permanentBrtsId }, 'ERP user profile error');
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================
// B-3: POST /api/erp/events
// Receive HMAC-signed events from ERP outbox
// ============================================================

export async function handleERPEvents(req: Request, res: Response, next: NextFunction) {
  try {
    // Verify HMAC signature
    if (!verifyERPEventSignature(req)) {
      logger.warn({ ip: req.ip }, 'Invalid ERP event signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }

    const { eventId, eventType, schoolId, occurredAt, data } = req.body;

    if (!eventId || !eventType) {
      return res.status(400).json({ error: 'eventId and eventType required' });
    }

    // Check if already processed (idempotency)
    const existing = await ERPOutboxEvent.findOne({ eventId });
    if (existing) {
      logger.info({ eventId }, 'ERP event already processed');
      return res.json({ success: true, duplicate: true });
    }

    // Store event for processing
    await ERPOutboxEvent.create({
      eventId,
      eventType: eventType as any,
      payload: { eventType, schoolId, occurredAt, data },
      idempotencyKey: eventId,
      signature: req.headers['x-erp-signature'] as string,
      timestamp: new Date(occurredAt),
      status: 'PENDING',
      attempts: 0,
      nextRetryAt: new Date(),
      errorLog: [],
    });

    // Process event asynchronously based on type
    processERPEvent(eventId, eventType, schoolId, data).catch(err => {
      logger.error({ err, eventId }, 'Async ERP event processing failed');
    });

    logger.info({ eventId, eventType }, 'ERP event received');
    return res.json({ success: true, eventId });

  } catch (error) {
    logger.error({ err: error }, 'ERP events error');
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================
// B-4: POST /api/erp/entitlement/sync
// Sync entitlement for school/users (Full Sync per ERP recommendation)
// ============================================================

export async function handleEntitlementSync(req: Request, res: Response, next: NextFunction) {
  try {
    const { schoolId, users } = req.body;

    if (!schoolId) {
      return res.status(400).json({ error: 'schoolId required' });
    }

    // Find school mapping
    const schoolMapping = await SchoolMapping.findOne({ erpSchoolId: schoolId });
    if (!schoolMapping) {
      return res.status(404).json({ error: 'School mapping not found' });
    }

    // Full Sync: Update school premium status and all users
    // ERP sends full user list with their entitlements
    if (users && Array.isArray(users)) {
      for (const userData of users) {
        await syncUserEntitlement(schoolMapping, userData);
      }
    }

    // Update school mapping with latest premium status from ERP
    // This would come from ERP's payload
    const { isPremium, premiumExpiresAt, syncStatus } = req.body;

    const updates: any = { lastSyncAt: new Date() };
    if (typeof isPremium === 'boolean') updates.isPremium = isPremium;
    if (premiumExpiresAt) updates.premiumExpiresAt = new Date(premiumExpiresAt);
    if (syncStatus) updates.syncStatus = syncStatus;

    await SchoolMapping.findOneAndUpdate(
      { erpSchoolId: schoolId },
      { $set: updates }
    );

    logger.info({ schoolId, userCount: users?.length || 0 }, 'Entitlement sync completed');
    return res.json({ success: true, schoolId, syncedUsers: users?.length || 0 });

  } catch (error) {
    logger.error({ err: error, schoolId: req.body.schoolId }, 'Entitlement sync error');
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================
// B-5: POST /api/erp/results/ack
// Acknowledge receipt of results (idempotency)
// ============================================================

export async function handleResultsAck(req: Request, res: Response, next: NextFunction) {
  try {
    // Verify HMAC signature
    if (!verifyResultsSignature(req)) {
      logger.warn({ ip: req.ip }, 'Invalid results ack signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }

    const { items } = req.body;

    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'items array required' });
    }

    const results = [];

    for (const item of items) {
      const { idempotencyKey, kind, permanentBrtsId, schoolId } = item;

      // Check if already acknowledged
      const existing = await ERPOutboxEvent.findOne({
        idempotencyKey,
        eventType: 'RESULT'
      });

      if (existing && existing.status === 'ACKNOWLEDGED') {
        results.push({ idempotencyKey, status: 'already_acknowledged' });
        continue;
      }

      // Mark as acknowledged
      if (existing) {
        existing.status = 'ACKNOWLEDGED';
        existing.ackReceivedAt = new Date();
        await existing.save();
      }

      // Update corresponding local records (submissions, AI checks, etc.)
      await syncResultToLocal(kind, permanentBrtsId, schoolId, item);

      results.push({ idempotencyKey, status: 'acknowledged' });
    }

    logger.info({ count: items.length }, 'Results acknowledged');
    return res.json({ success: true, results });

  } catch (error) {
    logger.error({ err: error }, 'Results ack error');
    return res.status(500).json({ error: 'Internal server error' });
  }
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

async function processERPEvent(eventId: string, eventType: string, schoolId: string, data: any) {
  try {
    // Update event status to processing
    await ERPOutboxEvent.findOneAndUpdate(
      { eventId },
      { status: 'SENT', attempts: 1 }
    );

    switch (eventType) {
      case 'SCHOOL_CREATED':
      case 'SCHOOL_UPDATED':
        await handleSchoolEvent(eventType, data);
        break;

      case 'STUDENT_ADMITTED':
      case 'STUDENT_TRANSFERRED':
      case 'STUDENT_EXITED':
        await handleStudentEvent(eventType, data);
        break;

      case 'BRTS_CONSENT_GIVEN':
      case 'BRTS_CONSENT_WITHDRAWN':
        await handleConsentEvent(eventType, data);
        break;

      case 'BRTS_LINKED':
      case 'BRTS_UNLINKED':
      case 'BRTS_HIDDEN':
        await handleLinkEvent(eventType, data);
        break;

      case 'FEE_PAID':
      case 'INVOICE_PAID':
        await handleFeeEvent(eventType, data);
        break;

      case 'CLASS_TEST_SCHEDULED':
      case 'CLASS_TEST_PUBLISHED':
        await handleClassTestEvent(eventType, data);
        break;

      case 'HOMEWORK_ASSIGNED':
      case 'HOMEWORK_AI_CHECKED':
        await handleHomeworkEvent(eventType, data);
        break;

      case 'NOTE_SHARED':
        await handleNoteEvent(eventType, data);
        break;

      case 'STAFF_JOINED':
      case 'STAFF_LEFT':
        await handleStaffEvent(eventType, data);
        break;

      case 'PERMISSIONS_CHANGED':
      case 'ROLE_ASSIGNED':
        await handlePermissionEvent(eventType, data);
        break;

      default:
        logger.warn({ eventType }, 'Unknown ERP event type');
    }

    // Mark as acknowledged
    await ERPOutboxEvent.findOneAndUpdate(
      { eventId },
      { status: 'ACKNOWLEDGED', ackReceivedAt: new Date() }
    );

  } catch (error) {
    logger.error({ err: error, eventId }, 'ERP event processing failed');

    // Update event with error
    await ERPOutboxEvent.findOneAndUpdate(
      { eventId },
      {
        status: 'FAILED',
        $push: { errorLog: error instanceof Error ? error.message : 'Unknown error' },
        $inc: { attempts: 1 },
        nextRetryAt: new Date(Date.now() + Math.min(60000 * Math.pow(2, 1), 3600000)) // Exponential backoff
      }
    );
  }
}

async function syncUserEntitlement(schoolMapping: any, userData: any) {
  // Find user by permanentBrtsId or email
  let user = await User.findOne({
    permanentBrtsId: userData.permanentBrtsId
  });

  if (!user && userData.email) {
    user = await User.findOne({ email: userData.email });
  }

  if (!user) {
    logger.warn({ userData }, 'User not found for entitlement sync');
    return;
  }

  // Update user's ERP tokens and entitlement data
  const updates: any = {
    lastErpSyncAt: new Date(),
    isPremium: schoolMapping.isPremium,
    subscriptionTier: schoolMapping.isPremium ? 'school_premium' : 'free',
  };

  if (userData.erpTokens) {
    updates.erpTokens = userData.erpTokens;
  }
  if (userData.consentState) {
    updates.consentState = userData.consentState;
    updates.consentVersion = userData.consentVersion;
    updates.consentGivenBy = userData.consentGivenBy;
  }
  if (userData.linkedStudents) {
    updates.linkedStudents = userData.linkedStudents;
  }

  await User.findByIdAndUpdate(user._id, { $set: updates });
}

async function syncResultToLocal(kind: string, permanentBrtsId: string, schoolId: string, item: any) {
  // Update local records based on result type
  // This would sync ClassTestSubmission, HomeworkAICheck, etc.
  logger.debug({ kind, permanentBrtsId }, 'Syncing result to local');
}

async function handleSchoolEvent(eventType: string, data: any) {
  logger.info({ eventType, schoolId: data.schoolId }, 'Processing school event');
  // Update SchoolMapping
}

async function handleStudentEvent(eventType: string, data: any) {
  logger.info({ eventType, studentId: data.studentId }, 'Processing student event');
  // Sync student data
}

async function handleConsentEvent(eventType: string, data: any) {
  logger.info({ eventType, permanentBrtsId: data.permanentBrtsId }, 'Processing consent event');
  // Update user consent state
}

async function handleLinkEvent(eventType: string, data: any) {
  logger.info({ eventType, permanentBrtsId: data.permanentBrtsId }, 'Processing link event');
  // Update BRTS link status
}

async function handleFeeEvent(eventType: string, data: any) {
  logger.info({ eventType, studentId: data.studentId }, 'Processing fee event');
  // Update fee status
}

async function handleClassTestEvent(eventType: string, data: any) {
  logger.info({ eventType, testId: data.classTestId }, 'Processing class test event');
  // Sync class test
}

async function handleHomeworkEvent(eventType: string, data: any) {
  logger.info({ eventType, assignmentId: data.assignmentId }, 'Processing homework event');
  // Sync homework
}

async function handleNoteEvent(eventType: string, data: any) {
  logger.info({ eventType, noteId: data.noteId }, 'Processing note event');
  // Sync shared note
}

async function handleStaffEvent(eventType: string, data: any) {
  logger.info({ eventType, staffId: data.staffId }, 'Processing staff event');
  // Sync teacher/staff
}

async function handlePermissionEvent(eventType: string, data: any) {
  logger.info({ eventType }, 'Processing permission event');
  // Sync permissions
}

// ============================================================
// ROUTE REGISTRATION
// ============================================================

export function registerERPIntegrationRoutes(app: any) {
  // B-1: OAuth Token Exchange
  app.post('/api/erp/oauth/token', handleERPOAuthToken);

  // B-2: User Profile
  app.get('/api/erp/user/:permanentBrtsId', handleGetERPUser);

  // B-3: Events Webhook
  app.post('/api/erp/events', handleERPEvents);

  // B-4: Entitlement Sync
  app.post('/api/erp/entitlement/sync', handleEntitlementSync);

  // B-5: Results Acknowledgment
  app.post('/api/erp/results/ack', handleResultsAck);

  logger.info('ERP Integration routes registered');
}