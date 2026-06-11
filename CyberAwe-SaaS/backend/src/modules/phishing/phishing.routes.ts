import { Router } from "express";
import { ContentStatus, LearningEventType, SimulationAction, SimulationAttemptStatus } from "@prisma/client";
import { z, ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { getSimulationActionRiskSignal, recordLearningEvent } from "../learning/learningEvents.service.js";

const createSimulationTemplateSchema = z.object({
  title: z.string().min(3).max(160),
  topic: z.string().min(2).max(80),
  difficulty: z.string().min(3).max(40).default("FOUNDATIONAL"),
  scenario: z.string().min(20).max(3000),
  reason: z.string().min(10).max(600),
  riskTags: z
    .string()
    .transform((value) => value.split(",").map((tag) => tag.trim()).filter(Boolean))
    .or(z.array(z.string()))
    .default([]),
  status: z.nativeEnum(ContentStatus).default(ContentStatus.DRAFT)
});

const updateSimulationTemplateSchema = createSimulationTemplateSchema;

export const phishingRouter = Router();

const simulationEventSchema = z.object({
  simulationId: z.string().min(2),
  action: z.nativeEnum(SimulationAction)
});

// ─── Admin simulation template management ────────────────────────────────────

phishingRouter.get(
  "/admin/templates",
  requireAuth,
  requirePermission("content.tenant.read"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const templates = await prisma.simulationTemplate.findMany({
        where: {
          OR: [{ tenantId }, { isPlatform: true }]
        },
        orderBy: [{ isPlatform: "asc" }, { updatedAt: "desc" }]
      });

      response.json({ templates });
    } catch (error) {
      next(error);
    }
  }
);

phishingRouter.post(
  "/admin/templates",
  requireAuth,
  requirePermission("content.tenant.write"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = createSimulationTemplateSchema.parse(request.body);
      const template = await prisma.simulationTemplate.create({
        data: {
          tenantId,
          isPlatform: false,
          title: input.title,
          topic: input.topic,
          difficulty: input.difficulty,
          scenario: input.scenario,
          reason: input.reason,
          riskTags: input.riskTags as string[],
          status: input.status,
          createdById: request.auth?.userId ?? null
        }
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "SIMULATION_TEMPLATE_CREATED",
        targetType: "SimulationTemplate",
        targetId: template.id,
        metadata: {
          title: template.title,
          topic: template.topic,
          status: template.status
        }
      });

      response.status(201).json({ template });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid simulation template payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

phishingRouter.put(
  "/admin/templates/:templateId",
  requireAuth,
  requirePermission("content.tenant.write"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const existing = await prisma.simulationTemplate.findFirst({
        where: { id: request.params.templateId, tenantId, isPlatform: false }
      });

      if (!existing) {
        response.status(404).json({ message: "Simulation template not found." });
        return;
      }

      const input = updateSimulationTemplateSchema.parse(request.body);
      const template = await prisma.simulationTemplate.update({
        where: { id: existing.id },
        data: {
          title: input.title,
          topic: input.topic,
          difficulty: input.difficulty,
          scenario: input.scenario,
          reason: input.reason,
          riskTags: input.riskTags as string[],
          status: input.status
        }
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "SIMULATION_TEMPLATE_UPDATED",
        targetType: "SimulationTemplate",
        targetId: template.id,
        metadata: {
          title: template.title,
          status: template.status
        }
      });

      response.json({ template });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid simulation template payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

// ─── Learner simulation endpoints ─────────────────────────────────────────────

phishingRouter.use(requireAuth);

phishingRouter.get("/simulations", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const templates = await prisma.simulationTemplate.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        OR: [{ tenantId: auth.tenantId }, { isPlatform: true }]
      },
      orderBy: [{ tenantId: "desc" }, { difficulty: "asc" }, { title: "asc" }]
    });
    const attempts = await prisma.simulationAttempt.findMany({
      where: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        templateId: { in: templates.map((template) => template.id) }
      },
      orderBy: { assignedAt: "desc" }
    });
    const latestAttemptByTemplate = new Map<string, (typeof attempts)[number]>();

    attempts.forEach((attempt) => {
      if (!latestAttemptByTemplate.has(attempt.templateId)) {
        latestAttemptByTemplate.set(attempt.templateId, attempt);
      }
    });

    response.json({
      simulations: templates.map((template, index) => {
        const latestAttempt = latestAttemptByTemplate.get(template.id);
        return {
          id: template.id,
          title: template.title,
          topic: template.topic,
          difficulty: template.difficulty,
          status: latestAttempt?.status ?? (index === 0 ? "ASSIGNED" : "AVAILABLE"),
          reason: template.reason,
          scenario: template.scenario,
          riskTags: template.riskTags,
          lastAction: latestAttempt?.outcome ?? null,
          completedAt: latestAttempt?.completedAt ?? null
        };
      })
    });
  } catch (error) {
    next(error);
  }
});

phishingRouter.post("/simulations/:simulationId/open", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const simulation = await prisma.simulationTemplate.findFirst({
      where: {
        id: request.params.simulationId,
        status: ContentStatus.PUBLISHED,
        OR: [{ tenantId: auth.tenantId }, { isPlatform: true }]
      }
    });

    if (!simulation) {
      response.status(404).json({ message: "Simulation scenario not found." });
      return;
    }

    const now = new Date();
    const latestAttempt = await prisma.simulationAttempt.findFirst({
      where: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        templateId: simulation.id
      },
      orderBy: { assignedAt: "desc" }
    });
    const attempt =
      !latestAttempt || latestAttempt.status === SimulationAttemptStatus.COMPLETED
        ? await prisma.simulationAttempt.create({
            data: {
              tenantId: auth.tenantId,
              userId: auth.userId,
              templateId: simulation.id,
              status: SimulationAttemptStatus.STARTED,
              startedAt: now
            }
          })
        : await prisma.simulationAttempt.update({
            where: { id: latestAttempt.id },
            data: {
              status: SimulationAttemptStatus.STARTED,
              startedAt: latestAttempt.startedAt ?? now
            }
          });

    await recordLearningEvent({
      tenantId: auth.tenantId,
      userId: auth.userId,
      eventType: LearningEventType.SIMULATION_OPENED,
      targetType: "SimulationTemplate",
      targetId: simulation.id,
      topic: simulation.topic,
      riskSignal: "simulation_opened",
      metadata: {
        attemptId: attempt.id,
        title: simulation.title,
        difficulty: simulation.difficulty,
        riskTags: simulation.riskTags
      }
    });

    response.json({ attempt });
  } catch (error) {
    next(error);
  }
});

phishingRouter.post("/simulations/events", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = simulationEventSchema.parse(request.body);
    const simulation = await prisma.simulationTemplate.findFirst({
      where: {
        id: input.simulationId,
        status: ContentStatus.PUBLISHED,
        OR: [{ tenantId: auth.tenantId }, { isPlatform: true }]
      }
    });

    if (!simulation) {
      response.status(404).json({ message: "Simulation scenario not found." });
      return;
    }

    const riskDelta = getRiskDelta(input.action);
    const recommendation = getRecommendation(input.action);

    const result = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const latestAttempt = await tx.simulationAttempt.findFirst({
        where: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          templateId: simulation.id
        },
        orderBy: { assignedAt: "desc" }
      });
      const attempt =
        !latestAttempt || latestAttempt.status === SimulationAttemptStatus.COMPLETED
          ? await tx.simulationAttempt.create({
              data: {
                tenantId: auth.tenantId,
                userId: auth.userId,
                templateId: simulation.id,
                status: SimulationAttemptStatus.STARTED,
                startedAt: now
              }
            })
          : await tx.simulationAttempt.update({
              where: { id: latestAttempt.id },
              data: {
                status: SimulationAttemptStatus.STARTED,
                startedAt: latestAttempt.startedAt ?? now
              }
            });
      const existingRisk = await tx.riskScore.findUnique({
        where: {
          tenantId_userId_topic: {
            tenantId: auth.tenantId,
            userId: auth.userId,
            topic: simulation.topic
          }
        }
      });
      const nextRiskScore = clampRiskScore((existingRisk?.score ?? 45) + riskDelta);
      const risk = await tx.riskScore.upsert({
        where: {
          tenantId_userId_topic: {
            tenantId: auth.tenantId,
            userId: auth.userId,
            topic: simulation.topic
          }
        },
        create: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          topic: simulation.topic,
          score: nextRiskScore,
          reason: `Simulation action: ${input.action}`
        },
        update: {
          score: nextRiskScore,
          reason: `Simulation action: ${input.action}`
        }
      });
      const completedAttempt = await tx.simulationAttempt.update({
        where: { id: attempt.id },
        data: {
          status: SimulationAttemptStatus.COMPLETED,
          outcome: input.action,
          riskDelta,
          feedback: recommendation,
          completedAt: now
        }
      });
      const event = await tx.simulationEvent.create({
        data: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          attemptId: completedAttempt.id,
          templateId: simulation.id,
          action: input.action,
          topic: simulation.topic,
          riskDelta,
          riskScore: risk.score,
          recommendation,
          metadata: {
            templateTitle: simulation.title,
            difficulty: simulation.difficulty,
            previousRiskScore: existingRisk?.score ?? null
          }
        }
      });

      return { attempt: completedAttempt, event, risk };
    });

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "PHISHING_SIMULATION_EVENT_RECORDED",
      targetType: "SimulationTemplate",
      targetId: input.simulationId,
      outcome: input.action === "REPORTED" ? "SUCCESS" : "FAILURE",
      metadata: {
        action: input.action,
        topic: simulation.topic,
        attemptId: result.attempt.id,
        eventId: result.event.id,
        riskDelta,
        riskScore: result.risk.score
      }
    });

    await recordLearningEvent({
      tenantId: auth.tenantId,
      userId: auth.userId,
      eventType: LearningEventType.SIMULATION_ACTION,
      targetType: "SimulationEvent",
      targetId: result.event.id,
      topic: simulation.topic,
      riskSignal: getSimulationActionRiskSignal(input.action),
      metadata: {
        simulationId: simulation.id,
        attemptId: result.attempt.id,
        action: input.action,
        title: simulation.title,
        difficulty: simulation.difficulty,
        riskDelta,
        riskScore: result.risk.score,
        recommendation
      }
    });

    response.json({
      recommendation,
      attempt: result.attempt,
      event: result.event,
      risk: result.risk
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid simulation event.", issues: error.issues });
      return;
    }

    next(error);
  }
});

function getRiskDelta(action: SimulationAction) {
  if (action === SimulationAction.REPORTED) return -10;
  if (action === SimulationAction.CLICKED_LINK) return 12;
  if (action === SimulationAction.SUBMITTED_CREDENTIALS) return 24;
  return 4;
}

function getRecommendation(action: SimulationAction) {
  if (action === SimulationAction.REPORTED) {
    return "Good response. Keep reporting suspicious messages even when uncertain.";
  }

  if (action === SimulationAction.SUBMITTED_CREDENTIALS) {
    return "Credential submission is a critical signal. Review verification, MFA prompts, and reporting steps immediately.";
  }

  if (action === SimulationAction.CLICKED_LINK) {
    return "Review sender verification and link inspection before interacting with future messages.";
  }

  return "Ignoring suspicious messages leaves risk unresolved. Report uncertain messages so the security team can respond.";
}

function clampRiskScore(score: number) {
  return Math.max(0, Math.min(100, score));
}
