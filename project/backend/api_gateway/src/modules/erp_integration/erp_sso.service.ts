import * as crypto from 'crypto';
import axios from 'axios';
import SystemSettings from '../admin/settings.model';
import MinervaStudentProfile from '../minerva/models/minerva_student_profile.model';

/**
 * "Login with FutureBuilder" - the BRTS side of the ERP SSO (contract v2.2 §5).
 *
 *  start   : state (32 bytes) + PKCE verifier kept server-side under ERP_SSO_STATE_<state> (10 min)
 *  callback: state checked and used once, code exchanged at the ERP token endpoint with HTTP Basic,
 *            the identity claims of the token answer (§6) are the profile.
 *  tokens  : the ERP refresh token is stored encrypted (AES-256-GCM, key from TOKEN_ENC_KEY) and is
 *            ROTATED by the ERP on every use, so the new one is saved each time (an old one sent again
 *            ends the whole login).
 * Settings are read at call time; a missing one answers NOT_CONFIGURED (no built-in fallback keys).
 */

export const ssoConfig = () => ({
    erpBase: (process.env.ERP_BASE_URL || '').replace(/\/$/, ''),            // e.g. http://localhost:8001/api/v1
    clientId: process.env.ERP_SSO_CLIENT_ID || process.env.ERP_CLIENT_ID || '',
    clientSecret: process.env.ERP_SSO_CLIENT_SECRET || process.env.ERP_CLIENT_SECRET || '',
    redirectUri: process.env.ERP_SSO_REDIRECT_URI || '',                     // exact, registered in the ERP
    frontendUrl: (process.env.FRONTEND_URL || '').replace(/\/$/, ''),
    scopes: process.env.ERP_SSO_SCOPES || 'profile academics homework results attendance fees parent teacher',
});

export const missingSsoConfig = (): string[] => {
    const c = ssoConfig();
    const miss: string[] = [];
    if (!c.erpBase) miss.push('ERP_BASE_URL');
    if (!c.clientId) miss.push('ERP_SSO_CLIENT_ID');
    if (!c.clientSecret) miss.push('ERP_SSO_CLIENT_SECRET');
    if (!c.redirectUri) miss.push('ERP_SSO_REDIRECT_URI');
    if (!c.frontendUrl) miss.push('FRONTEND_URL');
    if (!process.env.TOKEN_ENC_KEY) miss.push('TOKEN_ENC_KEY');
    return miss;
};

// ── token encryption (AES-256-GCM; key = SHA-256 of TOKEN_ENC_KEY) ──────────
const encKey = () => {
    const k = process.env.TOKEN_ENC_KEY || '';
    if (!k) throw new Error('TOKEN_ENC_KEY is not set');
    return crypto.createHash('sha256').update(k).digest();
};
export const encryptErpToken = (plain: string): string => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
    const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return `g1:${iv.toString('base64url')}:${c.getAuthTag().toString('base64url')}:${body.toString('base64url')}`;
};
export const decryptErpToken = (enc: string): string => {
    const [v, iv, tag, body] = String(enc || '').split(':');
    if (v !== 'g1' || !iv || !tag || !body) throw new Error('unknown token format');
    const d = crypto.createDecipheriv('aes-256-gcm', encKey(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(body, 'base64url')), d.final()]).toString('utf8');
};

// ── start: authorize URL + stored state ──────────────────────────────────────
export interface SsoState { codeVerifier: string; prompt: string; linkUserId: string; retried: boolean; expiresAt: number }

export const buildAuthorizeUrl = async (opts: { prompt?: string; linkUserId?: string; retried?: boolean; loginHint?: string } = {}) => {
    const c = ssoConfig();
    const state = crypto.randomBytes(32).toString('base64url');
    const codeVerifier = crypto.randomBytes(48).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const saved: SsoState = { codeVerifier, prompt: opts.prompt || '', linkUserId: opts.linkUserId || '', retried: !!opts.retried, expiresAt: Date.now() + 10 * 60 * 1000 };
    await SystemSettings.create({ key: `ERP_SSO_STATE_${state}`, value: JSON.stringify(saved), description: 'ERP SSO state (single use, 10 minutes)' });
    const q = new URLSearchParams({
        response_type: 'code', client_id: c.clientId, redirect_uri: c.redirectUri, scope: c.scopes, state,
        code_challenge: codeChallenge, code_challenge_method: 'S256',
    });
    if (opts.prompt) q.set('prompt', opts.prompt);
    if (opts.loginHint) q.set('login_hint', opts.loginHint);
    return `${c.erpBase}/oauth/authorize?${q.toString()}`;
};

// the state is taken once (deleted when read)
export const takeState = async (state: string): Promise<SsoState | null> => {
    if (!/^[A-Za-z0-9_-]{40,64}$/.test(state)) return null;
    const row: any = await SystemSettings.findOneAndDelete({ key: `ERP_SSO_STATE_${state}` });
    if (!row) return null;
    const s: SsoState = JSON.parse(row.value);
    return s.expiresAt > Date.now() ? s : null;
};

// ── ERP token endpoint (HTTP Basic, form body; contract §5.3) ────────────────
const basicAuth = () => {
    const c = ssoConfig();
    return 'Basic ' + Buffer.from(`${c.clientId}:${c.clientSecret}`).toString('base64');
};
const tokenCall = async (form: Record<string, string>) => {
    const c = ssoConfig();
    const r = await axios.post(`${c.erpBase}/oauth/token`, new URLSearchParams(form).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: basicAuth() },
        timeout: 15000, validateStatus: () => true,
    });
    if (r.status !== 200) {
        const err: any = new Error(`ERP token endpoint: ${r.data?.error || r.status}`);
        err.oauthError = r.data?.error || 'server_error';
        err.oauthDescription = r.data?.error_description || '';
        throw err;
    }
    return r.data;
};

export const exchangeCode = (code: string, codeVerifier: string) =>
    tokenCall({ grant_type: 'authorization_code', code, redirect_uri: ssoConfig().redirectUri, code_verifier: codeVerifier });

// A fresh ERP access token for a BRTS user; saves the rotated refresh token (and the new claims).
export const refreshErpLogin = async (user: any): Promise<{ accessToken: string; claims: any } | null> => {
    if (!user?.erpTokens?.refreshTokenEnc) return null;
    const answer = await tokenCall({ grant_type: 'refresh_token', refresh_token: decryptErpToken(user.erpTokens.refreshTokenEnc) });
    applyErpLogin(user, answer);
    await user.save();
    return { accessToken: answer.access_token, claims: answer };
};

// BRTS role from the ERP view (contract §4.4: BRTS uses brtsView, it does not re-derive from role names)
export const brtsRoleFor = (brtsView: string): 'STUDENT' | 'TEACHER' | 'PRINCIPAL' | 'ADMIN' | 'PARENT' | 'user' =>
    brtsView === 'STUDENT' ? 'STUDENT'
    : brtsView === 'TEACHER' ? 'TEACHER'
    : brtsView === 'PRINCIPAL' ? 'PRINCIPAL'
    : brtsView === 'ADMIN' ? 'ADMIN'
    : brtsView === 'PARENT' ? 'PARENT'
    : 'user';

// Writes the token answer onto the BRTS user (tokens encrypted; only the fields of contract §13.4).
export const applyErpLogin = (user: any, a: any) => {
    const id = a.identity || {};
    const active = (a.memberships || []).find((m: any) => m.schoolId === a.activeSchoolId) || (a.memberships || [])[0] || {};
    user.permanentBrtsId = id.permanentBrtsId;
    user.role = brtsRoleFor(id.brtsView);
    user.languagePreference = id.languagePreference || user.languagePreference;
    user.isSchoolStudent = id.brtsView === 'STUDENT';
    user.schoolName = active.schoolName || '';
    user.tenantOrgId = a.activeSchoolId || '';
    user.board = active.board || user.board;
    user.medium = active.medium || user.medium;
    if (a.student?.gradeNumber != null) user.grade = Number(a.student.gradeNumber);
    // The class names as the school ERP has them (nothing is guessed when the ERP sends none).
    const std = (v: any) => String(v ?? '').replace(/^class[_\s-]*/i, '').trim();
    if (a.student) {
        user.standard = std(a.student.className ?? a.student.gradeNumber);
        user.section = String(a.student.sectionName || '').trim();
    }
    if (Array.isArray(a.teacher?.assignments)) {
        const keys = [...new Set<string>(a.teacher.assignments
            .filter((x: any) => std(x.className))
            .map((x: any) => `CLASS-${std(x.className).replace(/\s+/g, '')}${String(x.sectionName || '').trim()}`.toUpperCase()))];
        const subjects = [...new Set<string>(a.teacher.assignments.map((x: any) => String(x.subjectName || '').trim()).filter(Boolean))];
        const td = user.teacherDetails?.toObject ? user.teacherDetails.toObject() : (user.teacherDetails || {});
        user.teacherDetails = { ...td, schoolName: active.schoolName || td.schoolName || '', assignedClasses: keys, assignedSubjects: subjects };
    }
    user.erpTokens = {
        ...(user.erpTokens?.toObject ? user.erpTokens.toObject() : user.erpTokens || {}),
        accessTokenEnc: encryptErpToken(a.access_token),
        refreshTokenEnc: encryptErpToken(a.refresh_token),
        expiresAt: new Date(Date.now() + (Number(a.expires_in) || 3600) * 1000),
        schoolId: a.activeSchoolId || '',
        brtsView: id.brtsView || 'NONE',
        trackId: active.trackId || '',
        erpTrackId: active.trackId || '',
        erpClassId: a.student?.classId || '',
        erpSectionId: a.student?.sectionId || '',
        gradeNumber: a.student?.gradeNumber ?? undefined,
        studentId: a.student?.studentId || '',
        sections: (a.teacher?.assignments || []).map((s: any) => ({ erpSectionId: s.sectionId, erpTrackId: active.trackId || '', erpClassId: s.classId })),
    };
    user.linkedStudents = (a.parent?.linkedStudents || []).map((k: any) => ({ studentId: k.studentId, permanentBrtsId: k.permanentBrtsId, erpSchoolId: k.schoolId }));
    if (id.consent?.state === 'GIVEN' || id.consent?.state === 'WITHDRAWN') {
        user.consentState = id.consent.state;
        user.consentVersion = String(id.consent.version ?? '');
        user.consentGivenBy = id.consent.givenBy || '';
    }
    user.lastErpSyncAt = new Date();

    // Sync the ERP login data onto the MinervaStudentProfile so /api/minerva/profile
    // and /settings read the same school, role and BRTS id as the User document.
    MinervaStudentProfile.findOneAndUpdate(
        { userId: user._id },
        {
            $set: {
                name: user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || '',
                school_name: user.schoolName || '',
                grade_level: '',
                board: user.board || '',
                medium: user.medium || '',
                language_preference: user.languagePreference || 'english',
                onboarding_done: true,
            },
        },
        { upsert: true, new: true },
    ).catch((profileSyncErr) => {
        console.error('[applyErpLogin] MinervaStudentProfile sync failed:', profileSyncErr?.message);
    });
};

// ── signed calls BRTS -> ERP (contract §10 "Common": Basic client auth + X-FB-* signature with ERP_RESULTS_SECRET) ──
export const postSignedToErp = async (path: string, payload: any, idempotencyKey: string) => {
    const secret = process.env.ERP_RESULTS_SECRET || '';
    const c = ssoConfig();
    if (!secret || !c.erpBase || !c.clientId || !c.clientSecret) return { sent: false, status: 501, reason: 'NOT_CONFIGURED' };
    const body = JSON.stringify(payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
    const r = await axios.post(`${c.erpBase}${path}`, body, {
        headers: {
            'Content-Type': 'application/json', Authorization: basicAuth(), 'X-FB-Timestamp': ts, 'X-FB-Signature': sig,
            'X-FB-Event-Id': crypto.randomUUID(), 'Idempotency-Key': idempotencyKey,
        },
        timeout: 15000, validateStatus: () => true,
    });
    return { sent: r.status >= 200 && r.status < 300, status: r.status, data: r.data };
};

export const reportLinkToErp = (permanentBrtsId: string, state: 'LINKED' | 'UNLINKED', brtsAccountRef: string) =>
    postSignedToErp('/integrations/brts/links', { permanentBrtsId, state, at: new Date().toISOString(), brtsAccountRef },
        `link-${permanentBrtsId}-${state}-${Date.now()}`);

// "unlink": ends the ERP login family of this BRTS account (contract §5.4; always 200 at the ERP)
export const revokeAtErp = async (user: any) => {
    const c = ssoConfig();
    if (!user?.erpTokens?.refreshTokenEnc || !c.erpBase) return;
    await axios.post(`${c.erpBase}/oauth/revoke`, new URLSearchParams({ token: decryptErpToken(user.erpTokens.refreshTokenEnc) }).toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: basicAuth() }, timeout: 15000, validateStatus: () => true,
    });
};

// entitlement (contract §7.1), client auth; null when the ERP cannot be reached / does not know the id
export const fetchEntitlement = async (permanentBrtsId: string): Promise<any | null> => {
    const c = ssoConfig();
    if (!c.erpBase || !c.clientId || !c.clientSecret) return null;
    const r = await axios.get(`${c.erpBase}/integrations/brts/entitlement/${encodeURIComponent(permanentBrtsId)}`, {
        headers: { Authorization: basicAuth() }, timeout: 15000, validateStatus: () => true,
    });
    return r.status === 200 && r.data?.data ? r.data.data : null;
};

// opaque account reference sent to the ERP instead of the BRTS _id (contract §4.1)
export const accountRefFor = (userId: string) =>
    'acct_' + crypto.createHmac('sha256', process.env.JWT_SECRET || '').update(String(userId)).digest('hex').slice(0, 24);
