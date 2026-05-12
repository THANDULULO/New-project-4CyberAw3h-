import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { completeTrainingAssignment, getMyTrainingAssignments } from "./training.service.js";

export const trainingRouter = Router();

trainingRouter.use(requireAuth);

trainingRouter.get("/me", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json({ assignments: await getMyTrainingAssignments(tenantId, userId) });
  } catch (error) {
    next(error);
  }
});

trainingRouter.post("/assignments/:assignmentId/complete", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await completeTrainingAssignment({
      tenantId,
      userId,
      assignmentId: request.params.assignmentId
    });

    if (!result.ok) {
      response.status(404).json({ message: result.reason });
      return;
    }

    response.json({ assignment: result.assignment });
  } catch (error) {
    next(error);
  }
});
