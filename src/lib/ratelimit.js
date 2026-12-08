/** Fixed-window per-key limiter kept in memory (per process). Good enough to blunt floods from one IP. */
export class RateLimiter {
  constructor({ limit = 120, windowMs = 60000 } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.hits = new Map();
    this.sweeper = setInterval(() => this.sweep(), windowMs);
    this.sweeper.unref?.();
  }

  /** Returns true when the request is allowed. */
  allow(key, now = Date.now()) {
    let e = this.hits.get(key);
    if (!e || e.reset <= now) {
      e = { count: 0, reset: now + this.windowMs };
      this.hits.set(key, e);
    }
    e.count++;
    return e.count <= this.limit;
  }

  sweep(now = Date.now()) {
    for (const [k, e] of this.hits) if (e.reset <= now) this.hits.delete(k);
  }
}

/** Redis-backed fixed-window limiter for horizontal scaling. Requires `ioredis` or `redis` client. */
export class RedisRateLimiter {
  /**
   * @param {object} opts
   * @param {import('ioredis').Redis|import('redis').RedisClientType} opts.client - Connected Redis client
   * @param {number} opts.limit - Max requests per window
   * @param {number} opts.windowMs - Window size in ms
   */
  constructor({ client, limit = 120, windowMs = 60000 }) {
    this.client = client;
    this.limit = limit;
    this.windowMs = windowMs;
    this.windowSec = Math.ceil(windowMs / 1000);
  }

  /** Returns true when the request is allowed. */
  async allow(key) {
    const redisKey = `ratelimit:${key}`;
    const count = await this.client.incr(redisKey);
    if (count === 1) {
      await this.client.expire(redisKey, this.windowSec);
    }
    return count <= this.limit;
  }
}

/**
 * Factory to create the appropriate limiter based on config.
 * @param {import('../config.js').config} config
 * @returns {Promise<RateLimiter|RedisRateLimiter>}
 */
export async function createLimiter(config) {
  if (config.redis?.enabled && config.redis.url) {
    // Dynamic import to avoid requiring redis when not used
    const { createClient } = await import('redis');
    const client = createClient({ url: config.redis.url });
    await client.connect();
    return new RedisRateLimiter({ client, limit: config.collectRatePerMin, windowMs: 60000 });
  }
  return new RateLimiter({ limit: config.collectRatePerMin, windowMs: 60000 });
}
