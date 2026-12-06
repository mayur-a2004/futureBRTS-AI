import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { logger } from '../utils/logger';
import User from '../../modules/auth/user.model';
import SystemSettings from '../../modules/admin/settings.model';

const lockdownCache = { lastChecked: 0, value: false };

export const authMiddleware = async (req: any, res: Response, next: NextFunction) => {
    // P0-12: No fallback for SYSTEM_INTERNAL_KEY - must be set in env
    const internalSecret = process.env.SYSTEM_INTERNAL_KEY;
    if (!internalSecret) {
        console.error('[AUTH] SYSTEM_INTERNAL_KEY not set in environment');
        return res.status(500).json({ success: false, error: 'Server configuration error' });
    }
    const systemKey = req.headers['x-system-key'];

    if (systemKey && systemKey === internalSecret) {
        return next();
    }

    const token = req.headers.authorization?.split(' ')[1] || req.query.token;

    if (!token) {
        return res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });
    }

    try {
        // P0-5: No fallback for JWT_SECRET - must be set in env
        const jwtSecret = process.env.JWT_SECRET;
        if (!jwtSecret) {
            console.error('[AUTH] JWT_SECRET not set in environment');
            return res.status(500).json({ success: false, error: 'Server configuration error' });
        }
        const decoded: any = jwt.verify(token, jwtSecret);

        // 🛡️ STRICT: Check if user actually exists
        const user = await User.findById(decoded.id);
        if (!user) {
            return res.status(401).json({ success: false, error: 'Unauthorized: User not found' });
        }

        // 🚨 EMERGENCY LOCKDOWN CHECK (Cached in-memory for 30s to prevent DB bottleneck)
        if (user.role !== 'admin') {
            const now = Date.now();
            if (!lockdownCache.lastChecked || (now - lockdownCache.lastChecked > 30000)) {
                try {
                    const sysLock = await SystemSettings.findOne({ key: 'EMERGENCY_LOCKDOWN' }).lean();
                    lockdownCache.value = sysLock ? (sysLock.value === 'true' || sysLock.value === true) : false;
                    lockdownCache.lastChecked = now;
                } catch (e) {
                    lockdownCache.value = false;
                }
            }
            if (lockdownCache.value) {
                return res.status(503).json({
                    success: false,
                    emergencyLockdown: true,
                    error: 'SYSTEM LOCKDOWN ACTIVE: System is temporarily offline for emergency maintenance.'
                });
            }
        }

        // 🛑 REAL-TIME BAN ENFORCEMENT
        if (user.status !== 'active') {
            return res.status(403).json({ success: false, error: 'Session Terminated: Account Blocked or Inactive' });
        }

        // P0-9: Block old bulk-synced ERP users until API integration (Phase B)
        if ((user as any).isBulkSyncedFromErp) {
            return res.status(403).json({
                success: false,
                error: 'Account migration pending. Please re-register via ERP SSO (Phase B).',
                code: 'BULK_SYNC_DISABLED'
            });
        }

        // P0-18: Per-user session version check (forces re-login on version change)
        const tokenSessionVersion = decoded.sessionVersion || 0;
        if (tokenSessionVersion !== (user as any).sessionVersion) {
            return res.status(401).json({ success: false, error: 'Session expired. Please log in again.', code: 'SESSION_VERSION_MISMATCH' });
        }

        // 🌐 IP & GEO LOCATION TRACKING (ASYNCHRONOUS UPDATE)
        const rawIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || '127.0.0.1';
        const clientIp = rawIp === '::1' || rawIp === '::ffff:127.0.0.1' ? '127.0.0.1' : rawIp;
        const userAgent = req.headers['user-agent'] || 'Unknown Device';

        User.findByIdAndUpdate(user._id, {
            $set: {
                lastIpAddress: clientIp,
                lastActiveAt: new Date(),
                deviceInfo: userAgent,
                ...(!user.registeredIpAddress ? { registeredIpAddress: clientIp } : {})
            }
        }).catch(e => console.error('[AuthMiddleware] Error updating user IP stats:', e.message));

        req.user = user; // Store full user object
        next();
    } catch (err) {
        logger.error('Auth Middleware Error', err);
        return res.status(401).json({ success: false, error: 'Unauthorized: Invalid token' });
    }
};

export const guestOrAuthMiddleware = async (req: any, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.split(' ')[1] || req.query.token;

    if (!token || token === 'null' || token === 'undefined') {
        req.user = {
            _id: '65f123456789abcdef123456',
            firstName: 'Guest',
            lastName: 'Student',
            email: 'guest@futurebrts.com',
            role: 'guest',
            isGuest: true,
            status: 'active'
        };
        return next();
    }

    try {
        if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET not set');
        const decoded: any = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id);
        if (user && user.status === 'active') {
            req.user = user;
            return next();
        }
    } catch (err) {
        // Fallback to guest mode on invalid token for public AI chat
    }

    req.user = {
        _id: '65f123456789abcdef123456',
        firstName: 'Guest',
        lastName: 'Student',
        email: 'guest@futurebrts.com',
        role: 'guest',
        isGuest: true,
        status: 'active'
    };
    return next();
};

// ── SERVICE-TO-SERVICE AUTH (ERP → BRTS AI calls) ────────────────────────────
// Bearer BRTS_SERVICE_JWT (shared with the ERP .env) + X-FB-Actor = the asking person's permanentBrtsId.
// The call then runs as THAT person's own BRTS account, so tutor memory / profiles stay per person and per
// school (never one shared "system" profile). A person who has not connected BRTS yet gets 409 NOT_LINKED.
export const serviceAuthMiddleware = async (req: any, res: Response, next: NextFunction) => {
    const expected = process.env.BRTS_SERVICE_JWT || '';
    if (!expected) return res.status(501).json({ success: false, error: 'NOT_CONFIGURED', message: 'BRTS_SERVICE_JWT is not set.' });
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const a = Buffer.from(token), b = Buffer.from(expected);
    if (!token || a.length !== b.length || !require('crypto').timingSafeEqual(a, b)) {
        return res.status(401).json({ success: false, error: 'INVALID_SERVICE_TOKEN', message: 'Service token required' });
    }
    const actor = String(req.headers['x-fb-actor'] || '');
    if (!/^BRTS-[A-Z0-9-]{3,40}$/.test(actor)) {
        return res.status(400).json({ success: false, error: 'ACTOR_REQUIRED', message: 'X-FB-Actor (permanentBrtsId) is required.' });
    }
    try {
        const user: any = await User.findOne({ permanentBrtsId: actor });
        if (!user) {
            return res.status(409).json({ success: false, error: 'NOT_LINKED', message: 'Open BRTS AI once to connect your school account, then try again.' });
        }
        if (user.status !== 'active') return res.status(403).json({ success: false, error: 'ACCOUNT_INACTIVE', message: 'This BRTS account is not active.' });
        req.user = user;
        return next();
    } catch (err: any) {
        logger.error(`[serviceAuth] ${err.message}`);
        return res.status(500).json({ success: false, error: 'SERVER_ERROR' });
    }
};



export const adminMiddleware = (req: any, res: Response, next: NextFunction) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        return res.status(403).json({ success: false, error: 'Forbidden: Admin access required' });
    }
};
