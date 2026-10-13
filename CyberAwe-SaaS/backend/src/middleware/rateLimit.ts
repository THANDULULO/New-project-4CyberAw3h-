import type { NextFunction, Request, Response } from "express";
import { writeAuditLog } from "../modules/audit/audit.service.js";
import { incrementThrottleBucket, resetThrottleStoreForTests } from "../modules/security/throttleStore.js";
import { getClientIp } from "./clientIp.js";

type RateLimitOptions = {
  name: string;
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (request: Request) => string;
  audit?: boolean;
  auditAction?: string;
  message?: string;
  reason?: string;
  // "shared" (default): uses the AUTH_THROTTLE_STORE-configured store (Redis
  // in production), shared across server instances — for anything actually
  // security-sensitive (login, password reset, signup), where that shared
  // guarantee matters. "memory": always a per-instance in-memory counter,
  // never touches Redis — for general API traffic throttling, which doesn't
  // need cross-instance enforcement and shouldn't spend the same Redis
  // command budget (or be taken down by a Redis outage) that login
  // brute-force protection depends on.
  store?: "shared" | "memory";
};

export function createRateLimiter(options: RateLimitOptions) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${options.name}:${options.keyGenerator?.(request) ?? getClientIp(request)}`;
    const activeBucket = await incrementThrottleBucket(key, options.windowMs, now, {
      forceMemory: options.store === "memory"
    });

    if (activeBucket.count > options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((activeBucket.resetAt - now) / 1000));
      response.setHeader("Retry-After", retryAfterSeconds.toString());

      if (options.audit !== false) {
        await writeAuditLog({
          request,
          action: options.auditAction ?? "API_RATE_LIMITED",
          targetType: "RateLimitBucket",
          targetId: options.name,
          outcome: "DENIED",
          reason: options.reason ?? "Too many API requests.",
          metadata: {
            limiter: options.name,
            retryAfterSeconds,
            path: request.originalUrl,
            method: request.method
          }
        });
      }

      response.status(429).json({
        message: options.message ?? "Too many API requests. Please wait before trying again.",
        retryAfterSeconds
      });
      return;
    }

    next();
  };
}

export function resetRateLimitersForTests() {
  resetThrottleStoreForTests();
}
