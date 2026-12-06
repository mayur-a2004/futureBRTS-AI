import Redis from 'ioredis';
export declare function createRedisClient(): Redis;
export declare function getRedis(): Redis;
export declare function getRedisSub(): Redis;
export declare function connectRedis(): Promise<void>;
export declare function disconnectRedis(): Promise<void>;
export declare function checkRedisConnection(): Promise<boolean>;
export declare function setCache<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
export declare function getCache<T>(key: string): Promise<T | null>;
export declare function deleteCache(key: string): Promise<void>;
export declare function deleteCachePattern(pattern: string): Promise<void>;
export declare function incrementCache(key: string, ttlSeconds?: number): Promise<number>;
export interface RateLimitResult {
    allowed: boolean;
    remaining: number;
    resetTime: number;
    total: number;
}
export declare function checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult>;
export declare function resetRateLimit(key: string): Promise<void>;
export interface SessionData {
    userId: string;
    persona: string;
    complexity: string;
    language: string;
    role: string;
    tokenBalance: number;
    subscriptionTier: string;
    permanentBrtsId?: string;
    erpRole?: string;
    erpSchoolId?: string;
    createdAt: number;
    lastAccessedAt: number;
}
export declare function setSession(sessionId: string, data: SessionData, ttlSeconds?: number): Promise<void>;
export declare function getSession(sessionId: string): Promise<SessionData | null>;
export declare function updateSession(sessionId: string, data: Partial<SessionData>, ttlSeconds?: number): Promise<void>;
export declare function deleteSession(sessionId: string): Promise<void>;
export declare function extendSession(sessionId: string, ttlSeconds?: number): Promise<void>;
export type PubSubMessage = {
    channel: string;
    event: string;
    data: unknown;
    timestamp: number;
};
export declare function publish(channel: string, event: string, data: unknown): Promise<void>;
export declare function subscribe(channel: string, callback: (message: PubSubMessage) => void): () => void;
export declare const CHANNELS: {
    readonly CHAT: "chat";
    readonly WORKSPACE: "workspace";
    readonly QUIZ_BATTLE: "quiz_battle";
    readonly EXAM: "exam";
    readonly NOTIFICATIONS: "notifications";
    readonly PRESENCE: "presence";
    readonly COLLABORATION: "collaboration";
    readonly ANALYTICS: "analytics";
};
export declare function acquireLock(key: string, ttlSeconds?: number): Promise<boolean>;
export declare function releaseLock(key: string): Promise<void>;
export declare function extendLock(key: string, ttlSeconds?: number): Promise<boolean>;
export declare const QUEUE_NAMES: {
    readonly EMAIL: "email";
    readonly PUSH_NOTIFICATION: "push_notification";
    readonly ERP_SYNC: "erp_sync";
    readonly DOCUMENT_GENERATION: "document_generation";
    readonly CODE_GENERATION: "code_generation";
    readonly ML_PREDICTION: "ml_prediction";
    readonly IMAGE_GENERATION: "image_generation";
    readonly ANALYTICS: "analytics";
    readonly BACKUP: "backup";
};
declare const _default: {
    getRedis: typeof getRedis;
    getRedisSub: typeof getRedisSub;
    connectRedis: typeof connectRedis;
    disconnectRedis: typeof disconnectRedis;
    checkRedisConnection: typeof checkRedisConnection;
    setCache: typeof setCache;
    getCache: typeof getCache;
    deleteCache: typeof deleteCache;
    deleteCachePattern: typeof deleteCachePattern;
    incrementCache: typeof incrementCache;
    checkRateLimit: typeof checkRateLimit;
    resetRateLimit: typeof resetRateLimit;
    setSession: typeof setSession;
    getSession: typeof getSession;
    updateSession: typeof updateSession;
    deleteSession: typeof deleteSession;
    extendSession: typeof extendSession;
    publish: typeof publish;
    subscribe: typeof subscribe;
    CHANNELS: {
        readonly CHAT: "chat";
        readonly WORKSPACE: "workspace";
        readonly QUIZ_BATTLE: "quiz_battle";
        readonly EXAM: "exam";
        readonly NOTIFICATIONS: "notifications";
        readonly PRESENCE: "presence";
        readonly COLLABORATION: "collaboration";
        readonly ANALYTICS: "analytics";
    };
    acquireLock: typeof acquireLock;
    releaseLock: typeof releaseLock;
    extendLock: typeof extendLock;
    QUEUE_NAMES: {
        readonly EMAIL: "email";
        readonly PUSH_NOTIFICATION: "push_notification";
        readonly ERP_SYNC: "erp_sync";
        readonly DOCUMENT_GENERATION: "document_generation";
        readonly CODE_GENERATION: "code_generation";
        readonly ML_PREDICTION: "ml_prediction";
        readonly IMAGE_GENERATION: "image_generation";
        readonly ANALYTICS: "analytics";
        readonly BACKUP: "backup";
    };
};
export default _default;
//# sourceMappingURL=redis.d.ts.map