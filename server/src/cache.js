import Redis from 'ioredis';
import { config } from './config.js';
// Real Redis when REDIS_URL connects; otherwise an honest in-memory fallback (status() reports which).
const stats = { hits: 0, misses: 0, sets: 0, invalidations: 0 };
const mem = new Map();
let redis = null, redisOk = false, lastError = null;
export function initCache() {
  if (!config.redisUrl || config.isTest && !process.env.TEST_REDIS) return;
  redis = new Redis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1, retryStrategy: (n) => (n > 3 ? null : 500) });
  redis.on('ready', () => { redisOk = true; lastError = null; });
  redis.on('error', (e) => { redisOk = false; lastError = e.message; });
  redis.on('end', () => { redisOk = false; });
  redis.connect().catch((e) => { lastError = e.message; });
}
export async function cached(key, ttlSec, loader) {
  try {
    if (redisOk) {
      const v = await redis.get(key);
      if (v !== null) { stats.hits++; return { value: JSON.parse(v), hit: true }; }
    } else {
      const e = mem.get(key);
      if (e && e.exp > Date.now()) { stats.hits++; return { value: e.v, hit: true }; }
      mem.delete(key);
    }
  } catch { /* fall through to loader */ }
  stats.misses++;
  const value = await loader();
  stats.sets++;
  try {
    if (redisOk) await redis.set(key, JSON.stringify(value), 'EX', ttlSec);
    else mem.set(key, { v: value, exp: Date.now() + ttlSec * 1000 });
  } catch { /* cache is best-effort */ }
  return { value, hit: false };
}
export async function invalidate(...prefixes) {
  stats.invalidations++;
  for (const p of prefixes) {
    for (const k of [...mem.keys()]) if (k.startsWith(p)) mem.delete(k);
    if (redisOk) { const keys = await redis.keys(p + '*'); if (keys.length) await redis.del(keys); }
  }
}
export async function cacheStatus() {
  let ping = null;
  if (redis) { try { ping = redisOk ? await redis.ping() : null; } catch { ping = null; } }
  return { backend: redisOk ? 'redis' : 'memory-fallback', redisConfigured: !!config.redisUrl, redisConnected: redisOk, ping, lastError, memoryKeys: mem.size, ...stats };
}
