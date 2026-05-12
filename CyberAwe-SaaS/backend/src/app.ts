import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { tenantContext } from "./middleware/tenantContext.js";
import { analyticsRouter } from "./modules/analytics/analytics.routes.js";
import { assessmentsRouter } from "./modules/assessments/assessments.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { campaignsRouter } from "./modules/campaigns/campaigns.routes.js";
import { complianceRouter } from "./modules/compliance/compliance.routes.js";
import { contentRouter } from "./modules/content/content.routes.js";
import { gameRouter } from "./modules/game/game.routes.js";
import { phishingRouter } from "./modules/phishing/phishing.routes.js";
import { tenantsRouter } from "./modules/tenants/tenants.routes.js";
import { trainingRouter } from "./modules/training/training.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.frontendUrl, credentials: true }));
  app.use(express.json());
  app.use(tenantContext);

  app.get("/health", (_request, response) => {
    response.json({ status: "ok", service: "cyberawe-api" });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/tenants", tenantsRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/content", contentRouter);
  app.use("/api/campaigns", campaignsRouter);
  app.use("/api/training", trainingRouter);
  app.use("/api/game", gameRouter);
  app.use("/api/phishing", phishingRouter);
  app.use("/api/analytics", analyticsRouter);
  app.use("/api/assessments", assessmentsRouter);
  app.use("/api/compliance", complianceRouter);
  app.use(errorHandler);

  return app;
}
