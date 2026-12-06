import { UserModel } from '@future-os/db/mongo';
import { logger } from '@future-os/shared/logger';

export type Persona = 'CHILD' | 'STUDENT' | 'ADULT' | 'SENIOR' | 'EXPERT';
export type Complexity = 'SIMPLE' | 'STANDARD' | 'DEEP' | 'EXPERT';
export type Language = 'EN' | 'HI' | 'GU' | 'MR' | 'BN' | 'TA' | 'TE';

export interface PersonaProfile {
  persona: Persona;
  complexity: Complexity;
  language: Language;
  age?: number;
  role?: string;
}

/**
 * Detect persona based on user data
 */
export async function detectPersona(userId: string): Promise<PersonaProfile> {
  const user = await UserModel.findById(userId).select('age persona complexity language role onboardingStatus').lean();

  if (!user) {
    return getDefaultPersona();
  }

  // If user has explicit persona set, use it
  if (user.persona && user.complexity && user.language) {
    return {
      persona: user.persona as Persona,
      complexity: user.complexity as Complexity,
      language: user.language as Language,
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
export function autoDetectPersona(age?: number | null, role?: string | null): PersonaProfile {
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
export function getDefaultPersona(): PersonaProfile {
  return {
    persona: 'STUDENT',
    complexity: 'STANDARD',
    language: 'EN',
  };
}

/**
 * Update user persona
 */
export async function updateUserPersona(
  userId: string,
  data: Partial<PersonaProfile>
): Promise<void> {
  await UserModel.findByIdAndUpdate(userId, {
    persona: data.persona,
    complexity: data.complexity,
    language: data.language,
  });
}

/**
 * Get persona-specific UI configuration
 */
export function getPersonaUIConfig(persona: Persona): {
  fontSize: 'sm' | 'base' | 'lg' | 'xl';
  spacing: 'compact' | 'normal' | 'comfortable';
  animations: 'minimal' | 'normal' | 'rich';
  colorScheme: 'vibrant' | 'professional' | 'high-contrast' | 'calm';
  density: 'high' | 'medium' | 'low';
  guidance: 'guided' | 'assisted' | 'independent' | 'expert';
} {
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
export function getPersonaLanguageConfig(language: string): {
  locale: string;
  dateFormat: string;
  numberFormat: string;
  rtl: boolean;
} {
  const configs: Record<string, { locale: string; dateFormat: string; numberFormat: string; rtl: boolean }> = {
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
export function adaptContentForPersona(
  content: string,
  persona: Persona,
  complexity: Complexity
): string {
  // This would use an LLM to adapt the content
  // For now, return as-is with metadata
  return content;
}

/**
 * Get allowed features for persona
 */
export function getPersonaAllowedFeatures(persona: Persona): string[] {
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

export default {
  detectPersona,
  autoDetectPersona,
  getDefaultPersona,
  updateUserPersona,
  getPersonaUIConfig,
  getPersonaLanguageConfig,
  adaptContentForPersona,
  getPersonaAllowedFeatures,
};