// Short RAM cache for PUBLIC GET answers only.
// A request with a login (Authorization header / token / cookie) is never cached: it is one person's
// own data (homework, marks, attendance), it must show a change at once, and the old "public" cache
// header on it let shared proxies hand one person's answer to another. The map is bounded.
import { Request, Response, NextFunction } from 'express';

type CachedResponse = { status: number; body: any; timestamp: number };

const apiRamCache = new Map<string, CachedResponse>();
const CACHE_TTL_MS = 5000;
const MAX_ENTRIES = 2000;

// The real cache settings of the running server, so the admin screen shows the
// configuration that is really in use instead of a number written in the page.
export const ramCacheSettings = {
    ttlMs: CACHE_TTL_MS,
    maxEntries: MAX_ENTRIES,
    entries: apiRamCache.size,
};

export const fastApiCache = (req: Request, res: Response, next: NextFunction) => {
  if (req.method !== 'GET') return next();
  if (req.headers.authorization || (req.query as any)?.token || req.headers.cookie) {
    res.setHeader('Cache-Control', 'private, no-store');
    return next();
  }
  if (req.headers.accept?.includes('text/event-stream') || req.path.includes('/downloads') || req.path.includes('/uploads')) return next();

  const cacheKey = req.originalUrl || req.url;
  const now = Date.now();
  const cached = apiRamCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    res.setHeader('X-Cache', 'HIT');
    res.setHeader('Cache-Control', 'public, max-age=5');
    return res.status(cached.status).json(cached.body);
  }
  if (cached) apiRamCache.delete(cacheKey);

  const originalJson = res.json.bind(res);
  res.json = (body: any) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (apiRamCache.size >= MAX_ENTRIES) {
        for (const [k, v] of apiRamCache) if (now - v.timestamp >= CACHE_TTL_MS) apiRamCache.delete(k);
        if (apiRamCache.size >= MAX_ENTRIES) apiRamCache.delete(apiRamCache.keys().next().value as string);
      }
      apiRamCache.set(cacheKey, { status: res.statusCode, body, timestamp: Date.now() });
    }
    res.setHeader('X-Cache', 'MISS');
    res.setHeader('Cache-Control', 'public, max-age=5');
    return originalJson(body);
  };
  next();
};
