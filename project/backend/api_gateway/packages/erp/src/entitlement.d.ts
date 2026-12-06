export interface EntitlementCheckResult {
    hasAccess: boolean;
    schoolId?: string;
    erpSchoolId?: string;
    isPremium: boolean;
    premiumExpiresAt?: Date;
    reason?: string;
}
export interface EntitlementContext {
    schoolId: string;
    erpSchoolId: string;
    isPremium: boolean;
    premiumExpiresAt?: Date;
}
/**
 * Check if a school has premium entitlement
 * Used as middleware to gate premium features
 */
export declare function checkSchoolPremiumEntitlement(erpSchoolId: string): Promise<EntitlementCheckResult>;
/**
 * Get user's ERP school ID from their profile
 */
export declare function getUserErpSchoolId(userId: string): Promise<string | null>;
/**
 * tRPC Middleware for Premium Entitlement
 * Usage: .use(requireSchoolPremium())
 */
export declare function requireSchoolPremium(): (opts: {
    ctx: {
        user: {
            id: string;
            erpSchoolId?: string;
            erpRole?: string;
            role: string;
        };
    };
    next: (opts: {
        ctx: any;
    }) => Promise<any>;
}) => Promise<any>;
/**
 * Middleware for Teacher-specific premium features
 * Teachers need both school premium AND teacher role
 */
export declare function requireTeacherPremium(): (opts: {
    ctx: {
        user: {
            id: string;
            erpSchoolId?: string;
            erpRole?: string;
            role: string;
        };
    };
    next: (opts: {
        ctx: any;
    }) => Promise<any>;
}) => Promise<any>;
/**
 * Middleware for Parent premium features
 * Parents need school premium AND parent role with linked students
 */
export declare function requireParentPremium(): (opts: {
    ctx: {
        user: {
            id: string;
            erpSchoolId?: string;
            erpRole?: string;
            role: string;
        };
    };
    next: (opts: {
        ctx: any;
    }) => Promise<any>;
}) => Promise<any>;
/**
 * Check if user can access a specific premium feature
 * Some features may have additional requirements
 */
export declare function checkFeatureEntitlement(userId: string, feature: 'CLASS_TEST' | 'QUIZ_BATTLE' | 'ADAPTIVE_EXAM' | 'AI_HOMEWORK_CHECK' | 'MARKETING_OS' | 'BUILDER_OS' | 'ANALYTICS' | 'PARENT_PORTAL'): Promise<{
    allowed: boolean;
    reason?: string;
}>;
declare const _default: {
    checkSchoolPremiumEntitlement: typeof checkSchoolPremiumEntitlement;
    getUserErpSchoolId: typeof getUserErpSchoolId;
    requireSchoolPremium: typeof requireSchoolPremium;
    requireTeacherPremium: typeof requireTeacherPremium;
    requireParentPremium: typeof requireParentPremium;
    checkFeatureEntitlement: typeof checkFeatureEntitlement;
};
export default _default;
//# sourceMappingURL=entitlement.d.ts.map