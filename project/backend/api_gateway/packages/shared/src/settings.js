"use strict";
/**
 * Settings Service - Dynamic configuration management with encryption
 * Factory pattern to avoid circular dependencies
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsService = exports.SETTING_DEFINITIONS = void 0;
exports.createSettingsService = createSettingsService;
exports.getAIProviderKeys = getAIProviderKeys;
exports.getPaymentKeys = getPaymentKeys;
exports.getAuthKeys = getAuthKeys;
exports.getIntegrationKeys = getIntegrationKeys;
const logger_1 = require("./logger");
const crypto_1 = require("crypto");
// Encryption
const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const SALT_LENGTH = 16;
const TAG_LENGTH = 16;
const CACHE_PREFIX = 'settings:';
const CACHE_TTL = 300; // 5 minutes
const MASTER_KEY = process.env.SETTINGS_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY || 'default-master-key-change-in-production';
function deriveKey(password, salt) {
    return (0, crypto_1.scryptSync)(password, salt, KEY_LENGTH);
}
function encrypt(plaintext, masterKey = MASTER_KEY) {
    const iv = (0, crypto_1.randomBytes)(IV_LENGTH);
    const salt = (0, crypto_1.randomBytes)(SALT_LENGTH);
    const key = deriveKey(masterKey, salt);
    const cipher = (0, crypto_1.createCipheriv)(ENCRYPTION_ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const combined = Buffer.concat([salt, iv, tag, encrypted]);
    return {
        encrypted: combined.toString('base64'),
        iv: iv.toString('base64'),
        tag: tag.toString('base64'),
    };
}
function decrypt(encryptedData, masterKey = MASTER_KEY) {
    try {
        const combined = Buffer.from(encryptedData, 'base64');
        const salt = combined.subarray(0, SALT_LENGTH);
        const iv = combined.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
        const tag = combined.subarray(SALT_LENGTH + IV_LENGTH, SALT_LENGTH + IV_LENGTH + TAG_LENGTH);
        const encrypted = combined.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH);
        const key = deriveKey(masterKey, salt);
        const decipher = (0, crypto_1.createDecipheriv)(ENCRYPTION_ALGORITHM, key, iv);
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
        return decrypted.toString('utf8');
    }
    catch (error) {
        logger_1.logger.error('Failed to decrypt setting', { error: error });
        throw new Error('Decryption failed - invalid key or corrupted data');
    }
}
// All setting definitions
exports.SETTING_DEFINITIONS = [
    // AI Providers
    { key: 'GOOGLE_AI_API_KEY', label: 'Google AI Studio API Key', description: 'Gemini models (Google AI Studio)', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'NVIDIA_API_KEY', label: 'NVIDIA NIM API Key', description: 'NVIDIA NIM free tier models', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'GROQ_API_KEY', label: 'Groq API Key', description: 'Fast inference with free tier', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'OPENROUTER_API_KEY', label: 'OpenRouter API Key', description: '300+ models via single API', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'HF_API_KEY', label: 'HuggingFace API Key', description: '100k+ models, 30k req/month free', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'OPENAI_API_KEY', label: 'OpenAI API Key', description: 'GPT models (paid)', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'ANTHROPIC_API_KEY', label: 'Anthropic API Key', description: 'Claude models (paid)', type: 'password', required: false, category: 'ai', group: 'providers' },
    { key: 'AI_MODE', label: 'AI Mode', description: 'Enable/disable AI features', type: 'boolean', required: true, defaultValue: 'true', category: 'ai', group: 'general' },
    { key: 'AI_TIMEOUT_MS', label: 'AI Request Timeout (ms)', description: 'Default timeout for AI requests', type: 'number', required: false, defaultValue: '60000', category: 'ai', group: 'general' },
    // Payments
    { key: 'RAZORPAY_KEY_ID', label: 'Razorpay Key ID', description: 'Razorpay public key', type: 'password', required: false, category: 'payments', group: 'razorpay' },
    { key: 'RAZORPAY_KEY_SECRET', label: 'Razorpay Key Secret', description: 'Razorpay secret key', type: 'password', required: false, category: 'payments', group: 'razorpay' },
    { key: 'RAZORPAY_WEBHOOK_SECRET', label: 'Razorpay Webhook Secret', description: 'Webhook verification secret', type: 'password', required: false, category: 'payments', group: 'razorpay' },
    { key: 'STRIPE_SECRET_KEY', label: 'Stripe Secret Key', description: 'Stripe secret API key', type: 'password', required: false, category: 'payments', group: 'stripe' },
    { key: 'STRIPE_PUBLISHABLE_KEY', label: 'Stripe Publishable Key', description: 'Stripe public key', type: 'string', required: false, category: 'payments', group: 'stripe' },
    { key: 'STRIPE_WEBHOOK_SECRET', label: 'Stripe Webhook Secret', description: 'Webhook verification secret', type: 'password', required: false, category: 'payments', group: 'stripe' },
    // Auth
    { key: 'JWT_ACCESS_SECRET', label: 'JWT Access Secret', description: 'Secret for access tokens (min 32 chars)', type: 'password', required: true, category: 'auth', group: 'jwt' },
    { key: 'JWT_REFRESH_SECRET', label: 'JWT Refresh Secret', description: 'Secret for refresh tokens (min 32 chars)', type: 'password', required: true, category: 'auth', group: 'jwt' },
    { key: 'JWT_ACCESS_EXPIRY', label: 'Access Token Expiry', description: 'e.g., 15m, 1h', type: 'string', required: false, defaultValue: '15m', category: 'auth', group: 'jwt' },
    { key: 'JWT_REFRESH_EXPIRY', label: 'Refresh Token Expiry', description: 'e.g., 7d, 30d', type: 'string', required: false, defaultValue: '7d', category: 'auth', group: 'jwt' },
    { key: 'GOOGLE_CLIENT_ID', label: 'Google OAuth Client ID', description: 'Google OAuth client ID', type: 'string', required: false, category: 'auth', group: 'oauth' },
    { key: 'GOOGLE_CLIENT_SECRET', label: 'Google OAuth Client Secret', description: 'Google OAuth secret', type: 'password', required: false, category: 'auth', group: 'oauth' },
    { key: 'GITHUB_CLIENT_ID', label: 'GitHub OAuth Client ID', description: 'GitHub OAuth client ID', type: 'string', required: false, category: 'auth', group: 'oauth' },
    { key: 'GITHUB_CLIENT_SECRET', label: 'GitHub OAuth Client Secret', description: 'GitHub OAuth secret', type: 'password', required: false, category: 'auth', group: 'oauth' },
    // Storage
    { key: 'S3_ENDPOINT', label: 'S3 Endpoint', description: 'S3/MinIO/R2 endpoint URL', type: 'string', required: false, category: 'storage', group: 's3' },
    { key: 'S3_REGION', label: 'S3 Region', description: 'AWS region or custom', type: 'string', required: false, defaultValue: 'us-east-1', category: 'storage', group: 's3' },
    { key: 'S3_ACCESS_KEY_ID', label: 'S3 Access Key', description: 'S3 access key ID', type: 'password', required: false, category: 'storage', group: 's3' },
    { key: 'S3_SECRET_ACCESS_KEY', label: 'S3 Secret Key', description: 'S3 secret access key', type: 'password', required: false, category: 'storage', group: 's3' },
    { key: 'S3_BUCKET', label: 'S3 Bucket', description: 'Storage bucket name', type: 'string', required: false, category: 'storage', group: 's3' },
    { key: 'S3_PUBLIC_URL', label: 'S3 Public URL', description: 'CDN/public URL for files', type: 'string', required: false, category: 'storage', group: 's3' },
    // Email
    { key: 'RESEND_API_KEY', label: 'Resend API Key', description: 'Resend email service key', type: 'password', required: false, category: 'email', group: 'resend' },
    { key: 'EMAIL_FROM', label: 'From Email', description: 'Default sender email', type: 'string', required: false, defaultValue: 'noreply@futureos.ai', category: 'email', group: 'resend' },
    { key: 'SENDGRID_API_KEY', label: 'SendGrid API Key', description: 'Alternative email provider', type: 'password', required: false, category: 'email', group: 'sendgrid' },
    // Monitoring
    { key: 'SENTRY_DSN', label: 'Sentry DSN', description: 'Sentry error tracking DSN', type: 'string', required: false, category: 'monitoring', group: 'sentry' },
    { key: 'GRAFANA_CLOUD_API_KEY', label: 'Grafana Cloud API Key', description: 'Metrics/monitoring API key', type: 'password', required: false, category: 'monitoring', group: 'grafana' },
    { key: 'GRAFANA_CLOUD_INSTANCE', label: 'Grafana Instance', description: 'Grafana Cloud instance URL', type: 'string', required: false, category: 'monitoring', group: 'grafana' },
    // Integrations
    { key: 'META_APP_ID', label: 'Meta App ID', description: 'Facebook/Meta app ID', type: 'string', required: false, category: 'integrations', group: 'meta' },
    { key: 'META_APP_SECRET', label: 'Meta App Secret', description: 'Facebook/Meta app secret', type: 'password', required: false, category: 'integrations', group: 'meta' },
    { key: 'GOOGLE_ADS_DEVELOPER_TOKEN', label: 'Google Ads Developer Token', description: 'Google Ads API token', type: 'password', required: false, category: 'integrations', group: 'google-ads' },
    { key: 'GOOGLE_ADS_CLIENT_ID', label: 'Google Ads Client ID', description: 'Google Ads OAuth client ID', type: 'string', required: false, category: 'integrations', group: 'google-ads' },
    { key: 'GOOGLE_ADS_CLIENT_SECRET', label: 'Google Ads Client Secret', description: 'Google Ads OAuth secret', type: 'password', required: false, category: 'integrations', group: 'google-ads' },
    { key: 'YOUTUBE_API_KEY', label: 'YouTube Data API Key', description: 'YouTube API key', type: 'password', required: false, category: 'integrations', group: 'youtube' },
    { key: 'ERP_BASE_URL', label: 'ERP Base URL', description: 'ERP system base URL', type: 'string', required: false, category: 'integrations', group: 'erp' },
    { key: 'ERP_CLIENT_ID', label: 'ERP Client ID', description: 'ERP integration client ID', type: 'string', required: false, category: 'integrations', group: 'erp' },
    { key: 'ERP_CLIENT_SECRET', label: 'ERP Client Secret', description: 'ERP integration secret', type: 'password', required: false, category: 'integrations', group: 'erp' },
    { key: 'ERP_HMAC_SECRET', label: 'ERP HMAC Secret', description: 'Webhook signature secret', type: 'password', required: false, category: 'integrations', group: 'erp' },
    // Feature Flags
    { key: 'ENABLE_MARKETING_OS', label: 'Enable Marketing OS', description: 'Marketing automation features', type: 'boolean', required: false, defaultValue: 'true', category: 'feature-flags', group: 'features' },
    { key: 'ENABLE_BUILDER_OS', label: 'Enable Builder OS', description: 'App/website builder features', type: 'boolean', required: false, defaultValue: 'true', category: 'feature-flags', group: 'features' },
    { key: 'ENABLE_ERP_INTEGRATION', label: 'Enable ERP Integration', description: 'BRTS ERP sync', type: 'boolean', required: false, defaultValue: 'true', category: 'feature-flags', group: 'features' },
    { key: 'ENABLE_IMAGE_GENERATION', label: 'Enable Image Generation', description: 'AI image generation', type: 'boolean', required: false, defaultValue: 'true', category: 'feature-flags', group: 'features' },
    { key: 'ENABLE_VOICE_FEATURES', label: 'Enable Voice Features', description: 'TTS/STT capabilities', type: 'boolean', required: false, defaultValue: 'true', category: 'feature-flags', group: 'features' },
    { key: 'ENABLE_REALTIME_COLLABORATION', label: 'Enable Realtime Collaboration', description: 'Multi-user editing', type: 'boolean', required: false, defaultValue: 'true', category: 'feature-flags', group: 'features' },
];
class SettingsService {
    settingModel;
    redis;
    cache = new Map();
    subscribers = new Map();
    constructor(settingModel, redis) {
        this.settingModel = settingModel;
        this.redis = redis;
    }
    static create(deps) {
        return new SettingsService(deps.settingModel, deps.redis);
    }
    getCacheKey(category, group) {
        return `${CACHE_PREFIX}${category}:${group}`;
    }
    async getSettings(category, group) {
        const cacheKey = this.getCacheKey(category, group);
        const cached = this.cache.get(cacheKey);
        if (cached && cached.expiry > Date.now()) {
            return cached.data;
        }
        try {
            const redisData = await this.redis.get(cacheKey);
            if (redisData) {
                const parsed = JSON.parse(redisData);
                this.cache.set(cacheKey, { data: parsed, expiry: Date.now() + CACHE_TTL * 1000 });
                return parsed;
            }
        }
        catch (error) {
            logger_1.logger.warn('Redis cache miss for settings', { error: error });
        }
        const setting = await this.settingModel.findOne({ category, group, isActive: true });
        if (!setting) {
            return {};
        }
        const result = {};
        for (const [key, value] of Object.entries(setting.settings)) {
            if (value.encrypted) {
                try {
                    result[key] = decrypt(value.value);
                }
                catch {
                    result[key] = '';
                }
            }
            else {
                result[key] = value.value;
            }
        }
        this.cache.set(cacheKey, { data: result, expiry: Date.now() + CACHE_TTL * 1000 });
        try {
            await this.redis.setex(cacheKey, CACHE_TTL, JSON.stringify(result));
        }
        catch (error) {
            logger_1.logger.warn('Failed to cache settings in Redis', { error: error });
        }
        return result;
    }
    async getSetting(category, group, key) {
        const settings = await this.getSettings(category, group);
        return settings[key];
    }
    async getAllByCategory(category) {
        const settings = await this.settingModel.find({ category, isActive: true });
        const result = {};
        for (const setting of settings) {
            const groupResult = {};
            for (const [key, value] of Object.entries(setting.settings)) {
                if (value.encrypted) {
                    try {
                        groupResult[key] = decrypt(value.value);
                    }
                    catch {
                        groupResult[key] = '';
                    }
                }
                else {
                    groupResult[key] = value.value;
                }
            }
            result[setting.group] = groupResult;
        }
        return result;
    }
    async setSetting(category, group, key, value, userId, encrypted = true, description) {
        await this.settingModel.findOneAndUpdate({ category, group }, {
            $set: {
                [`settings.${key}`]: {
                    value: encrypted ? encrypt(value).encrypted : value,
                    encrypted,
                    description,
                    updatedAt: new Date(),
                    updatedBy: userId,
                },
                updatedAt: new Date(),
            },
            $setOnInsert: { category, group, createdBy: userId },
        }, { upsert: true, new: true, runValidators: true });
        this.invalidateCache(category, group);
        this.notifySubscribers(category, group);
    }
    async deleteSetting(category, group, key) {
        await this.settingModel.findOneAndUpdate({ category, group }, { $unset: { [`settings.${key}`]: '' } }, { new: true });
        this.invalidateCache(category, group);
        this.notifySubscribers(category, group);
    }
    async bulkUpdate(category, group, settings, userId) {
        const updates = {};
        for (const [key, config] of Object.entries(settings)) {
            updates[`settings.${key}`] = {
                value: config.encrypted !== false ? encrypt(config.value).encrypted : config.value,
                encrypted: config.encrypted !== false,
                description: config.description,
                updatedAt: new Date(),
                updatedBy: userId,
            };
        }
        await this.settingModel.findOneAndUpdate({ category, group }, { $set: { ...updates, updatedAt: new Date() }, $setOnInsert: { category, group, createdBy: userId } }, { upsert: true, new: true, runValidators: true });
        this.invalidateCache(category, group);
        this.notifySubscribers(category, group);
    }
    async invalidateCache(category, group) {
        const cacheKey = this.getCacheKey(category, group);
        this.cache.delete(cacheKey);
        try {
            await this.redis.del(cacheKey);
        }
        catch (error) {
            logger_1.logger.warn('Failed to invalidate Redis cache', { error: error });
        }
    }
    subscribe(category, group, callback) {
        const key = `${category}:${group}`;
        if (!this.subscribers.has(key)) {
            this.subscribers.set(key, new Set());
        }
        this.subscribers.get(key).add(callback);
        return () => {
            this.subscribers.get(key)?.delete(callback);
        };
    }
    notifySubscribers(category, group) {
        const key = `${category}:${group}`;
        const subs = this.subscribers.get(key);
        if (subs) {
            for (const callback of subs) {
                try {
                    callback();
                }
                catch (error) {
                    logger_1.logger.error('Settings subscriber error', { error: error });
                }
            }
        }
    }
    getDefinitions() {
        return exports.SETTING_DEFINITIONS;
    }
    getDefinitionsByCategory(category) {
        return exports.SETTING_DEFINITIONS.filter(d => d.category === category);
    }
    getCategories() {
        return ['ai', 'payments', 'auth', 'storage', 'email', 'monitoring', 'integrations', 'feature-flags', 'general'];
    }
}
exports.SettingsService = SettingsService;
// Factory function to create settings service with dependencies
function createSettingsService(deps) {
    return new SettingsService(deps.settingModel, deps.redis);
}
// Helper functions (to be used with initialized service)
async function getAIProviderKeys(service) {
    const [providers, general] = await Promise.all([
        service.getSettings('ai', 'providers'),
        service.getSettings('ai', 'general'),
    ]);
    return {
        GOOGLE_AI_API_KEY: providers.GOOGLE_AI_API_KEY || '',
        NVIDIA_API_KEY: providers.NVIDIA_API_KEY || '',
        GROQ_API_KEY: providers.GROQ_API_KEY || '',
        OPENROUTER_API_KEY: providers.OPENROUTER_API_KEY || '',
        HF_API_KEY: providers.HF_API_KEY || '',
        OPENAI_API_KEY: providers.OPENAI_API_KEY || '',
        ANTHROPIC_API_KEY: providers.ANTHROPIC_API_KEY || '',
        AI_MODE: general.AI_MODE || 'true',
        AI_TIMEOUT_MS: general.AI_TIMEOUT_MS || '60000',
    };
}
async function getPaymentKeys(service) {
    const [razorpay, stripe] = await Promise.all([
        service.getSettings('payments', 'razorpay'),
        service.getSettings('payments', 'stripe'),
    ]);
    return { razorpay, stripe };
}
async function getAuthKeys(service) {
    const [jwt, oauth] = await Promise.all([
        service.getSettings('auth', 'jwt'),
        service.getSettings('auth', 'oauth'),
    ]);
    return { ...jwt, ...oauth };
}
async function getIntegrationKeys(service) {
    const [meta, googleAds, youtube, erp] = await Promise.all([
        service.getSettings('integrations', 'meta'),
        service.getSettings('integrations', 'google-ads'),
        service.getSettings('integrations', 'youtube'),
        service.getSettings('integrations', 'erp'),
    ]);
    return { ...meta, ...googleAds, ...youtube, ...erp };
}
//# sourceMappingURL=settings.js.map