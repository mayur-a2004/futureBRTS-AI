"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.QUEUE_NAMES = exports.CHANNELS = void 0;
exports.createRedisClient = createRedisClient;
exports.getRedis = getRedis;
exports.getRedisSub = getRedisSub;
exports.connectRedis = connectRedis;
exports.disconnectRedis = disconnectRedis;
exports.checkRedisConnection = checkRedisConnection;
exports.setCache = setCache;
exports.getCache = getCache;
exports.deleteCache = deleteCache;
exports.deleteCachePattern = deleteCachePattern;
exports.incrementCache = incrementCache;
exports.checkRateLimit = checkRateLimit;
exports.resetRateLimit = resetRateLimit;
exports.setSession = setSession;
exports.getSession = getSession;
exports.updateSession = updateSession;
exports.deleteSession = deleteSession;
exports.extendSession = extendSession;
exports.publish = publish;
exports.subscribe = subscribe;
exports.acquireLock = acquireLock;
exports.releaseLock = releaseLock;
exports.extendLock = extendLock;
const ioredis_1 = __importDefault(require("ioredis"));
const logger_1 = require("@future-os/shared/logger");
const globalForRedis = globalThis;
function createRedisClient() {
    const url = process.env.REDIS_URL || 'redis://localhost:6379';
    const client = new ioredis_1.default(url, {
        maxRetriesPerRequest: 3,
        retryStrategy: (times) => {
            const delay = Math.min(times * 50, 2000);
            return delay;
        },
        enableReadyCheck: true,
        lazyConnect: true,
        family: 4,
    });
    client.on('connect', () => {
        logger_1.logger.info('Redis connected');
    });
    client.on('ready', () => {
        logger_1.logger.info('Redis ready');
    });
    client.on('error', (err) => {
        logger_1.logger.error('Redis error', { err });
    });
    client.on('close', () => {
        logger_1.logger.warn('Redis connection closed');
    });
    client.on('reconnecting', () => {
        logger_1.logger.info('Redis reconnecting...');
    });
    return client;
}
function getRedis() {
    if (!globalForRedis.redis) {
        globalForRedis.redis = createRedisClient();
    }
    return globalForRedis.redis;
}
function getRedisSub() {
    if (!globalForRedis.redisSub) {
        globalForRedis.redisSub = createRedisClient();
    }
    return globalForRedis.redisSub;
}
async function connectRedis() {
    const client = getRedis();
    const subClient = getRedisSub();
    if (client.status === 'wait') {
        await client.connect();
    }
    if (subClient.status === 'wait') {
        await subClient.connect();
    }
    logger_1.logger.info('⚡ Redis connected');
}
async function disconnectRedis() {
    if (globalForRedis.redis) {
        await globalForRedis.redis.quit();
        globalForRedis.redis = undefined;
    }
    if (globalForRedis.redisSub) {
        await globalForRedis.redisSub.quit();
        globalForRedis.redisSub = undefined;
    }
    logger_1.logger.info('Redis disconnected');
}
// Health check
async function checkRedisConnection() {
    try {
        const client = getRedis();
        if (client.status !== 'ready')
            return false;
        await client.ping();
        return true;
    }
    catch {
        return false;
    }
}
// ============================================================
// CACHING HELPERS
// ============================================================
async function setCache(key, value, ttlSeconds = 300) {
    const client = getRedis();
    await client.setex(key, ttlSeconds, JSON.stringify(value));
}
async function getCache(key) {
    const client = getRedis();
    const value = await client.get(key);
    return value ? JSON.parse(value) : null;
}
async function deleteCache(key) {
    const client = getRedis();
    await client.del(key);
}
async function deleteCachePattern(pattern) {
    const client = getRedis();
    const keys = await client.keys(pattern);
    if (keys.length > 0) {
        await client.del(...keys);
    }
}
async function incrementCache(key, ttlSeconds = 3600) {
    const client = getRedis();
    const count = await client.incr(key);
    if (count === 1) {
        await client.expire(key, ttlSeconds);
    }
    return count;
}
async function checkRateLimit(key, limit, windowSeconds) {
    const client = getRedis();
    const redisKey = `ratelimit:${key}`;
    const current = await client.incr(redisKey);
    if (current === 1) {
        await client.expire(redisKey, windowSeconds);
    }
    const ttl = await client.ttl(redisKey);
    const resetTime = Date.now() + (ttl > 0 ? ttl * 1000 : windowSeconds * 1000);
    return {
        allowed: current <= limit,
        remaining: Math.max(0, limit - current),
        resetTime,
        total: limit,
    };
}
async function resetRateLimit(key) {
    const client = getRedis();
    await client.del(`ratelimit:${key}`);
}
async function setSession(sessionId, data, ttlSeconds = 86400) {
    const client = getRedis();
    await client.setex(`session:${sessionId}`, ttlSeconds, JSON.stringify(data));
}
async function getSession(sessionId) {
    const client = getRedis();
    const data = await client.get(`session:${sessionId}`);
    return data ? JSON.parse(data) : null;
}
async function updateSession(sessionId, data, ttlSeconds = 86400) {
    const client = getRedis();
    const existing = await getSession(sessionId);
    if (existing) {
        await client.setex(`session:${sessionId}`, ttlSeconds, JSON.stringify({ ...existing, ...data }));
    }
}
async function deleteSession(sessionId) {
    const client = getRedis();
    await client.del(`session:${sessionId}`);
}
async function extendSession(sessionId, ttlSeconds = 86400) {
    const client = getRedis();
    await client.expire(`session:${sessionId}`, ttlSeconds);
}
async function publish(channel, event, data) {
    const client = getRedis();
    const message = {
        channel,
        event,
        data,
        timestamp: Date.now(),
    };
    await client.publish(channel, JSON.stringify(message));
}
function subscribe(channel, callback) {
    const subClient = getRedisSub();
    subClient.subscribe(channel);
    const handler = (ch, message) => {
        if (ch === channel) {
            try {
                const parsed = JSON.parse(message);
                callback(parsed);
            }
            catch (err) {
                logger_1.logger.error({ err }, 'Failed to parse pub/sub message');
            }
        }
    };
    subClient.on('message', handler);
    // Return unsubscribe function
    return () => {
        subClient.unsubscribe(channel);
        subClient.off('message', handler);
    };
}
// Channel names
exports.CHANNELS = {
    CHAT: 'chat',
    WORKSPACE: 'workspace',
    QUIZ_BATTLE: 'quiz_battle',
    EXAM: 'exam',
    NOTIFICATIONS: 'notifications',
    PRESENCE: 'presence',
    COLLABORATION: 'collaboration',
    ANALYTICS: 'analytics',
};
// ============================================================
// DISTRIBUTED LOCKS
// ============================================================
async function acquireLock(key, ttlSeconds = 30) {
    const client = getRedis();
    const result = await client.set(`lock:${key}`, '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
}
async function releaseLock(key) {
    const client = getRedis();
    await client.del(`lock:${key}`);
}
async function extendLock(key, ttlSeconds = 30) {
    const client = getRedis();
    const result = await client.expire(`lock:${key}`, ttlSeconds);
    return result === 1;
}
// ============================================================
// QUEUE HELPERS (BullMQ integration)
// ============================================================
exports.QUEUE_NAMES = {
    EMAIL: 'email',
    PUSH_NOTIFICATION: 'push_notification',
    ERP_SYNC: 'erp_sync',
    DOCUMENT_GENERATION: 'document_generation',
    CODE_GENERATION: 'code_generation',
    ML_PREDICTION: 'ml_prediction',
    IMAGE_GENERATION: 'image_generation',
    ANALYTICS: 'analytics',
    BACKUP: 'backup',
};
exports.default = {
    getRedis,
    getRedisSub,
    connectRedis,
    disconnectRedis,
    checkRedisConnection,
    setCache,
    getCache,
    deleteCache,
    deleteCachePattern,
    incrementCache,
    checkRateLimit,
    resetRateLimit,
    setSession,
    getSession,
    updateSession,
    deleteSession,
    extendSession,
    publish,
    subscribe,
    CHANNELS: exports.CHANNELS,
    acquireLock,
    releaseLock,
    extendLock,
    QUEUE_NAMES: exports.QUEUE_NAMES,
};
//# sourceMappingURL=redis.js.map