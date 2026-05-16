import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  completeTrainingAssignment,
  getAssignmentQuiz,
  getMyTrainingAssignments,
  submitAssignmentQuiz,
  submitQuizSchema
} from "./training.service.js";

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

    await writeAuditLog({
      request,
      tenantId,
      actorUserId: userId,
      actorEmail: request.auth?.email,
      actorRoles: request.auth?.roles,
      action: "TRAINING_ASSIGNMENT_COMPLETED",
      targetType: "CampaignAssignment",
      targetId: result.assignment.id,
      metadata: {
        campaignId: result.assignment.campaignId
      }
    });

    response.json({ assignment: result.assignment });
  } catch (error) {
    next(error);
  }
});

trainingRouter.get("/assignments/:assignmentId/quiz", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await getAssignmentQuiz(tenantId, userId, request.params.assignmentId);

    if (!result.ok) {
      response.status(404).json({ message: result.reason });
      return;
    }

    response.json({
      assignment: result.assignment,
      attempts: result.attempts,
      questions: result.questions,
      passScore: result.passScore
    });
  } catch (error) {
    next(error);
  }
});

trainingRouter.post("/assignments/:assignmentId/quiz-attempts", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await submitAssignmentQuiz({
      tenantId,
      userId,
      assignmentId: request.params.assignmentId,
      input: submitQuizSchema.parse(request.body)
    });

    if (!result.ok) {
      response.status(404).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId,
      actorUserId: userId,
      actorEmail: request.auth?.email,
      actorRoles: request.auth?.roles,
      action: "TRAINING_QUIZ_ATTEMPT_SUBMITTED",
      targetType: "QuizAttempt",
      targetId: result.attempt.id,
      outcome: result.result.passed ? "SUCCESS" : "FAILURE",
      metadata: {
        assignmentId: request.params.assignmentId,
        score: result.result.score,
        passed: result.result.passed,
        weakTopics: result.result.weakTopics
      }
    });

    response.status(201).json({
      assignment: result.assignment,
      attempt: result.attempt,
      result: result.result
    });
  } catch (error) {
    next(error);
  }
});
