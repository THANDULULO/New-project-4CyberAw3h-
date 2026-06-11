import type { Request, Response, NextFunction } from "express";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { inputSecurity } from "./middleware/inputSecurity.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { requestContext } from "./middleware/requestContext.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { assessmentsRouter } from "./modules/assessments/assessments.routes.js";
import { auditRouter } from "./modules/audit/audit.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { ssoRouter } from "./modules/auth/sso.routes.js";
import { campaignsRouter } from "./modules/campaigns/campaigns.routes.js";
import { communicationsRouter } from "./modules/communications/communications.routes.js";
import { complianceRouter } from "./modules/compliance/compliance.routes.js";
import { contentRouter } from "./modules/content/content.routes.js";
import { gameRouter } from "./modules/game/game.routes.js";
import { getReadinessHealth } from "./modules/health/health.service.js";
import { notificationsRouter, broadcastNotification } from "./modules/notifications/notifications.routes.js";
import { registerNotificationBroadcast } from "./modules/notifications/notifications.service.js";
import { phishingRouter } from "./modules/phishing/phishing.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { sessionsRouter } from "./modules/sessions/sessions.routes.js";
import { supportRouter } from "./modules/support/support.routes.js";
import { tenantsRouter } from "./modules/tenants/tenants.routes.js";
import { threatsRouter } from "./modules/threats/threats.routes.js";
import { trainingRouter } from "./modules/training/training.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxyHops);

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.url?.startsWith("/health")) return next();
    const start = Date.now();
    res.on("finish", () => {
      const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
      logger[level]({ method: req.method, url: req.url, statusCode: res.statusCode, ms: Date.now() - start }, "request");
    });
    next();
  });

  const publicHealthRateLimiter = createRateLimiter({
    name: "public-health",
    windowMs: 60 * 1000,
    maxRequests: 120,
    audit: false,
    message: "Too many health-check requests. Please wait before trying again."
  });
  const publicApiRateLimiter = createRateLimiter({
    name: "public-api",
    windowMs: 60 * 1000,
    maxRequests: 600,
    audit: false,
    message: "Too many API requests. Please wait before trying again."
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          frameAncestors: ["'none'"]
        }
      },
      crossOriginResourcePolicy: { policy: "same-site" },
      hsts: env.isProduction
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
            preload: true
          }
        : false,
      referrerPolicy: { policy: "no-referrer" }
    })
  );
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type", "X-Request-Id"]
    })
  );
  app.use(express.json({ limit: env.requestBodyLimit, strict: true }));
  app.use(requestContext);
  app.use(inputSecurity);
  app.use("/api", publicApiRateLimiter);

  app.get("/health", publicHealthRateLimiter, (_request, response) => {
    response.json({ status: "ok", service: "cyberawe-api" });
  });
  app.get("/health/live", publicHealthRateLimiter, (_request, response) => {
    response.json({ status: "ok", service: "cyberawe-api" });
  });
  app.get("/health/ready", publicHealthRateLimiter, async (_request, response, next) => {
    try {
      const health = await getReadinessHealth();
      response.status(health.status === "ready" ? 200 : 503).json(health);
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/health", (_request, response) => {
    response.json({ status: "ok", service: "cyberawe-api" });
  });
  app.get("/api/health/live", (_request, response) => {
    response.json({ status: "ok", service: "cyberawe-api" });
  });
  app.get("/api/health/ready", async (_request, response, next) => {
    try {
      const health = await getReadinessHealth();
      response.status(health.status === "ready" ? 200 : 503).json(health);
    } catch (error) {
      next(error);
    }
  });

  registerNotificationBroadcast(broadcastNotification);

  app.use("/api/auth", authRouter);
  app.use("/api/auth/sso", ssoRouter);
  app.use("/api/audit", auditRouter);
  app.use("/api/tenants", tenantsRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/content", contentRouter);
  app.use("/api/campaigns", campaignsRouter);
  app.use("/api/training", trainingRouter);
  app.use("/api/game", gameRouter);
  app.use("/api/phishing", phishingRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/communications", communicationsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/sessions", sessionsRouter);
  app.use("/api/support", supportRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/assessments", assessmentsRouter);
  app.use("/api/compliance", complianceRouter);
  app.use("/api/threats", threatsRouter);
  app.use(errorHandler);

  return app;
}
