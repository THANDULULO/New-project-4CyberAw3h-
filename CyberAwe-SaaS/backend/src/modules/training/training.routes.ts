import { Router } from "express";
import { LearningEventType, Role } from "@prisma/client";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { hasRole } from "../security/authorization.js";
import { getLearnLibrary } from "./learnVideos.service.js";
import {
  getContentCompletionRiskSignal,
  getQuizSubmissionRiskSignal,
  recordLearningEvent
} from "../learning/learningEvents.service.js";
import {
  completeTrainingAssignment,
  getAssignmentQuiz,
  getMyTrainingAssignments,
  markAssignmentContentViewed,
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

// Educational videos, documents, slides and links uploaded by the platform owner. Visible to every learner,
// but not to institution admins (their workspace is for administering, and the
// videos are learner-facing). Enforced here, not just by hiding the nav item.
trainingRouter.get("/learn", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    if (hasRole(request.auth, Role.TENANT_ADMIN)) {
      response.status(403).json({ message: "The Learn library is available to learners, not workspace admins." });
      return;
    }

    response.json(await getLearnLibrary(tenantId, userId));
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

    await recordLearningEvent({
      tenantId,
      userId,
      eventType: LearningEventType.CONTENT_COMPLETED,
      targetType: "CampaignAssignment",
      targetId: result.assignment.id,
      topic: result.assignment.campaign.contentModule?.topic ?? result.assignment.campaign.name,
      riskSignal: getContentCompletionRiskSignal(),
      metadata: {
        campaignId: result.assignment.campaignId,
        campaignName: result.assignment.campaign.name,
        moduleTitle: result.assignment.campaign.contentModule?.title ?? null,
        source: "manual_training_completion"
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

    const contentModule = result.assignment.campaign.contentModule;

    if (!result.contentViewed) {
      await recordLearningEvent({
        tenantId,
        userId,
        eventType: LearningEventType.CONTENT_STARTED,
        targetType: "CampaignAssignment",
        targetId: result.assignment.id,
        topic: contentModule?.topic ?? result.assignment.campaign.name,
        riskSignal: "content_review_started",
        metadata: {
          campaignId: result.assignment.campaignId,
          campaignName: result.assignment.campaign.name,
          moduleTitle: contentModule?.title ?? null
        }
      });
    }

    response.json({
      assignment: result.assignment,
      attempts: result.attempts,
      contentViewed: result.contentViewed,
      questions: result.questions,
      passScore: result.passScore
    });
  } catch (error) {
    next(error);
  }
});

trainingRouter.post("/assignments/:assignmentId/content-viewed", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await markAssignmentContentViewed(tenantId, userId, request.params.assignmentId);

    if (!result.ok) {
      response.status(404).json({ message: result.reason });
      return;
    }

    const contentModule = result.assignment.campaign.contentModule;

    await recordLearningEvent({
      tenantId,
      userId,
      eventType: LearningEventType.QUIZ_OPENED,
      targetType: "CampaignAssignment",
      targetId: result.assignment.id,
      topic: contentModule?.topic ?? result.assignment.campaign.name,
      riskSignal: "quiz_opened",
      metadata: {
        campaignId: result.assignment.campaignId,
        campaignName: result.assignment.campaign.name,
        moduleTitle: contentModule?.title ?? null,
        questionCount: result.questions.length
      }
    });

    response.json({
      assignment: result.assignment,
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

    const input = submitQuizSchema.parse(request.body);
    const result = await submitAssignmentQuiz({
      tenantId,
      userId,
      assignmentId: request.params.assignmentId,
      input
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    const contentModule = result.assignment.campaign.contentModule;
    const durationSeconds = input.durationSeconds ?? null;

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

    await recordLearningEvent({
      tenantId,
      userId,
      eventType: LearningEventType.QUIZ_SUBMITTED,
      targetType: "QuizAttempt",
      targetId: result.attempt.id,
      topic: contentModule?.topic ?? result.assignment.campaign.name,
      durationSeconds,
      riskSignal: getQuizSubmissionRiskSignal({
        durationSeconds,
        passed: result.result.passed
      }),
      metadata: {
        assignmentId: request.params.assignmentId,
        campaignId: result.assignment.campaignId,
        campaignName: result.assignment.campaign.name,
        moduleTitle: contentModule?.title ?? null,
        score: result.result.score,
        passed: result.result.passed,
        weakTopics: result.result.weakTopics
      }
    });

    if (result.result.passed) {
      await recordLearningEvent({
        tenantId,
        userId,
        eventType: LearningEventType.CONTENT_COMPLETED,
        targetType: "CampaignAssignment",
        targetId: result.assignment.id,
        topic: contentModule?.topic ?? result.assignment.campaign.name,
        durationSeconds,
        riskSignal: getContentCompletionRiskSignal(durationSeconds),
        metadata: {
          assignmentId: request.params.assignmentId,
          campaignId: result.assignment.campaignId,
          campaignName: result.assignment.campaign.name,
          moduleTitle: contentModule?.title ?? null,
          completionSource: "quiz_passed"
        }
      });
    }

    response.status(201).json({
      assignment: result.assignment,
      attempt: result.attempt,
      result: result.result
    });
  } catch (error) {
    next(error);
  }
});
