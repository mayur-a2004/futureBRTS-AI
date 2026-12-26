import { sendError } from '../../shared/utils/sendError';
import { Request, Response } from 'express';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { isAiSwitchedOn } from '../../shared/utils/dynamicConfig';
import axios from 'axios';
import User from '../auth/user.model';
import SystemSettings from '../admin/settings.model';
import { getDynamicConfig } from '../../shared/utils/dynamicConfig';
import { handleP2Event } from './erp_p2_event_handlers';
import { ssoConfig, missingSsoConfig, buildAuthorizeUrl, takeState, exchangeCode, applyErpLogin, reportLinkToErp, accountRefFor, postSignedToErp, revokeAtErp, fetchEntitlement, decryptErpToken, refreshErpLogin } from './erp_sso.service';

import { ssoCodes, SSO_CODE_TTL_MS } from '../auth/sso_code_store';

// ERP AI Proxy - dynamic imports to avoid circular dependencies
async function getMinervaController() {
    const mod = await import('../minerva/minerva.controller');
    return mod.minervaController;
}
async function getCopilotRouter() {
    const mod = await import('../copilot/erp_copilot.controller');
    return mod.copilotRouter;
}

/**
 * ERP Integration Controller
 * Handles all BRTS-side ERP integration endpoints per contract v2.1
 */

// ERP API base incl. /api/v1 (e.g. http://localhost:8001/api/v1). The .env names of the handoff are
// ERP_SSO_CLIENT_ID / ERP_SSO_CLIENT_SECRET; ERP_CLIENT_ID / ERP_CLIENT_SECRET are kept as older names.
const ERP_BASE_URL = (process.env.ERP_BASE_URL || '').replace(/\/$/, '');
const ERP_CLIENT_ID = process.env.ERP_SSO_CLIENT_ID || process.env.ERP_CLIENT_ID || '';
const ERP_CLIENT_SECRET = process.env.ERP_SSO_CLIENT_SECRET || process.env.ERP_CLIENT_SECRET || '';
const ERP_WEBHOOK_SECRET = process.env.ERP_WEBHOOK_SECRET || '';
const ERP_RESULTS_SECRET = process.env.ERP_RESULTS_SECRET || '';

export const erpIntegrationController: Record<string, (req: Request, res: Response) => Promise<any>> = {
    // ---------------------------------------------------------
    // 1. Health Check (public - ERP calls this to verify BRTS)
    // ---------------------------------------------------------
    getStatus: async (req: Request, res: Response) => {
        try {
            const mongoose = require('mongoose');
            const dbState = mongoose.connection.readyState;

            res.json({
                success: true,
                service: 'Future BRTS ERP Integration',
                version: '1.0.0',
                timestamp: new Date().toISOString(),
                status: 'ok',
                database: dbState === 1 ? 'connected' : 'disconnected',
                aiMode: (await isAiSwitchedOn()) ? 'on' : 'off',
                // only whether "Login with your school" can be used; the names of missing settings stay in the server log
                ssoConfigured: missingSsoConfig().length === 0,
                endpoints: {
                    ssoInitiate: '/api/integrations/erp/auth/link',
                    ssoCallback: '/api/integrations/erp/auth/callback',
                    events: '/api/integrations/erp/events',
                    entitlement: '/api/integrations/erp/entitlement/:permanentBrtsId',
                    results: '/api/integrations/erp/results',
                    links: '/api/integrations/erp/links'
                }
            });
        } catch (err: any) {
            sendError(res, err, 'erp_integration');
        }
    },

    // ---------------------------------------------------------
    // 2. SSO start (contract §5.2). Journey A ("Login with FutureBuilder" / "Open BRTS AI"): GET /auth/start
    //    (public, redirects). Journey B ("Connect school account", logged-in BRTS user): GET /auth/link
    //    answers the authorize URL; the callback then links that existing account.
    // ---------------------------------------------------------
    startSso: async (req: Request, res: Response) => {
        try {
            const miss = missingSsoConfig();
            if (miss.length) {
                console.warn('[ERP SSO start] not configured:', miss.join(', '));
                const front = ssoConfig().frontendUrl;
                // a browser came here by a link: send it back to the login page with the reason
                if (front) return res.redirect(`${front}/auth/login?error=erp_not_configured`);
                return res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'Login with your school is not connected.' });
            }
            const prompt = ['none', 'login', 'consent'].includes(String(req.query.prompt)) ? String(req.query.prompt) : '';
            return res.redirect(await buildAuthorizeUrl({ prompt }));
        } catch (err: any) {
            console.error('[ERP SSO start]', err.message);
            return res.status(500).json({ success: false, error: 'SSO_START_FAILED' });
        }
    },

    initiateSso: async (req: Request, res: Response) => {
        try {
            const user = (req as any).user;
            if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
            const miss = missingSsoConfig();
            if (miss.length) return res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: `ERP SSO is not configured: ${miss.join(', ')}` });
            const authorizeUrl = await buildAuthorizeUrl({ linkUserId: String(user._id) });
            return res.json({ success: true, authorizeUrl });
        } catch (err: any) {
            console.error('[ERP SSO link]', err.message);
            return res.status(500).json({ success: false, error: 'SSO_START_FAILED' });
        }
    },

    // ---------------------------------------------------------
    // 3. SSO callback: state (single use) -> code exchange (Basic + PKCE) -> BRTS user keyed by permanentBrtsId
    // ---------------------------------------------------------
    handleCallback: async (req: Request, res: Response) => {
        const front = ssoConfig().frontendUrl;
        // a logged-in account that connects its school (Journey B) comes back to its settings, not to the login page
        let linking = false;
        // the ERP's own reason (e.g. "only members of test schools may connect") goes along, so the screen can say why
        const fail = (code: string, reason = '') => {
            const why = reason ? `&reason=${encodeURIComponent(reason.slice(0, 300))}` : '';
            return res.redirect(linking
                ? `${front}/settings?schoolError=${encodeURIComponent(code)}${why}`
                : `${front}/auth/login?error=${encodeURIComponent(code)}${why}`);
        };
        try {
            const state = String(req.query.state || '');
            const saved = await takeState(state);
            if (!saved) return fail('erp_sso_state');
            linking = Boolean(saved.linkUserId);
            const error = String(req.query.error || '');
            if (error) {
                // "Open BRTS AI" with prompt=none and no ERP login: start once more so the ERP login page shows (§5.6)
                if (error === 'login_required' && saved.prompt === 'none' && !saved.retried) {
                    return res.redirect(await buildAuthorizeUrl({ linkUserId: saved.linkUserId, retried: true }));
                }
                return fail(`erp_${error}`, String(req.query.error_description || ''));
            }
            const code = String(req.query.code || '');
            if (!code) return fail('erp_sso_missing_code');

            const answer = await exchangeCode(code, saved.codeVerifier);
            const id = answer.identity || {};
            if (!id.permanentBrtsId) return fail('erp_sso_no_identity');

            const owner: any = await User.findOne({ permanentBrtsId: id.permanentBrtsId });
            let user: any;
            if (saved.linkUserId) {
                // Journey B: one ERP person -> at most one BRTS account (§4.5)
                user = await User.findById(saved.linkUserId);
                if (!user) return fail('erp_sso_account_missing');
                if (owner && String(owner._id) !== String(user._id)) return fail('erp_already_linked');
            } else if (owner) {
                user = owner;
            } else {
                // Journey A, first login: a new BRTS account (never merged by e-mail, §4.5)
                const [firstName, ...rest] = String(id.fullName || '').trim().split(/\s+/);
                const emailTaken = id.email ? await User.exists({ email: String(id.email).toLowerCase() }) : true;
                user = new User({
                    firstName: firstName || id.permanentBrtsId,
                    lastName: rest.join(' '),
                    // rule: BRTS needs a unique login e-mail; without a free real one the account gets a
                    // non-deliverable address (.invalid) that is never shown or mailed
                    email: emailTaken ? `${String(id.permanentBrtsId).toLowerCase()}@erp-sso.invalid` : String(id.email).toLowerCase(),
                    passwordHash: crypto.randomBytes(32).toString('hex'), // no BRTS password: ERP login only
                    provider: 'erp_sso',
                    status: 'active',
                    onboardingCompleted: true,
                });
            }
            applyErpLogin(user, answer);
            await user.save();
            reportLinkToErp(id.permanentBrtsId, 'LINKED', accountRefFor(String(user._id)))
                .then((r) => { if (!r.sent) console.warn('[ERP links] not sent', r); })
                .catch((e) => console.warn('[ERP links] failed', e.message));

            if (linking) return res.redirect(`${front}/settings?schoolLinked=1`);

            const secret = process.env.JWT_SECRET;
            if (!secret) return fail('server_not_configured');
            const ssoCode = crypto.randomBytes(32).toString('hex');
            ssoCodes.set(ssoCode, { userId: String(user._id), expiresAt: Date.now() + SSO_CODE_TTL_MS, used: false });
            return res.redirect(`${front}/auth/login?code=${ssoCode}`);
        } catch (err: any) {
            console.error('[ERP SSO callback]', err.oauthError || err.message);
            const e = err.oauthError;
            return fail(e === 'consent_required' ? 'erp_consent_required' : e === 'school_suspended' ? 'erp_school_suspended' : e ? `erp_${e}` : 'erp_sso_failed');
        }
    },

    // ---------------------------------------------------------
    // 4. Receive ERP Events (with HMAC verification)
    // ---------------------------------------------------------
    // Contract §9.1 / §11.2: headers X-FB-Event-Id, X-FB-Timestamp (unix seconds, within 300 s) and
    // X-FB-Signature = "sha256=" + hex HMAC-SHA256(ERP_WEBHOOK_SECRET, timestamp + "." + raw body).
    // 2xx only after the event is saved and handled; a duplicate eventId answers 200.
    receiveEvents: async (req: Request, res: Response) => {
        const eventId = String(req.headers['x-fb-event-id'] || '');
        const inboxKey = `ERP_EVENT_${eventId}`;
        let saved = false;
        try {
            const secret = process.env.ERP_WEBHOOK_SECRET || '';
            if (!secret) return res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'ERP_WEBHOOK_SECRET is not set.' });
            const signature = String(req.headers['x-fb-signature'] || '');
            const timestamp = String(req.headers['x-fb-timestamp'] || '');
            if (!signature || !timestamp || !eventId) {
                return res.status(400).json({ success: false, error: 'MISSING_SIGNATURE_HEADERS' });
            }
            const now = Math.floor(Date.now() / 1000);
            if (!/^\d+$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 300) {
                return res.status(401).json({ success: false, error: 'TIMESTAMP_OUT_OF_RANGE' });
            }
            const raw = (req as any).rawBody ?? JSON.stringify(req.body);
            const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
            const a = Buffer.from(signature), b = Buffer.from(expected);
            if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
                return res.status(401).json({ success: false, error: 'INVALID_SIGNATURE' });
            }
            if (req.body?.eventId && req.body.eventId !== eventId) {
                return res.status(400).json({ success: false, error: 'EVENT_ID_MISMATCH' });
            }

            // inbox: unique eventId; a duplicate is answered 200 without handling it again
            if (await SystemSettings.findOne({ key: inboxKey })) {
                return res.json({ success: true, duplicate: true });
            }
            await SystemSettings.create({ key: inboxKey, value: JSON.stringify({ type: req.body?.type, receivedAt: new Date().toISOString() }), description: `ERP event ${eventId}` });
            saved = true;

            await processErpEvent(req.body);
            return res.json({ success: true, processed: true });
        } catch (err: any) {
            // not handled: forget the inbox row so the ERP's retry is handled again
            if (saved) await SystemSettings.deleteOne({ key: inboxKey }).catch(() => {});
            console.error('[ERP Event Error]', eventId, err.message);
            return res.status(500).json({ success: false, error: 'EVENT_NOT_HANDLED' });
        }
    },

    // ---------------------------------------------------------
    // 5. Check Entitlement (on login - grant school premium)
    // ---------------------------------------------------------
    checkEntitlement: async (req: Request, res: Response) => {
        try {
            const me: any = (req as any).user;
            const { permanentBrtsId } = req.params;
            // a person checks their own school premium (admins any)
            if (!me || (me.role !== 'admin' && me.permanentBrtsId !== permanentBrtsId)) return res.status(403).json({ success: false, error: 'FORBIDDEN' });
            const user: any = await User.findOne({ permanentBrtsId });
            if (!user) return res.json({ success: true, entitled: false, reason: 'USER_NOT_LINKED' });
            const r = await fetchEntitlement(permanentBrtsId);
            if (!r) return res.status(502).json({ success: false, error: 'ERP_UNAVAILABLE' });
            // the ERP decides (contract §7.3); BRTS keeps a copy with the time it was confirmed
            user.isPremium = !!r.premium;
            if (r.premium) user.subscriptionTier = 'school_premium';
            else if (user.subscriptionTier === 'school_premium') user.subscriptionTier = 'free';
            await user.save();
            return res.json({ success: true, entitled: !!r.premium, reason: r.reason, premiumUntil: r.premiumUntil, graceUntil: r.graceUntil, checkedAt: r.checkedAt });
        } catch (err: any) {
            console.error('[ERP entitlement]', err.message);
            return res.status(500).json({ success: false, error: 'ENTITLEMENT_FAILED' });
        }
    },

    // ---------------------------------------------------------
    // 6. Send results to the ERP (contract §10.2) - platform admins only; items are signed one call per batch
    // ---------------------------------------------------------
    sendResults: async (req: Request, res: Response) => {
        try {
            const user: any = (req as any).user;
            if (!user || user.role !== 'admin') return res.status(403).json({ success: false, error: 'FORBIDDEN' });
            const items = Array.isArray(req.body?.items) ? req.body.items : [];
            if (!items.length || items.length > 100) return res.status(400).json({ success: false, error: 'items: 1 to 100 results' });
            const clean = items.map((it: any) => ({
                idempotencyKey: String(it.idempotencyKey || crypto.randomUUID()), schemaVersion: 1, kind: String(it.kind || ''),
                permanentBrtsId: String(it.permanentBrtsId || ''), schoolId: String(it.schoolId || ''),
                occurredAt: it.occurredAt || new Date().toISOString(), data: it.data ?? null,
            }));
            const r = await postSignedToErp('/integrations/brts/results', { items: clean }, `results-${crypto.randomUUID()}`);
            return res.status(r.sent ? 200 : 502).json({ success: r.sent, status: r.status, data: r.data });
        } catch (err: any) {
            console.error('[ERP results]', err.message);
            return res.status(500).json({ success: false, error: 'SEND_FAILED' });
        }
    },

    // ---------------------------------------------------------
    // 7. Unlink MY school account (contract §4.5 / §5.4): ERP login ended, ERP told UNLINKED, account kept
    // ---------------------------------------------------------
    sendLinks: async (req: Request, res: Response) => {
        try {
            const user: any = await User.findById((req as any).user?._id);
            if (!user) return res.status(401).json({ success: false, error: 'Unauthorized' });
            if (!user.permanentBrtsId) return res.status(409).json({ success: false, error: 'NOT_LINKED', message: 'No school account is connected.' });
            const pid = user.permanentBrtsId;
            await revokeAtErp(user).catch((e: any) => console.warn('[ERP revoke]', e.message));
            const r = await reportLinkToErp(pid, 'UNLINKED', accountRefFor(String(user._id)));
            user.permanentBrtsId = '';
            user.erpTokens = undefined;
            user.linkedStudents = [];
            await user.save();
            return res.json({ success: true, message: 'School account disconnected.', erpNotified: r.sent });
        } catch (err: any) {
            console.error('[ERP unlink]', err.message);
            return res.status(500).json({ success: false, error: 'UNLINK_FAILED' });
        }
    },

    // ---------------------------------------------------------
    // Student & School Proxy Routes (call ERP /me/* with user's token)
    // ---------------------------------------------------------
    getStudentIdCard: async (req: Request, res: Response) => {
        try {
            const out = await callErpMe(req, 'GET', '/me/profile');
            if (!out.ok) return res.status(out.status).json(out.body);
            return res.json({ success: true, data: out.body?.data ?? out.body });
        } catch (err: any) {
            return sendError(res, err);
        }
    },

    getFeeReceipts: async (req: Request, res: Response) => {
        try {
            const out = await callErpMe(req, 'GET', '/me/fee-receipts');
            if (!out.ok) return res.status(out.status).json(out.body);
            return res.json({ success: true, data: out.body?.data ?? out.body });
        } catch (err: any) {
            return sendError(res, err);
        }
    },

    getHallTickets: async (req: Request, res: Response) => {
        try {
            const out = await callErpMe(req, 'GET', '/me/hall-tickets');
            if (!out.ok) return res.status(out.status).json(out.body);
            return res.json({ success: true, data: out.body?.data ?? out.body });
        } catch (err: any) {
            return sendError(res, err);
        }
    },

    getSchoolBranding: async (req: Request, res: Response) => {
        try {
            const [brandOut, profOut] = await Promise.all([
                callErpMe(req, 'GET', '/school/branding'),
                callErpMe(req, 'GET', '/me/profile'),
            ]);
            if (!brandOut.ok && !profOut.ok) {
                return res.status(brandOut.status || profOut.status).json(brandOut.body || profOut.body);
            }
            const b: any = brandOut.ok ? (brandOut.body?.data ?? brandOut.body ?? {}) : {};
            const d: any = profOut.ok ? (profOut.body?.data ?? profOut.body ?? {}) : {};
            const logoUrl = b.logoUrl || d.logoUrl || d.branding?.logoUrl || '';
            const schoolStampUrl = b.schoolStampUrl || b.stampUrl || d.schoolStampUrl || d.stampUrl || d.branding?.schoolStampUrl || '';
            const principalSignatureUrl = b.principalSignatureUrl || d.principalSignatureUrl || d.branding?.principalSignatureUrl || '';
            return res.json({
                success: true,
                data: {
                    schoolId: b.schoolId || d.schoolId || d.activeSchoolId || '',
                    name: b.name || b.schoolName || d.schoolName || '',
                    schoolName: b.name || b.schoolName || d.schoolName || '',
                    schoolCode: b.schoolCode || d.schoolCode || '',
                    logoUrl,
                    stampUrl: schoolStampUrl,
                    schoolStampUrl,
                    principalSignatureUrl,
                    address: b.address || d.address || d.branding?.address || '',
                    phone: b.phone || d.phone || '',
                    email: b.email || d.email || '',
                    website: b.website || d.website || '',
                    principalName: b.principalName || d.principalName || '',
                },
            });
        } catch (err: any) {
            return sendError(res, err);
        }
    },

    getLiveClasses: async (req: Request, res: Response) => {
        try {
            const u: any = await User.findById((req as any).user?._id).lean();
            const qs = new URLSearchParams();
            if (u?.erpTokens?.erpClassId) qs.set('classId', String(u.erpTokens.erpClassId));
            if (u?.erpTokens?.erpSectionId) qs.set('sectionId', String(u.erpTokens.erpSectionId));
            const out = await callErpMe(req, 'GET', '/me/live-classes' + (qs.toString() ? '?' + qs.toString() : ''));
            if (!out.ok) return res.status(out.status).json(out.body);
            return res.json({ success: true, data: out.body?.data ?? [] });
        } catch (err: any) {
            return sendError(res, err);
        }
    },

    joinLiveClass: async (req: Request, res: Response) => {
        try {
            const id = encodeURIComponent(String(req.params.liveClassId || ''));
            const out = await callErpMe(req, 'POST', '/me/live-classes/' + id + '/join', req.body || {});
            if (!out.ok) return res.status(out.status).json(out.body);
            return res.json(out.body);
        } catch (err: any) {
            return sendError(res, err);
        }
    },

    getVideos: async (req: Request, res: Response) => {
        try {
            const u: any = await User.findById((req as any).user?._id).lean();
            const qs = new URLSearchParams();
            if (u?.erpTokens?.erpClassId) qs.set('classId', String(u.erpTokens.erpClassId));
            if (u?.erpTokens?.erpSectionId) qs.set('sectionId', String(u.erpTokens.erpSectionId));
            const out = await callErpMe(req, 'GET', '/me/videos' + (qs.toString() ? '?' + qs.toString() : ''));
            if (!out.ok) return res.status(out.status).json(out.body);
            return res.json({ success: true, data: out.body?.data ?? [] });
        } catch (err: any) {
            return sendError(res, err);
        }
    }
};

async function callErpMe(req: Request, method: 'GET' | 'POST', apiPath: string, payload?: any): Promise<{ ok: boolean; status: number; body: any }> {
    const user: any = await User.findById((req as any).user?._id);
    if (!user || !user.erpTokens?.accessTokenEnc) {
        return { ok: false, status: 409, body: { success: false, error: 'NOT_LINKED', message: 'Connect your school account first.' } };
    }
    let token = decryptErpToken(user.erpTokens.accessTokenEnc);
    const c = ssoConfig();
    if (!c.erpBase) return { ok: false, status: 501, body: { success: false, error: 'NOT_CONFIGURED' } };
    const exec = async (tok: string) => axios({
        method,
        url: c.erpBase + apiPath,
        data: method === 'POST' ? payload : undefined,
        headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
        timeout: 15000,
        validateStatus: () => true,
    });
    let r = await exec(token);
    if (r.status === 401) {
        const refreshed = await refreshErpLogin(user);
        if (refreshed?.accessToken) {
            token = refreshed.accessToken;
            r = await exec(token);
        }
    }
    return { ok: r.status >= 200 && r.status < 300, status: r.status, body: r.data };
}

// ---------------------------------------------------------
// Helpers
// ---------------------------------------------------------



async function processErpEvent(event: any): Promise<void> {
    const { type, permanentBrtsId, schoolId, data } = event;

    switch (type) {
        // P1 Events
        case 'membership.activated':
            await handleMembershipActivated(permanentBrtsId, data);
            break;
        case 'membership.ended':
            await handleMembershipEnded(permanentBrtsId, data);
            break;
        case 'membership.transferred':
            await handleMembershipTransferred(permanentBrtsId, data);
            break;
        case 'school.suspended':
        case 'school.brts_disabled':
            await handleSchoolDisabled(schoolId, data);
            break;
        case 'school.reactivated':
        case 'school.brts_enabled':
            await handleSchoolEnabled(schoolId);
            break;
        case 'consent.changed':
            await handleConsentChanged(permanentBrtsId, data);
            break;
        case 'data.hidden':
            await handleDataHidden(permanentBrtsId, data);
            break;
        case 'data.restored':
            await handleDataRestored(permanentBrtsId);
            break;
        case 'erasure.requested':
            await handleErasureRequested(permanentBrtsId);
            break;
        case 'sessions.revoked':
            await handleSessionsRevoked(permanentBrtsId, data);
            break;
        case 'ping':
            // Just acknowledge
            break;
        // P2 Events
        case 'student.class_changed':
        case 'profile.updated':
        case 'parent.link_changed':
        case 'school.renamed':
        case 'user.deleted':
        case 'homework.ai_check_requested':
            await handleP2Event(event);
            break;
        case 'school.features_updated': {
            const targetSchool = String(schoolId || data?.schoolId || '').trim();
            const key = String(data?.key || '').trim();
            const enabled = Boolean(data?.enabled);
            if (key) {
                const storeKey = targetSchool && targetSchool !== 'ALL' ? 'SCHOOL_FEATURES_' + targetSchool : 'GLOBAL_FEATURES';
                const existing: any = await SystemSettings.findOne({ key: storeKey });
                const map: Record<string, boolean> = existing?.value ? JSON.parse(existing.value) : {};
                map[key] = enabled;
                await SystemSettings.findOneAndUpdate(
                    { key: storeKey },
                    { $set: { value: JSON.stringify(map), description: 'Synced feature toggles from ERP' } },
                    { upsert: true }
                );
                const userFilter = targetSchool && targetSchool !== 'ALL' ? { tenantOrgId: targetSchool } : {};
                await User.updateMany(userFilter, { $set: { ['enabledFeatures.' + key]: enabled } });
            }
            break;
        }
        case 'live_class.scheduled': {
            const targetSchool = String(schoolId || data?.schoolId || 'ALL');
            await SystemSettings.findOneAndUpdate(
                { key: 'LAST_LIVE_CLASS_' + targetSchool },
                { $set: { value: JSON.stringify({ ...data, updatedAt: new Date().toISOString() }), description: 'Latest live class event' } },
                { upsert: true }
            );
            break;
        }
        case 'video_library.updated': {
            const targetSchool = String(schoolId || data?.schoolId || 'ALL');
            await SystemSettings.findOneAndUpdate(
                { key: 'LAST_VIDEO_SYNC_' + targetSchool },
                { $set: { value: JSON.stringify({ ...data, updatedAt: new Date().toISOString() }), description: 'Latest video library sync' } },
                { upsert: true }
            );
            break;
        }
    }
}

async function handleMembershipActivated(permanentBrtsId: string, data: any): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        user.isPremium = true;
        user.subscriptionTier = 'school_premium';
        user.erpTokens = user.erpTokens || {};
        user.erpTokens.brtsView = data.brtsView;
        user.erpTokens.trackId = data.trackId;
        user.erpTokens.schoolId = data.schoolId;
        await user.save();
    }
}

async function handleMembershipEnded(permanentBrtsId: string, data: any): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        const graceUntil = data.graceUntil ? new Date(data.graceUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        user.subscriptionExpiresAt = graceUntil;
        user.isPremium = true; // Keep premium until grace period
        await user.save();
    }
}

async function handleMembershipTransferred(permanentBrtsId: string, data: any): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user && data.toSchoolId) {
        user.tenantOrgId = data.toSchoolId;
        user.schoolName = data.toSchoolName || '';
        await user.save();
    }
}

async function handleSchoolDisabled(schoolId: string, data: any): Promise<void> {
    const graceUntil = data.graceUntil ? new Date(data.graceUntil) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await User.updateMany(
        { tenantOrgId: schoolId },
        {
            subscriptionExpiresAt: graceUntil,
            isPremium: true // Keep until grace period
        }
    );
}

async function handleSchoolEnabled(schoolId: string): Promise<void> {
    await User.updateMany(
        { tenantOrgId: schoolId },
        {
            isPremium: true,
            subscriptionTier: 'school_premium',
            subscriptionExpiresAt: null
        }
    );
}

async function handleConsentChanged(permanentBrtsId: string, data: any): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        user.consentState = data.state; // 'GIVEN' | 'WITHDRAWN'
        user.consentVersion = data.version;
        user.consentGivenBy = data.givenBy;
        await user.save();
    }
}

async function handleDataHidden(permanentBrtsId: string, data: any): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        user.dataHidden = true;
        user.dataHiddenBy = data.by;
        user.dataHiddenAt = new Date(data.at);
        await user.save();
    }
}

async function handleDataRestored(permanentBrtsId: string): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        user.dataHidden = false;
        user.dataHiddenBy = null;
        user.dataHiddenAt = null;
        await user.save();
    }
}

async function handleErasureRequested(permanentBrtsId: string): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        // Mark for deletion per GDPR/DPDP
        user.erasureRequestedAt = new Date();
        user.status = 'pending_erasure';
        await user.save();
    }
}

async function handleSessionsRevoked(permanentBrtsId: string, data: any): Promise<void> {
    const user = await User.findOne({ permanentBrtsId });
    if (user) {
        // P0-18: Increment session version to force logout
        (user as any).sessionVersion = ((user as any).sessionVersion || 0) + 1;
        await user.save();
    }
}

// ---------------------------------------------------------
// 8. ERP -> BRTS: "Open BRTS AI" entry from ERP portals
// ---------------------------------------------------------
erpIntegrationController.connectErp = async (req: Request, res: Response) => {
    // "Open BRTS AI" in the ERP portals: SSO with prompt=none (no password while the ERP login is open, §5.6)
    const miss = missingSsoConfig();
    if (miss.length) return res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: `ERP SSO is not configured: ${miss.join(', ')}` });
    try {
        return res.redirect(await buildAuthorizeUrl({ prompt: 'none' }));
    } catch (err: any) {
        console.error('[ERP connect]', err.message);
        return res.status(500).json({ success: false, error: 'SSO_START_FAILED' });
    }
};

// ---------------------------------------------------------
// 9. ERP AI Proxy Routes (ERP -> BRTS AI Features)
// ---------------------------------------------------------
erpIntegrationController.proxyToMinervaChat = async (req: Request, res: Response) => {
    try {
        const minervaController = await getMinervaController();
        // Map ERP format (question) to Minerva format (message)
        const minervaBody = {
            ...req.body,
            message: req.body.question || req.body.message || ''
        };
        const mockReq = { ...req, body: minervaBody, user: (req as any).user };
        const mockRes: any = {
            json: (data: any) => res.json(data),
            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })
        };
        await minervaController.chat(mockReq, mockRes);
    } catch (err: any) {
        sendError(res, err, 'erp_integration');
    }
};

erpIntegrationController.proxyToGenerateMaterial = async (req: Request, res: Response) => {
    try {
        const minervaController = await getMinervaController();
        const mockReq = { ...req, body: req.body, user: (req as any).user };
        const mockRes: any = {
            json: (data: any) => res.json(data),
            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })
        };
        await minervaController.generateContentOnDemand(mockReq, mockRes);
    } catch (err: any) {
        sendError(res, err, 'erp_integration');
    }
};

erpIntegrationController.proxyToLabModule = async (req: Request, res: Response) => {
    try {
        const minervaController = await getMinervaController();
        const mockReq = { ...req, body: req.body, query: req.query, user: (req as any).user };
        const mockRes: any = {
            json: (data: any) => res.json(data),
            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })
        };
        await minervaController.getLabModule(mockReq, mockRes);
    } catch (err: any) {
        sendError(res, err, 'erp_integration');
    }
};

erpIntegrationController.proxyToReports = async (req: Request, res: Response) => {
    try {
        const minervaController = await getMinervaController();
        // Map reports-remarks to content generation with notes type
        const { sectionId, examTerm, students, language = 'en', tone = 'encouraging', maxLengthPerStudent = 100, teacherId } = req.body;

        const mockReq = {
            ...req,
            body: {
                kind: 'notes',
                topic: `Report remarks for ${examTerm} - Section ${sectionId}`,
                subject: 'General',
                classLabel: sectionId,
                grade: 10,
                board: 'CBSE',
                medium: 'English',
                language: language,
                parameters: {
                    tone,
                    maxLengthPerStudent,
                    includeAnswers: true
                },
                teacherId,
                students,
                examTerm,
                sectionId
            },
            user: (req as any).user
        };
        const mockRes: any = {
            json: (data: any) => res.json(data),
            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })
        };
        await minervaController.generateContentOnDemand(mockReq, mockRes);
    } catch (err: any) {
        sendError(res, err, 'erp_integration');
    }
};

erpIntegrationController.proxyToCopilot = async (req: Request, res: Response) => {
    try {
        const { federatedQueryEngine } = await import('../copilot/federated_query_engine');
        const { prompt, context } = req.body;
        // the calling ERP names the school and the role; nothing is assumed when it does not
        const tenantId = String(context?.schoolId || context?.tenantId || '');
        const ROLES = ['TEACHER', 'PRINCIPAL', 'SUPER_ADMIN', 'ACCOUNTS', 'STAFF'] as const;
        const userRole = ROLES.find(r => r === String(context?.userRole || '').toUpperCase());
        const studentId = context?.studentId;
        if (!tenantId || !userRole || !String(prompt || '').trim()) {
            return res.status(400).json({ success: false, code: 'VALIDATION_FAILED', message: 'context.schoolId, a known context.userRole and prompt are required.' });
        }

        const result = await federatedQueryEngine.executeQuery({
            userRole,
            tenantId,
            prompt: String(prompt),
            studentId
        });

        return res.json({ success: true, data: result });
    } catch (err: any) {
        sendError(res, err, 'erp_integration');
    }
};

erpIntegrationController.proxyToInsights = async (req: Request, res: Response) => {
    try {
        const minervaController = await getMinervaController();
        const mockReq = { ...req, body: req.body, user: (req as any).user };
        const mockRes: any = {
            json: (data: any) => res.json(data),
            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })
        };
        await minervaController.generateInsightsNarrative(mockReq, mockRes);
    } catch (err: any) {
        sendError(res, err, 'erp_integration');
    }
};