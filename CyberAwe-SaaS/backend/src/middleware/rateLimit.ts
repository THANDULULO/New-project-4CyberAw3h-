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
};

export function createRateLimiter(options: RateLimitOptions) {
  return async (request: Request, response: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${options.name}:${options.keyGenerator?.(request) ?? getClientIp(request)}`;
    const activeBucket = await incrementThrottleBucket(key, options.windowMs, now);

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
