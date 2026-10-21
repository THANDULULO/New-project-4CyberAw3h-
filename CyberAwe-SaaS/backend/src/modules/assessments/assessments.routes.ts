import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  baselineSubmissionSchema,
  getBaselineAssessment,
  getMyRiskProfile,
  resetLearnerBaseline,
  submitBaselineAssessment
} from "./assessments.service.js";

export const assessmentsRouter = Router();

assessmentsRouter.use(requireAuth);

assessmentsRouter.get("/baseline", async (request, response, next) => {
  try {
    const auth = request.auth;
    response.json(await getBaselineAssessment(auth ? { tenantId: auth.tenantId, userId: auth.userId } : undefined));
  } catch (error) {
    next(error);
  }
});

assessmentsRouter.post("/baseline/submissions", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await submitBaselineAssessment(
      auth.tenantId,
      auth.userId,
      baselineSubmissionSchema.parse(request.body)
    );

    if (!result.ok) {
      response.status(409).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "BASELINE_ASSESSMENT_SUBMITTED",
      targetType: "AssessmentResult",
      targetId: result.result.id,
      metadata: {
        overallRisk: result.overallRisk,
        recommendedTopics: result.recommendedTopics
      }
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid assessment submission.", issues: error.issues });
      return;
    }

    next(error);
  }
});

assessmentsRouter.post(
  "/users/:userId/reset-baseline",
  requirePermission("users.update"),
  async (request, response, next) => {
    try {
      const auth = request.auth;

      if (!auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await resetLearnerBaseline(auth.tenantId, request.params.userId);

      await writeAuditLog({
        request,
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        actorEmail: auth.email,
        actorRoles: auth.roles,
        action: "LEARNER_BASELINE_RESET",
        targetType: "User",
        targetId: request.params.userId,
        metadata: result
      });

      response.json(result);
    } catch (error) {
      next(error);
    }
  }
);

assessmentsRouter.get("/me/risk", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json(await getMyRiskProfile(auth.tenantId, auth.userId));
  } catch (error) {
    next(error);
  }
});
