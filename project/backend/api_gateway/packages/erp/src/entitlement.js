"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkSchoolPremiumEntitlement = checkSchoolPremiumEntitlement;
exports.getUserErpSchoolId = getUserErpSchoolId;
exports.requireSchoolPremium = requireSchoolPremium;
exports.requireTeacherPremium = requireTeacherPremium;
exports.requireParentPremium = requireParentPremium;
exports.checkFeatureEntitlement = checkFeatureEntitlement;
const server_1 = require("@trpc/server");
const postgres_1 = require("@future-os/db/postgres");
const mongo_1 = require("@future-os/db/mongo");
const logger_1 = require("@future-os/shared/logger");
/**
 * Check if a school has premium entitlement
 * Used as middleware to gate premium features
 */
async function checkSchoolPremiumEntitlement(erpSchoolId) {
    try {
        const schoolMapping = await mongo_1.SchoolMapping.findOne({
            erpSchoolId,
            deletedAt: null
        });
        if (!schoolMapping) {
            return {
                hasAccess: false,
                erpSchoolId,
                isPremium: false,
                reason: 'School not found in BRTS mapping',
            };
        }
        const isPremium = schoolMapping.isPremium === true;
        const premiumExpired = schoolMapping.premiumExpiresAt
            && new Date() > schoolMapping.premiumExpiresAt;
        if (!isPremium) {
            return {
                hasAccess: false,
                schoolId: schoolMapping.brtsSchoolId,
                erpSchoolId: schoolMapping.erpSchoolId,
                isPremium: false,
                reason: 'School does not have premium subscription',
            };
        }
        if (premiumExpired) {
            // Auto-update sync status
            await mongo_1.SchoolMapping.findOneAndUpdate({ erpSchoolId }, { syncStatus: 'PAUSED' });
            return {
                hasAccess: false,
                schoolId: schoolMapping.brtsSchoolId,
                erpSchoolId: schoolMapping.erpSchoolId,
                isPremium: false,
                premiumExpiresAt: schoolMapping.premiumExpiresAt,
                reason: `Premium subscription expired on ${schoolMapping.premiumExpiresAt?.toISOString().split('T')[0]}`,
            };
        }
        return {
            hasAccess: true,
            schoolId: schoolMapping.brtsSchoolId,
            erpSchoolId: schoolMapping.erpSchoolId,
            isPremium: true,
            premiumExpiresAt: schoolMapping.premiumExpiresAt,
        };
    }
    catch (error) {
        logger_1.logger.error({ err: error, erpSchoolId }, 'Entitlement check failed');
        return {
            hasAccess: false,
            erpSchoolId,
            isPremium: false,
            reason: 'Entitlement check failed due to system error',
        };
    }
}
/**
 * Get user's ERP school ID from their profile
 */
async function getUserErpSchoolId(userId) {
    try {
        const user = await postgres_1.prisma.user.findUnique({
            where: { id: userId },
            select: { erpSchoolId: true, erpRole: true, permanentBrtsId: true },
        });
        if (!user?.erpSchoolId) {
            return null;
        }
        // Verify school mapping exists and is active
        const schoolMapping = await mongo_1.SchoolMapping.findOne({
            erpSchoolId: user.erpSchoolId,
            deletedAt: null,
        });
        if (!schoolMapping || schoolMapping.syncStatus !== 'ACTIVE') {
            return null;
        }
        return user.erpSchoolId;
    }
    catch (error) {
        logger_1.logger.error({ err: error, userId }, 'Failed to get user ERP school ID');
        return null;
    }
}
/**
 * Core entitlement check logic - reusable by all middlewares
 */
async function checkEntitlementForUser(user) {
    // Admins and system users bypass entitlement checks
    if (user.role === 'ADMIN' || user.role === 'FOUNDER' || user.role === 'DEVELOPER') {
        return {
            schoolId: 'system',
            erpSchoolId: 'system',
            isPremium: true,
            premiumExpiresAt: undefined,
        };
    }
    // Users without ERP connection cannot access premium features
    if (!user.erpSchoolId) {
        throw new server_1.TRPCError({
            code: 'FORBIDDEN',
            message: 'No ERP school connection found. Please connect your school account.',
        });
    }
    // Check entitlement
    const entitlement = await checkSchoolPremiumEntitlement(user.erpSchoolId);
    if (!entitlement.hasAccess) {
        throw new server_1.TRPCError({
            code: 'FORBIDDEN',
            message: entitlement.reason || 'School premium subscription required for this feature',
            cause: {
                erpSchoolId: entitlement.erpSchoolId,
                isPremium: entitlement.isPremium,
                premiumExpiresAt: entitlement.premiumExpiresAt,
            },
        });
    }
    return {
        schoolId: entitlement.schoolId,
        erpSchoolId: entitlement.erpSchoolId,
        isPremium: entitlement.isPremium,
        premiumExpiresAt: entitlement.premiumExpiresAt,
    };
}
/**
 * tRPC Middleware for Premium Entitlement
 * Usage: .use(requireSchoolPremium())
 */
function requireSchoolPremium() {
    return async (opts) => {
        const { ctx, next } = opts;
        const entitlement = await checkEntitlementForUser(ctx.user);
        // Add entitlement info to context for downstream use
        return next({
            ctx: {
                ...ctx,
                entitlement,
            },
        });
    };
}
/**
 * Middleware for Teacher-specific premium features
 * Teachers need both school premium AND teacher role
 */
function requireTeacherPremium() {
    return async (opts) => {
        const { ctx, next } = opts;
        // Check school premium first
        const entitlement = await checkEntitlementForUser(ctx.user);
        // Then verify teacher role
        if (ctx.user.erpRole !== 'TEACHER' && ctx.user.role !== 'TEACHER') {
            throw new server_1.TRPCError({
                code: 'FORBIDDEN',
                message: 'Teacher role required for this feature',
            });
        }
        return next({
            ctx: {
                ...ctx,
                entitlement,
            },
        });
    };
}
/**
 * Middleware for Parent premium features
 * Parents need school premium AND parent role with linked students
 */
function requireParentPremium() {
    return async (opts) => {
        const { ctx, next } = opts;
        // Check school premium first
        const entitlement = await checkEntitlementForUser(ctx.user);
        // Then verify parent role
        if (ctx.user.erpRole !== 'PARENT' && ctx.user.role !== 'PARENT') {
            throw new server_1.TRPCError({
                code: 'FORBIDDEN',
                message: 'Parent role required for this feature',
            });
        }
        // Verify linked students exist
        const user = await postgres_1.prisma.user.findUnique({
            where: { id: ctx.user.id },
            select: { linkedStudents: true },
        });
        if (!user?.linkedStudents?.length) {
            throw new server_1.TRPCError({
                code: 'FORBIDDEN',
                message: 'No linked students found. Please link your children first.',
            });
        }
        return next({
            ctx: {
                ...ctx,
                entitlement,
            },
        });
    };
}
/**
 * Check if user can access a specific premium feature
 * Some features may have additional requirements
 */
async function checkFeatureEntitlement(userId, feature) {
    try {
        const user = await postgres_1.prisma.user.findUnique({
            where: { id: userId },
            select: {
                erpSchoolId: true,
                erpRole: true,
                role: true,
                subscriptionTier: true,
            },
        });
        if (!user) {
            return { allowed: false, reason: 'User not found' };
        }
        // Check school premium first
        if (!user.erpSchoolId) {
            return { allowed: false, reason: 'No ERP school connection' };
        }
        const entitlement = await checkSchoolPremiumEntitlement(user.erpSchoolId);
        if (!entitlement.hasAccess) {
            return { allowed: false, reason: entitlement.reason };
        }
        // Feature-specific role checks
        const role = user.erpRole || user.role;
        switch (feature) {
            case 'CLASS_TEST':
            case 'ADAPTIVE_EXAM':
            case 'AI_HOMEWORK_CHECK':
                if (role !== 'TEACHER' && role !== 'ADMIN') {
                    return { allowed: false, reason: 'Teacher or Admin role required' };
                }
                break;
            case 'QUIZ_BATTLE':
                if (role !== 'TEACHER' && role !== 'STUDENT' && role !== 'ADMIN') {
                    return { allowed: false, reason: 'Teacher, Student, or Admin role required' };
                }
                break;
            case 'MARKETING_OS':
            case 'BUILDER_OS':
                if (role !== 'FOUNDER' && role !== 'DEVELOPER' && role !== 'ADMIN') {
                    return { allowed: false, reason: 'Founder, Developer, or Admin role required' };
                }
                break;
            case 'ANALYTICS':
                if (role !== 'TEACHER' && role !== 'ADMIN' && role !== 'FOUNDER' && role !== 'DEVELOPER') {
                    return { allowed: false, reason: 'Teacher, Admin, or Business role required' };
                }
                break;
            case 'PARENT_PORTAL':
                if (role !== 'PARENT' && role !== 'ADMIN') {
                    return { allowed: false, reason: 'Parent or Admin role required' };
                }
                // Check linked students
                const userDoc = await postgres_1.prisma.user.findUnique({
                    where: { id: userId },
                    select: { linkedStudents: true },
                });
                if (!userDoc?.linkedStudents?.length) {
                    return { allowed: false, reason: 'No linked students found' };
                }
                break;
        }
        return { allowed: true };
    }
    catch (error) {
        logger_1.logger.error({ err: error, userId, feature }, 'Feature entitlement check failed');
        return { allowed: false, reason: 'Entitlement check failed' };
    }
}
exports.default = {
    checkSchoolPremiumEntitlement,
    getUserErpSchoolId,
    requireSchoolPremium,
    requireTeacherPremium,
    requireParentPremium,
    checkFeatureEntitlement,
};
//# sourceMappingURL=entitlement.js.map