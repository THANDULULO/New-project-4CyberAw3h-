import type { NextFunction, Request, Response } from "express";
import { writeAuditLog } from "../modules/audit/audit.service.js";
import { incrementThrottleBucket, resetThrottleStoreForTests } from "../modules/security/throttleStore.js";

type RateLimitOptions = {
  name: string;
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (request: Request) => string;
};

export function createRateLimiter(options: RateLimitOptions) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${options.name}:${options.keyGenerator?.(request) ?? getClientIp(request)}`;
    const activeBucket = await incrementThrottleBucket(key, options.windowMs, now);

    if (activeBucket.count > options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((activeBucket.resetAt - now) / 1000));
      response.setHeader("Retry-After", retryAfterSeconds.toString());

      await writeAuditLog({
        request,
        action: "AUTH_RATE_LIMITED",
        targetType: "RateLimitBucket",
        targetId: options.name,
        outcome: "DENIED",
        reason: "Too many authentication requests.",
        metadata: {
          limiter: options.name,
          retryAfterSeconds,
          path: request.originalUrl,
          method: request.method
        }
      });

      response.status(429).json({
        message: "Too many authentication requests. Please wait before trying again.",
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

function getClientIp(request: Request) {
  return request.header("x-forwarded-for")?.split(",")[0]?.trim() || request.ip || "unknown";
}
