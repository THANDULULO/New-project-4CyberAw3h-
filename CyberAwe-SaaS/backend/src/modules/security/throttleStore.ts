import { createClient } from "redis";
import { env } from "../../config/env.js";

type MemoryEntry = {
  value: string;
  expiresAt: number;
};

type RateLimitIncrement = {
  count: number;
  resetAt: number;
};

const memoryStore = new Map<string, MemoryEntry>();
let redisClient: ReturnType<typeof createClient> | null = null;
let loggedRedisFallback = false;
let redisUnavailable = false;

export async function incrementThrottleBucket(
  key: string,
  windowMs: number,
  now = Date.now(),
  options: { forceMemory?: boolean } = {}
): Promise<RateLimitIncrement> {
  if (!options.forceMemory && shouldUseRedis()) {
    try {
      const client = await getRedisClient();
      const count = await client.incr(key);

      if (count === 1) {
        await client.pExpire(key, windowMs);
        return { count, resetAt: now + windowMs };
      }

      const ttl = await client.pTTL(key);
      const safeTtl = ttl > 0 ? ttl : windowMs;

      if (ttl < 0) {
        await client.pExpire(key, windowMs);
      }

      return { count, resetAt: now + safeTtl };
    } catch (error) {
      handleRedisFailure(error);
    }
  }

  return incrementMemoryBucket(key, windowMs, now);
}

export async function getThrottleValue<T>(key: string, now = Date.now()): Promise<T | null> {
  if (shouldUseRedis()) {
    try {
      const client = await getRedisClient();
      const value = await client.get(key);
      return value ? (JSON.parse(value) as T) : null;
    } catch (error) {
      handleRedisFailure(error);
    }
  }

  return getMemoryValue<T>(key, now);
}

export async function setThrottleValue(key: string, value: unknown, ttlMs: number): Promise<void> {
  if (ttlMs <= 0) {
    await deleteThrottleValue(key);
    return;
  }

  if (shouldUseRedis()) {
    try {
      const client = await getRedisClient();
      await client.set(key, JSON.stringify(value), { PX: ttlMs });
      return;
    } catch (error) {
      handleRedisFailure(error);
    }
  }

  setMemoryValue(key, value, ttlMs);
}

export async function deleteThrottleValue(key: string): Promise<void> {
  if (shouldUseRedis()) {
    try {
      const client = await getRedisClient();
      await client.del(key);
      return;
    } catch (error) {
      handleRedisFailure(error);
    }
  }

  memoryStore.delete(key);
}

export function resetThrottleStoreForTests() {
  memoryStore.clear();
  if (!env.isProduction) {
    redisUnavailable = false;
    loggedRedisFallback = false;
  }
}

export async function getThrottleStoreHealth() {
  if (!shouldUseRedis()) {
    return {
      status: "ok" as const,
      mode: "memory" as const
    };
  }

  const startedAt = Date.now();
  try {
    const client = await getRedisClient();
    await client.ping();
  } catch (error) {
    if (env.isProduction) throw error;

    return {
      status: "degraded" as const,
      mode: "memory" as const,
      reason: "Redis throttle store is unavailable; using in-memory fallback."
    };
  }

  return {
    status: "ok" as const,
    mode: "redis" as const,
    latencyMs: Date.now() - startedAt
  };
}

async function getRedisClient() {
  if (!redisClient) {
    redisClient = createClient({ url: env.redisUrl });
    redisClient.on("error", (error) => {
      if (env.isProduction) {
        console.error("Redis throttle store error", error);
      }
    });
  }

  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  return redisClient;
}

function handleRedisFailure(error: unknown) {
  if (env.isProduction) throw error;

  redisClient?.destroy();
  redisClient = null;
  redisUnavailable = true;

  if (!loggedRedisFallback) {
    loggedRedisFallback = true;
    console.warn("Redis throttle store unavailable; using in-memory throttle store fallback.");
  }
}

function shouldUseRedis() {
  return env.authThrottleStore === "redis" && (env.isProduction || !redisUnavailable);
}

function incrementMemoryBucket(key: string, windowMs: number, now: number): RateLimitIncrement {
  pruneMemoryStore(now);

  const existing = memoryStore.get(key);
  const count = existing ? Number.parseInt(existing.value, 10) + 1 : 1;
  const resetAt = existing?.expiresAt && existing.expiresAt > now ? existing.expiresAt : now + windowMs;

  memoryStore.set(key, {
    value: count.toString(),
    expiresAt: resetAt
  });

  return { count, resetAt };
}

function getMemoryValue<T>(key: string, now: number): T | null {
  pruneMemoryStore(now);

  const entry = memoryStore.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= now) {
    memoryStore.delete(key);
    return null;
  }

  return JSON.parse(entry.value) as T;
}

function setMemoryValue(key: string, value: unknown, ttlMs: number) {
  memoryStore.set(key, {
    value: JSON.stringify(value),
    expiresAt: Date.now() + ttlMs
  });
}

function pruneMemoryStore(now: number) {
  for (const [key, entry] of memoryStore) {
    if (entry.expiresAt <= now) {
      memoryStore.delete(key);
    }
  }
}
