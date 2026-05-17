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

export async function incrementThrottleBucket(
  key: string,
  windowMs: number,
  now = Date.now()
): Promise<RateLimitIncrement> {
  if (env.authThrottleStore === "redis") {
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
  }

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

export async function getThrottleValue<T>(key: string, now = Date.now()): Promise<T | null> {
  if (env.authThrottleStore === "redis") {
    const client = await getRedisClient();
    const value = await client.get(key);
    return value ? (JSON.parse(value) as T) : null;
  }

  pruneMemoryStore(now);

  const entry = memoryStore.get(key);
  if (!entry) return null;

  if (entry.expiresAt <= now) {
    memoryStore.delete(key);
    return null;
  }

  return JSON.parse(entry.value) as T;
}

export async function setThrottleValue(key: string, value: unknown, ttlMs: number): Promise<void> {
  if (ttlMs <= 0) {
    await deleteThrottleValue(key);
    return;
  }

  if (env.authThrottleStore === "redis") {
    const client = await getRedisClient();
    await client.set(key, JSON.stringify(value), { PX: ttlMs });
    return;
  }

  memoryStore.set(key, {
    value: JSON.stringify(value),
    expiresAt: Date.now() + ttlMs
  });
}

export async function deleteThrottleValue(key: string): Promise<void> {
  if (env.authThrottleStore === "redis") {
    const client = await getRedisClient();
    await client.del(key);
    return;
  }

  memoryStore.delete(key);
}

export function resetThrottleStoreForTests() {
  memoryStore.clear();
}

export async function getThrottleStoreHealth() {
  if (env.authThrottleStore !== "redis") {
    return {
      status: "ok" as const,
      mode: "memory" as const
    };
  }

  const startedAt = Date.now();
  const client = await getRedisClient();
  await client.ping();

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
      console.error("Redis throttle store error", error);
    });
  }

  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  return redisClient;
}

function pruneMemoryStore(now: number) {
  for (const [key, entry] of memoryStore) {
    if (entry.expiresAt <= now) {
      memoryStore.delete(key);
    }
  }
}
