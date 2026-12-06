import Redis from 'ioredis';
import { logger } from '@future-os/shared/logger';

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
  redisSub: Redis | undefined;
};

export function createRedisClient(): Redis {
  const url = process.env.REDIS_URL || 'redis://localhost:6379';

  const client = new Redis(url, {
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
    logger.info('Redis connected');
  });

  client.on('ready', () => {
    logger.info('Redis ready');
  });

  client.on('error', (err) => {
    logger.error('Redis error', { err });
  });

  client.on('close', () => {
    logger.warn('Redis connection closed');
  });

  client.on('reconnecting', () => {
    logger.info('Redis reconnecting...');
  });

  return client;
}

export function getRedis(): Redis {
  if (!globalForRedis.redis) {
    globalForRedis.redis = createRedisClient();
  }
  return globalForRedis.redis;
}

export function getRedisSub(): Redis {
  if (!globalForRedis.redisSub) {
    globalForRedis.redisSub = createRedisClient();
  }
  return globalForRedis.redisSub;
}

export async function connectRedis(): Promise<void> {
  const client = getRedis();
  const subClient = getRedisSub();

  if (client.status === 'wait') {
    await client.connect();
  }

  if (subClient.status === 'wait') {
    await subClient.connect();
  }

  logger.info('⚡ Redis connected');
}

export async function disconnectRedis(): Promise<void> {
  if (globalForRedis.redis) {
    await globalForRedis.redis.quit();
    globalForRedis.redis = undefined;
  }

  if (globalForRedis.redisSub) {
    await globalForRedis.redisSub.quit();
    globalForRedis.redisSub = undefined;
  }

  logger.info('Redis disconnected');
}

// Health check
export async function checkRedisConnection(): Promise<boolean> {
  try {
    const client = getRedis();
    if (client.status !== 'ready') return false;
    await client.ping();
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// CACHING HELPERS
// ============================================================

export async function setCache<T>(
  key: string,
  value: T,
  ttlSeconds: number = 300
): Promise<void> {
  const client = getRedis();
  await client.setex(key, ttlSeconds, JSON.stringify(value));
}

export async function getCache<T>(key: string): Promise<T | null> {
  const client = getRedis();
  const value = await client.get(key);
  return value ? JSON.parse(value) : null;
}

export async function deleteCache(key: string): Promise<void> {
  const client = getRedis();
  await client.del(key);
}

export async function deleteCachePattern(pattern: string): Promise<void> {
  const client = getRedis();
  const keys = await client.keys(pattern);
  if (keys.length > 0) {
    await client.del(...keys);
  }
}

export async function incrementCache(key: string, ttlSeconds: number = 3600): Promise<number> {
  const client = getRedis();
  const count = await client.incr(key);
  if (count === 1) {
    await client.expire(key, ttlSeconds);
  }
  return count;
}

// ============================================================
// RATE LIMITING
// ============================================================

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
  total: number;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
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

export async function resetRateLimit(key: string): Promise<void> {
  const client = getRedis();
  await client.del(`ratelimit:${key}`);
}

// ============================================================
// SESSION MANAGEMENT
// ============================================================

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

export async function setSession(sessionId: string, data: SessionData, ttlSeconds: number = 86400): Promise<void> {
  const client = getRedis();
  await client.setex(`session:${sessionId}`, ttlSeconds, JSON.stringify(data));
}

export async function getSession(sessionId: string): Promise<SessionData | null> {
  const client = getRedis();
  const data = await client.get(`session:${sessionId}`);
  return data ? JSON.parse(data) : null;
}

export async function updateSession(sessionId: string, data: Partial<SessionData>, ttlSeconds: number = 86400): Promise<void> {
  const client = getRedis();
  const existing = await getSession(sessionId);
  if (existing) {
    await client.setex(`session:${sessionId}`, ttlSeconds, JSON.stringify({ ...existing, ...data }));
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  const client = getRedis();
  await client.del(`session:${sessionId}`);
}

export async function extendSession(sessionId: string, ttlSeconds: number = 86400): Promise<void> {
  const client = getRedis();
  await client.expire(`session:${sessionId}`, ttlSeconds);
}

// ============================================================
// PUB/SUB FOR REAL-TIME
// ============================================================

export type PubSubMessage = {
  channel: string;
  event: string;
  data: unknown;
  timestamp: number;
};

export async function publish(channel: string, event: string, data: unknown): Promise<void> {
  const client = getRedis();
  const message: PubSubMessage = {
    channel,
    event,
    data,
    timestamp: Date.now(),
  };
  await client.publish(channel, JSON.stringify(message));
}

export function subscribe(channel: string, callback: (message: PubSubMessage) => void): () => void {
  const subClient = getRedisSub();
  subClient.subscribe(channel);

  const handler = (ch: string, message: string) => {
    if (ch === channel) {
      try {
        const parsed = JSON.parse(message) as PubSubMessage;
        callback(parsed);
      } catch (err) {
        logger.error({ err }, 'Failed to parse pub/sub message');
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
export const CHANNELS = {
  CHAT: 'chat',
  WORKSPACE: 'workspace',
  QUIZ_BATTLE: 'quiz_battle',
  EXAM: 'exam',
  NOTIFICATIONS: 'notifications',
  PRESENCE: 'presence',
  COLLABORATION: 'collaboration',
  ANALYTICS: 'analytics',
} as const;

// ============================================================
// DISTRIBUTED LOCKS
// ============================================================

export async function acquireLock(
  key: string,
  ttlSeconds: number = 30
): Promise<boolean> {
  const client = getRedis();
  const result = await client.set(`lock:${key}`, '1', 'EX', ttlSeconds, 'NX');
  return result === 'OK';
}

export async function releaseLock(key: string): Promise<void> {
  const client = getRedis();
  await client.del(`lock:${key}`);
}

export async function extendLock(key: string, ttlSeconds: number = 30): Promise<boolean> {
  const client = getRedis();
  const result = await client.expire(`lock:${key}`, ttlSeconds);
  return result === 1;
}

// ============================================================
// QUEUE HELPERS (BullMQ integration)
// ============================================================

export const QUEUE_NAMES = {
  EMAIL: 'email',
  PUSH_NOTIFICATION: 'push_notification',
  ERP_SYNC: 'erp_sync',
  DOCUMENT_GENERATION: 'document_generation',
  CODE_GENERATION: 'code_generation',
  ML_PREDICTION: 'ml_prediction',
  IMAGE_GENERATION: 'image_generation',
  ANALYTICS: 'analytics',
  BACKUP: 'backup',
} as const;

export default {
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
  CHANNELS,
  acquireLock,
  releaseLock,
  extendLock,
  QUEUE_NAMES,
};