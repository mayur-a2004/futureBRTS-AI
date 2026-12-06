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
export declare function detectPersona(userId: string): Promise<PersonaProfile>;
/**
 * Auto-detect persona from age and role
 */
export declare function autoDetectPersona(age?: number | null, role?: string | null): PersonaProfile;
/**
 * Get default persona
 */
export declare function getDefaultPersona(): PersonaProfile;
/**
 * Update user persona
 */
export declare function updateUserPersona(userId: string, data: Partial<PersonaProfile>): Promise<void>;
/**
 * Get persona-specific UI configuration
 */
export declare function getPersonaUIConfig(persona: Persona): {
    fontSize: 'sm' | 'base' | 'lg' | 'xl';
    spacing: 'compact' | 'normal' | 'comfortable';
    animations: 'minimal' | 'normal' | 'rich';
    colorScheme: 'vibrant' | 'professional' | 'high-contrast' | 'calm';
    density: 'high' | 'medium' | 'low';
    guidance: 'guided' | 'assisted' | 'independent' | 'expert';
};
/**
 * Get persona-specific language configuration
 */
export declare function getPersonaLanguageConfig(language: string): {
    locale: string;
    dateFormat: string;
    numberFormat: string;
    rtl: boolean;
};
/**
 * Adapt content complexity for persona
 */
export declare function adaptContentForPersona(content: string, persona: Persona, complexity: Complexity): string;
/**
 * Get allowed features for persona
 */
export declare function getPersonaAllowedFeatures(persona: Persona): string[];
declare const _default: {
    detectPersona: typeof detectPersona;
    autoDetectPersona: typeof autoDetectPersona;
    getDefaultPersona: typeof getDefaultPersona;
    updateUserPersona: typeof updateUserPersona;
    getPersonaUIConfig: typeof getPersonaUIConfig;
    getPersonaLanguageConfig: typeof getPersonaLanguageConfig;
    adaptContentForPersona: typeof adaptContentForPersona;
    getPersonaAllowedFeatures: typeof getPersonaAllowedFeatures;
};
export default _default;
//# sourceMappingURL=persona.d.ts.map