"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectPersona = detectPersona;
exports.autoDetectPersona = autoDetectPersona;
exports.getDefaultPersona = getDefaultPersona;
exports.updateUserPersona = updateUserPersona;
exports.getPersonaUIConfig = getPersonaUIConfig;
exports.getPersonaLanguageConfig = getPersonaLanguageConfig;
exports.adaptContentForPersona = adaptContentForPersona;
exports.getPersonaAllowedFeatures = getPersonaAllowedFeatures;
const postgres_1 = require("@future-os/db/postgres");
/**
 * Detect persona based on user data
 */
async function detectPersona(userId) {
    const user = await postgres_1.prisma.user.findUnique({
        where: { id: userId },
        select: {
            id: true,
            age: true,
            persona: true,
            complexity: true,
            language: true,
            role: true,
            onboardingStatus: true,
        },
    });
    if (!user) {
        return getDefaultPersona();
    }
    // If user has explicit persona set, use it
    if (user.persona && user.complexity && user.language) {
        return {
            persona: user.persona,
            complexity: user.complexity,
            language: user.language,
            age: user.age || undefined,
            role: user.role,
        };
    }
    // Auto-detect based on age and role
    return autoDetectPersona(user.age, user.role);
}
/**
 * Auto-detect persona from age and role
 */
function autoDetectPersona(age, role) {
    // Role-based detection
    if (role === 'FOUNDER' || role === 'DEVELOPER') {
        return {
            persona: 'EXPERT',
            complexity: 'DEEP',
            language: 'EN',
        };
    }
    if (role === 'TEACHER') {
        return {
            persona: 'ADULT',
            complexity: 'STANDARD',
            language: 'EN',
        };
    }
    if (role === 'PARENT') {
        return {
            persona: 'ADULT',
            complexity: 'STANDARD',
            language: 'EN',
        };
    }
    // Age-based detection
    if (age !== null && age !== undefined) {
        if (age <= 12) {
            return {
                persona: 'CHILD',
                complexity: 'SIMPLE',
                language: 'EN',
            };
        }
        if (age >= 13 && age <= 22) {
            return {
                persona: 'STUDENT',
                complexity: 'STANDARD',
                language: 'EN',
            };
        }
        if (age >= 23 && age <= 60) {
            return {
                persona: 'ADULT',
                complexity: 'STANDARD',
                language: 'EN',
            };
        }
        if (age > 60) {
            return {
                persona: 'SENIOR',
                complexity: 'SIMPLE',
                language: 'EN',
            };
        }
    }
    return getDefaultPersona();
}
/**
 * Get default persona
 */
function getDefaultPersona() {
    return {
        persona: 'STUDENT',
        complexity: 'STANDARD',
        language: 'EN',
    };
}
/**
 * Update user persona
 */
async function updateUserPersona(userId, data) {
    await postgres_1.prisma.user.update({
        where: { id: userId },
        data: {
            persona: data.persona,
            complexity: data.complexity,
            language: data.language,
        },
    });
}
/**
 * Get persona-specific UI configuration
 */
function getPersonaUIConfig(persona) {
    switch (persona) {
        case 'CHILD':
            return {
                fontSize: 'lg',
                spacing: 'comfortable',
                animations: 'rich',
                colorScheme: 'vibrant',
                density: 'low',
                guidance: 'guided',
            };
        case 'STUDENT':
            return {
                fontSize: 'base',
                spacing: 'normal',
                animations: 'normal',
                colorScheme: 'vibrant',
                density: 'medium',
                guidance: 'assisted',
            };
        case 'ADULT':
            return {
                fontSize: 'base',
                spacing: 'normal',
                animations: 'normal',
                colorScheme: 'professional',
                density: 'medium',
                guidance: 'assisted',
            };
        case 'SENIOR':
            return {
                fontSize: 'xl',
                spacing: 'comfortable',
                animations: 'minimal',
                colorScheme: 'high-contrast',
                density: 'low',
                guidance: 'guided',
            };
        case 'EXPERT':
            return {
                fontSize: 'sm',
                spacing: 'compact',
                animations: 'minimal',
                colorScheme: 'professional',
                density: 'high',
                guidance: 'independent',
            };
        default:
            return {
                fontSize: 'base',
                spacing: 'normal',
                animations: 'normal',
                colorScheme: 'professional',
                density: 'medium',
                guidance: 'assisted',
            };
    }
}
/**
 * Get persona-specific language configuration
 */
function getPersonaLanguageConfig(language) {
    const configs = {
        EN: { locale: 'en-IN', dateFormat: 'DD MMM YYYY', numberFormat: 'en-IN', rtl: false },
        HI: { locale: 'hi-IN', dateFormat: 'DD MMMM YYYY', numberFormat: 'hi-IN', rtl: false },
        GU: { locale: 'gu-IN', dateFormat: 'DD MMMM YYYY', numberFormat: 'gu-IN', rtl: false },
        MR: { locale: 'mr-IN', dateFormat: 'DD MMMM YYYY', numberFormat: 'mr-IN', rtl: false },
        BN: { locale: 'bn-IN', dateFormat: 'DD MMMM YYYY', numberFormat: 'bn-IN', rtl: false },
        TA: { locale: 'ta-IN', dateFormat: 'DD MMMM YYYY', numberFormat: 'ta-IN', rtl: false },
        TE: { locale: 'te-IN', dateFormat: 'DD MMMM YYYY', numberFormat: 'te-IN', rtl: false },
    };
    return configs[language] || configs.EN;
}
/**
 * Adapt content complexity for persona
 */
function adaptContentForPersona(content, persona, complexity) {
    // This would use an LLM to adapt the content
    // For now, return as-is with metadata
    return content;
}
/**
 * Get allowed features for persona
 */
function getPersonaAllowedFeatures(persona) {
    const baseFeatures = ['chat', 'notes', 'search'];
    switch (persona) {
        case 'CHILD':
            return [...baseFeatures, 'study_materials', 'quiz_battle_practice', 'flashcards'];
        case 'STUDENT':
            return [
                ...baseFeatures,
                'study_materials',
                'quiz_battle',
                'exams',
                'roadmap',
                'tasks',
                'flashcards',
                'spaced_repetition',
                'analytics',
            ];
        case 'ADULT':
            return [
                ...baseFeatures,
                'study_materials',
                'builder',
                'marketing',
                'analytics',
                'quiz_battle',
                'exams',
            ];
        case 'SENIOR':
            return [...baseFeatures, 'study_materials', 'flashcards', 'quiz_battle_practice'];
        case 'EXPERT':
            return [
                ...baseFeatures,
                'builder',
                'marketing',
                'analytics',
                'api_access',
                'webhooks',
                'advanced_settings',
            ];
        default:
            return baseFeatures;
    }
}
exports.default = {
    detectPersona,
    autoDetectPersona,
    getDefaultPersona,
    updateUserPersona,
    getPersonaUIConfig,
    getPersonaLanguageConfig,
    adaptContentForPersona,
    getPersonaAllowedFeatures,
};
//# sourceMappingURL=persona.js.map