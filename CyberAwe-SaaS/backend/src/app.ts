import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { inputSecurity } from "./middleware/inputSecurity.js";
import { notFound } from "./middleware/notFound.js";
import { createRateLimiter } from "./middleware/rateLimit.js";
import { requestContext } from "./middleware/requestContext.js";
import { aiRouter } from "./modules/ai/ai.routes.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { assessmentsRouter } from "./modules/assessments/assessments.routes.js";
import { auditRouter } from "./modules/audit/audit.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { ssoRouter } from "./modules/auth/sso.routes.js";
import { campaignsRouter } from "./modules/campaigns/campaigns.routes.js";
import { complianceRouter } from "./modules/compliance/compliance.routes.js";
import { communicationsRouter } from "./modules/communications/communications.routes.js";
import { contentRouter } from "./modules/content/content.routes.js";
import { MODULE_VIDEOS_DISK_PATH, MODULE_VIDEOS_URL_PREFIX } from "./modules/content/videoUpload.service.js";
import {
  LEARN_RESOURCES_DISK_PATH,
  LEARN_RESOURCES_URL_PREFIX
} from "./modules/content/learnResourceUpload.service.js";
import { gameRouter } from "./modules/game/game.routes.js";
import { journeyRouter } from "./modules/journey/journey.routes.js";
import { getReadinessHealth } from "./modules/health/health.service.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { phishingRouter } from "./modules/phishing/phishing.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { sessionsRouter } from "./modules/sessions/sessions.routes.js";
import { supportRouter } from "./modules/support/support.routes.js";
import { signupRouter } from "./modules/tenants/signup.routes.js";
import { tenantsRouter } from "./modules/tenants/tenants.routes.js";
import { LOGO_UPLOADS_DISK_PATH, LOGO_UPLOADS_URL_PREFIX } from "./modules/tenants/logoUpload.service.js";
import { billingRouter } from "./modules/billing/billing.routes.js";
import { threatsRouter } from "./modules/threats/threats.routes.js";
import { trainingRouter } from "./modules/training/training.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";
import { certificatesRouter } from "./modules/certificates/certificates.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.trustProxyHops);

  // General traffic throttling, not security-critical the way login/signup
  // are — kept per-instance in-memory (store: "memory") so it never touches
  // Redis. It used to run through the same Redis-backed store as login,
  // which meant every single API request (page loads, polling, everything)
  // spent Redis command budget meant for auth brute-force protection, and a
  // Redis outage took down all API traffic, not just auth.
  const publicHealthRateLimiter = createRateLimiter({
    name: "public-health",
    windowMs: 60 * 1000,
    maxRequests: 120,
    audit: false,
    message: "Too many health-check requests. Please wait before trying again.",
    store: "memory"
  });
  const publicApiRateLimiter = createRateLimiter({
    name: "public-api",
    windowMs: 60 * 1000,
    maxRequests: 600,
    audit: false,
    message: "Too many API requests. Please wait before trying again.",
    store: "memory"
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
  // Stripe webhook must receive the raw body before json() parses it
  app.use("/api/billing/webhook", express.raw({ type: "application/json" }));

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

  app.use("/api/billing", billingRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/auth/sso", ssoRouter);
  app.use("/api/audit", auditRouter);
  app.use("/api/signup", signupRouter);
  // Served under /api so the Vite dev proxy and the production nginx
  // proxy_pass (both scoped to /api/) reach it without extra config. Local-disk
  // only - see logoUpload.service.ts for the production/Azure Blob Storage note.
  app.use(LOGO_UPLOADS_URL_PREFIX, express.static(LOGO_UPLOADS_DISK_PATH));
  app.use("/api/tenants", tenantsRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/certificates", certificatesRouter);
  // Served under /api so the Vite dev proxy and production nginx /api/ proxy_pass
  // reach it with no extra config. express.static supports HTTP Range requests,
  // so video seeking works. Local-disk only - see videoUpload.service.ts.
  app.use(MODULE_VIDEOS_URL_PREFIX, express.static(MODULE_VIDEOS_DISK_PATH));
  app.use(LEARN_RESOURCES_URL_PREFIX, express.static(LEARN_RESOURCES_DISK_PATH));
  app.use("/api/content", contentRouter);
  app.use("/api/campaigns", campaignsRouter);
  app.use("/api/training", trainingRouter);
  app.use("/api/game", gameRouter);
  app.use("/api/journey", journeyRouter);
  app.use("/api/phishing", phishingRouter);
  app.use("/api/notifications", notificationsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/sessions", sessionsRouter);
  app.use("/api/support", supportRouter);
  app.use("/api/ai", aiRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/assessments", assessmentsRouter);
  app.use("/api/compliance", complianceRouter);
  app.use("/api/communications", communicationsRouter);
  app.use("/api/threats", threatsRouter);
  app.use("/api", notFound);
  app.use(errorHandler);

  return app;
}
