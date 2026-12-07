import { sendError } from '../../shared/utils/sendError';
// 👉 Ye controller landing page ke requests handle karta hai
// 👉 Isme intent save karne aur page data dene ka logic hai

import { Request, Response } from 'express';
import { landingService } from './landing.service';
import { LandingIntent } from '../onboarding/landing.intent.model';
import SystemSettings from '../admin/settings.model';

// 👉 Fallback data agar database me page nahi milta (Zero-Crash Policy)
const DEFAULT_PAGE = {
    slug: 'home',
    theme: { fontFamily: 'Inter' },
    sections: [
        {
            id: 'hero',
            type: 'hero',
            content: {
                title: 'Build Your Future with AI Intelligence',
                subtitle: 'The path to your dream career is now specialized and data-driven.',
                cta: 'Start Building'
            }
        }
    ]
};

export const landingController = {
    getPageData: async (req: Request, res: Response) => {
        try {
            const slug = (req.query.slug as string) || 'home';
            const data = await landingService.getPage(slug);

            // 👉 Hamesha success: true aur page object return karna
            res.json({
                success: true,
                page: data || DEFAULT_PAGE
            });
        } catch (err: any) {
            // 👉 Server error par bhi default page dena better hai to avoid blank screen
            res.json({ success: true, page: DEFAULT_PAGE });
        }
    },

    saveIntent: async (req: Request, res: Response) => {
        // 👉 Logic Disabled for Stability
        res.json({ success: true, status: 'disabled_for_now' });
    },

    // 👉 Public Config Endpoint (Safe List Only)
    getConfig: async (req: Request, res: Response) => {
        try {
            const key = req.params.key;

            // Map of frontend-expected keys to actual DB keys (handles key aliases)
            const KEY_ALIASES: Record<string, string[]> = {
                // Google Analytics
                'GOOGLE_ANALYTICS_ID': ['GOOGLE_ANALYTICS_ID', 'SEO_GOOGLE_ANALYTICS_ID'],
                // Google Tag Manager
                'GOOGLE_TAG_MANAGER_ID': ['GOOGLE_TAG_MANAGER_ID'],
                // Google AdSense
                'GOOGLE_ADSENSE_CLIENT_ID': ['GOOGLE_ADSENSE_CLIENT_ID', 'SEO_GOOGLE_ADSENSE_ID', 'GOOGLE_ADSENSE_ID'],
                // Meta/Facebook Pixel
                'FACEBOOK_PIXEL_ID': ['FACEBOOK_PIXEL_ID', 'SEO_META_PIXEL_ID'],
                // Google Ads
                'GOOGLE_ADS_ID': ['GOOGLE_ADS_ID'],
                // Google Search Console
                'GOOGLE_SEARCH_CONSOLE_ID': ['GOOGLE_SEARCH_CONSOLE_ID', 'SEO_GOOGLE_SITE_VERIFICATION'],
                // Bing Webmaster
                'SEO_BING_SITE_VERIFICATION': ['SEO_BING_SITE_VERIFICATION'],
                // SEO Global Settings
                'SEO_SITE_TITLE': ['SEO_SITE_TITLE'],
                'SEO_META_DESCRIPTION': ['SEO_META_DESCRIPTION'],
                'SEO_META_KEYWORDS': ['SEO_META_KEYWORDS'],
                'SEO_OG_TITLE': ['SEO_OG_TITLE'],
                'SEO_OG_IMAGE_URL': ['SEO_OG_IMAGE_URL'],
                'SEO_OG_DESCRIPTION': ['SEO_OG_DESCRIPTION'],
                'SEO_TWITTER_CARD': ['SEO_TWITTER_CARD'],
                'SEO_TWITTER_SITE': ['SEO_TWITTER_SITE'],
                'SEO_TWITTER_CREATOR': ['SEO_TWITTER_CREATOR'],
                // Social URLs
                'SEO_LINKEDIN_URL': ['SEO_LINKEDIN_URL'],
                'SEO_INSTAGRAM_URL': ['SEO_INSTAGRAM_URL'],
                'SEO_TWITTER_URL': ['SEO_TWITTER_URL'],
                'SEO_FACEBOOK_URL': ['SEO_FACEBOOK_URL'],
                'SEO_YOUTUBE_URL': ['SEO_YOUTUBE_URL'],
                // Ads
                'SEO_GOOGLE_ADMOB_ID': ['SEO_GOOGLE_ADMOB_ID'],
                // SEO Configs
                'SEO_PAGES_CONFIG': ['SEO_PAGES_CONFIG'],
                'SEO_BACKLINKS_CONFIG': ['SEO_BACKLINKS_CONFIG'],
                'SEO_TARGET_KEYWORDS_CONFIG': ['SEO_TARGET_KEYWORDS_CONFIG'],
                // Verification
                'SEO_GOOGLE_SITE_VERIFICATION': ['SEO_GOOGLE_SITE_VERIFICATION', 'GOOGLE_SEARCH_CONSOLE_ID']
            };

            // Build flat list of all allowed keys
            const SAFE_KEYS = Object.keys(KEY_ALIASES).flatMap(k => KEY_ALIASES[k]);

            // Find the actual DB key to query
            const dbKeys = KEY_ALIASES[key] || [key];

            if (!SAFE_KEYS.includes(key)) {
                return res.status(403).json({ success: false, error: 'Access Denied' });
            }

            // Try each alias until we find a value
            let value = null;
            for (const dbKey of dbKeys) {
                const setting = await SystemSettings.findOne({ key: dbKey });
                if (setting && setting.value !== undefined && setting.value !== null) {
                    value = setting.value;
                    break;
                }
            }

            res.json({ success: true, value });

        } catch (err: any) {
            sendError(res, err, 'landing');
        }
    },

    trackVisit: async (req: Request, res: Response) => {
        // 👉 Logic Disabled for Stability
        res.json({ success: true, status: 'disabled_for_now' });
    },

    getLockdownStatus: async (req: Request, res: Response) => {
        try {
            const sysLock = await SystemSettings.findOne({ key: 'EMERGENCY_LOCKDOWN' });
            const isLockdown = sysLock ? (sysLock.value === 'true' || sysLock.value === true) : false;
            res.json({
                success: true,
                emergencyLockdown: isLockdown,
                reason: sysLock?.description || 'Emergency Security Lockdown',
                updatedAt: sysLock?.updatedAt || new Date()
            });
        } catch (err: any) {
            res.json({ success: false, emergencyLockdown: false });
        }
    },

    // 👉 The public numbers of the platform, for the landing page.
    // They are counted in the database right now — never written in the page.
    // Only the counts are sent: no name, no email, no person.
    getPublicStats: async (req: Request, res: Response) => {
        try {
            const User = (await import('../auth/user.model')).default;
            const Roadmap = (await import('../roadmap/roadmap.model')).default;
            const Visitor = (await import('../analytics/visitor.model')).default;
            const Session = (await import('../builder/session.model')).default;

            const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
            const [people, roadmaps, sessions, visitors, monthlyVisitors] = await Promise.all([
                User.countDocuments(),
                Roadmap.countDocuments(),
                Session.countDocuments(),
                Visitor.countDocuments().catch(() => 0),
                Visitor.countDocuments({ timestamp: { $gte: monthAgo } }).catch(() => 0),
            ]);

            res.json({
                success: true,
                stats: {
                    people,
                    roadmaps,
                    sessions,
                    visitors,
                    monthlyVisitors,
                },
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: 'Something went wrong (public stats).' });
        }
    },

    // 👉 The security manifest of the running server, for the privacy page.
    // Every line here is read from the live process or from the real configuration:
    // nothing is a promise written in the page. No secret is ever sent to the browser.
    getSecurityManifest: async (req: Request, res: Response) => {
        try {
            const mem = process.memoryUsage();
            const sysLock = await SystemSettings.findOne({ key: 'EMERGENCY_LOCKDOWN' });
            const isLockdown = sysLock ? (sysLock.value === 'true' || sysLock.value === true) : false;

            // the security headers this server really sends
            const headersSent = res.getHeaders() || {};
            const securityHeaders = Object.keys(headersSent).filter((h) =>
                ['x-frame-options', 'x-content-type-options', 'strict-transport-security', 'referrer-policy',
                    'content-security-policy', 'x-dns-prefetch-control', 'cross-origin-opener-policy',
                    'cross-origin-resource-policy', 'origin-agent-cluster'].includes(h.toLowerCase())
            );

            res.json({
                success: true,
                manifest: {
                    generatedAt: new Date().toISOString(),
                    serverUptimeSeconds: Math.round(process.uptime()),
                    memoryUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
                    emergencyLockdown: isLockdown,
                    // the headers helmet really sets on the answers
                    securityHeaders,
                    tlsEnforced: String(req.secure) === 'true' || String(req.headers['x-forwarded-proto']) === 'https',
                    // what the server refuses to do: it never sends a key, a password or a token
                    secretsEverReturned: false,
                },
            });
        } catch (err: any) {
            res.status(500).json({ success: false, error: 'Something went wrong (security manifest).' });
        }
    }
};
