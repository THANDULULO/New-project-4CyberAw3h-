import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import {
  baselineSubmissionSchema,
  getBaselineAssessment,
  getMyRiskProfile,
  submitBaselineAssessment
} from "./assessments.service.js";

export const assessmentsRouter = Router();

assessmentsRouter.use(requireAuth);

assessmentsRouter.get("/baseline", async (_request, response, next) => {
  try {
    response.json(await getBaselineAssessment());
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

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid assessment submission.", issues: error.issues });
      return;
    }

    next(error);
  }
});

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

