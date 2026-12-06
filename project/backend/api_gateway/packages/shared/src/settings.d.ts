/**
 * Settings Service - Dynamic configuration management with encryption
 * Factory pattern to avoid circular dependencies
 */
export type SettingsCategory = 'ai' | 'payments' | 'auth' | 'storage' | 'email' | 'monitoring' | 'integrations' | 'feature-flags' | 'general';
export interface SettingDefinition {
    key: string;
    label: string;
    description: string;
    type: 'string' | 'password' | 'number' | 'boolean' | 'json';
    required: boolean;
    defaultValue?: string;
    validation?: {
        pattern?: string;
        min?: number;
        max?: number;
    };
    category: SettingsCategory;
    group: string;
}
export interface SettingValue {
    value: string;
    encrypted: boolean;
    description?: string;
    updatedAt: Date;
    updatedBy: string;
}
export interface SettingsGroup {
    [key: string]: SettingValue;
}
export interface SettingDocument {
    category: SettingsCategory;
    group: string;
    settings: SettingsGroup;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
}
export interface SettingModel {
    findOne(query: any): Promise<SettingDocument | null>;
    find(query: any): Promise<SettingDocument[]>;
    findOneAndUpdate(query: any, update: any, options: any): Promise<SettingDocument | null>;
}
export interface RedisClient {
    get(key: string): Promise<string | null>;
    setex(key: string, ttl: number, value: string): Promise<'OK'>;
    del(key: string): Promise<number>;
}
export declare const SETTING_DEFINITIONS: Array<{
    key: string;
    label: string;
    description: string;
    type: 'string' | 'password' | 'number' | 'boolean' | 'json';
    required: boolean;
    defaultValue?: string;
    validation?: {
        pattern?: string;
        min?: number;
        max?: number;
    };
    category: SettingsCategory;
    group: string;
}>;
export interface SettingsServiceDependencies {
    settingModel: SettingModel;
    redis: RedisClient;
}
export declare class SettingsService {
    private settingModel;
    private redis;
    private cache;
    private subscribers;
    constructor(settingModel: SettingModel, redis: RedisClient);
    static create(deps: SettingsServiceDependencies): SettingsService;
    private getCacheKey;
    getSettings(category: SettingsCategory, group: string): Promise<Record<string, string>>;
    getSetting(category: SettingsCategory, group: string, key: string): Promise<string | undefined>;
    getAllByCategory(category: SettingsCategory): Promise<Record<string, Record<string, string>>>;
    setSetting(category: SettingsCategory, group: string, key: string, value: string, userId: string, encrypted?: boolean, description?: string): Promise<void>;
    deleteSetting(category: SettingsCategory, group: string, key: string): Promise<void>;
    bulkUpdate(category: SettingsCategory, group: string, settings: Record<string, {
        value: string;
        encrypted?: boolean;
        description?: string;
    }>, userId: string): Promise<void>;
    private invalidateCache;
    subscribe(category: SettingsCategory, group: string, callback: () => void): () => void;
    private notifySubscribers;
    getDefinitions(): {
        key: string;
        label: string;
        description: string;
        type: "string" | "password" | "number" | "boolean" | "json";
        required: boolean;
        defaultValue?: string;
        validation?: {
            pattern?: string;
            min?: number;
            max?: number;
        };
        category: SettingsCategory;
        group: string;
    }[];
    getDefinitionsByCategory(category: SettingsCategory): {
        key: string;
        label: string;
        description: string;
        type: "string" | "password" | "number" | "boolean" | "json";
        required: boolean;
        defaultValue?: string;
        validation?: {
            pattern?: string;
            min?: number;
            max?: number;
        };
        category: SettingsCategory;
        group: string;
    }[];
    getCategories(): SettingsCategory[];
}
export declare function createSettingsService(deps: SettingsServiceDependencies): SettingsService;
export declare function getAIProviderKeys(service: SettingsService): Promise<Record<string, string>>;
export declare function getPaymentKeys(service: SettingsService): Promise<{
    razorpay: Record<string, string>;
    stripe: Record<string, string>;
}>;
export declare function getAuthKeys(service: SettingsService): Promise<Record<string, string>>;
export declare function getIntegrationKeys(service: SettingsService): Promise<Record<string, string>>;
//# sourceMappingURL=settings.d.ts.map