import { Router } from "express";
import { resolveCoreTopicKey } from "../learning/coreTopics.js";
import { CORE_SCENARIOS } from "./coreScenarios.js";
import { evaluateChoice, parseScenarioContent, toLearnerView } from "./simulationChoices.js";

const CORE_SCENARIO_IDS = new Set(CORE_SCENARIOS.map((scenario) => scenario.id));
import { ContentStatus, LearningEventType, NotificationType, SimulationAction, SimulationAttemptStatus } from "@prisma/client";
import { z, ZodError } from "zod";
import { randomUUID } from "crypto";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { getSimulationActionRiskSignal, recordLearningEvent } from "../learning/learningEvents.service.js";
import { createNotificationsForUsers } from "../notifications/notifications.service.js";

export const phishingRouter = Router();

// Public endpoint — no auth — logs click and redirects to app
phishingRouter.get("/click/:clickToken", async (request, response, next) => {
  try {
    const { clickToken } = request.params;
    const attempt = await prisma.simulationAttempt.findUnique({
      where: { clickToken },
      include: { template: true }
    });

    if (!attempt) {
      // Redirect to app even if token is invalid — don't expose that it's a fake
      response.redirect(`${env.frontendUrl}/app/simulations`);
      return;
    }

    // Record the click if not already clicked
    if (!attempt.clickedAt) {
      await prisma.simulationAttempt.update({
        where: { id: attempt.id },
        data: {
          clickedAt: new Date(),
          status: attempt.status === SimulationAttemptStatus.ASSIGNED
            ? SimulationAttemptStatus.STARTED
            : attempt.status
        }
      });

      await recordLearningEvent({
        tenantId: attempt.tenantId,
        userId: attempt.userId,
        eventType: LearningEventType.SIMULATION_OPENED,
        targetType: "SimulationTemplate",
        targetId: attempt.templateId,
        topic: attempt.template.topic,
        riskSignal: "bait_link_clicked",
        metadata: {
          attemptId: attempt.id,
          clickToken,
          title: attempt.template.title
        }
      });
    }

    // Auto-assign remediation run if the user doesn't already have one pending
    if (!attempt.clickedAt) {
      const existingRemediation = await prisma.simulationRun.findFirst({
        where: {
          tenantId: attempt.tenantId,
          userId: attempt.userId,
          runType: "REMEDIATION",
          attempts: { some: { completedAt: null } }
        }
      });

      if (!existingRemediation) {
        // Prefer templates on the same topic the user got caught on, then fill with related ones
        const sameTopicTemplates = await prisma.simulationTemplate.findMany({
          where: {
            status: ContentStatus.PUBLISHED,
            isPlatform: true,
            id: { not: attempt.templateId },
            topic: attempt.template.topic
          },
          orderBy: [{ difficulty: "asc" }, { title: "asc" }],
          take: 2
        });

        const fillCount = Math.max(0, 3 - sameTopicTemplates.length);
        const sameTopicIds = new Set(sameTopicTemplates.map((t) => t.id));
        const fillTemplates = fillCount > 0
          ? await prisma.simulationTemplate.findMany({
              where: {
                status: ContentStatus.PUBLISHED,
                isPlatform: true,
                id: { notIn: [attempt.templateId, ...Array.from(sameTopicIds)] }
              },
              orderBy: [{ difficulty: "asc" }, { title: "asc" }],
              take: fillCount
            })
          : [];

        const remediationTemplates = [...sameTopicTemplates, ...fillTemplates];

        if (remediationTemplates.length > 0) {
          const remRun = await prisma.simulationRun.create({
            data: {
              tenantId: attempt.tenantId,
              userId: attempt.userId,
              runType: "REMEDIATION",
              name: `Mandatory Training — ${attempt.template.topic}`
            }
          });

          await prisma.simulationAttempt.createMany({
            data: remediationTemplates.map((t, idx) => ({
              tenantId: attempt.tenantId,
              userId: attempt.userId,
              templateId: t.id,
              runId: remRun.id,
              stageIndex: idx,
              status: SimulationAttemptStatus.ASSIGNED,
              assignedAt: new Date()
            }))
          });

          await createNotificationsForUsers({
            tenantId: attempt.tenantId,
            userIds: [attempt.userId],
            type: NotificationType.SIMULATION_DUE,
            title: "Mandatory simulation training assigned",
            message: `You clicked a simulated phishing link. Complete ${remediationTemplates.length} mandatory scenario${remediationTemplates.length > 1 ? "s" : ""} to strengthen your awareness.`,
            targetUrl: "/app/simulations",
            dedupeKeyPrefix: `remediation:${attempt.id}:${randomUUID()}`,
            metadata: { runId: remRun.id, runType: "REMEDIATION", topic: attempt.template.topic }
          });
        }
      }
    }

    // Redirect to app with "caught" signal
    const redirectUrl = new URL("/app/simulations", env.frontendUrl);
    redirectUrl.searchParams.set("caught", "1");
    if (attempt.runId) redirectUrl.searchParams.set("run", attempt.runId);
    response.redirect(redirectUrl.toString());
  } catch (error) {
    next(error);
  }
});

const simulationEventSchema = z
  .object({
    simulationId: z.string().min(2),
    attemptId: z.string().optional(),
    // Email scenarios are answered with an action, the other formats with a choice.
    action: z.nativeEnum(SimulationAction).optional(),
    choiceId: z.string().min(1).optional()
  })
  .refine((value) => value.action !== undefined || value.choiceId !== undefined, {
    message: "Provide an action or a choiceId."
  });

// What the Lab needs to show a scenario: its core topic, its format, and (for the
// non-email formats) the screen and the choices, without which choice is safe.
function scenarioFields(template: {
  id: string;
  topic: string;
  topicKey: string | null;
  format: string;
  content: unknown;
}) {
  const content = template.format === "EMAIL" ? null : parseScenarioContent(template.content);
  return {
    topicKey: template.topicKey ?? resolveCoreTopicKey(template.topic),
    // The one scenario per topic the Lab's topic cards open.
    isCore: CORE_SCENARIO_IDS.has(template.id),
    format: template.format,
    screen: content ? toLearnerView(content) : null
  };
}

// Public endpoint — no auth — logs in-email report click and redirects to app
phishingRouter.get("/report/:clickToken", async (request, response, next) => {
  try {
    const { clickToken } = request.params;
    const attempt = await prisma.simulationAttempt.findUnique({
      where: { clickToken },
      include: { template: true }
    });

    if (!attempt) {
      response.redirect(`${env.frontendUrl}/app/simulations?reported=1`);
      return;
    }

    // Only process if not already handled (idempotent)
    if (!attempt.reportedAt && !attempt.clickedAt) {
      const now = new Date();
      const riskDelta = -10;

      const existingRisk = await prisma.riskScore.findUnique({
        where: {
          tenantId_userId_topic: {
            tenantId: attempt.tenantId,
            userId: attempt.userId,
            topic: attempt.template.topic
          }
        }
      });
      const nextRiskScore = clampRiskScore((existingRisk?.score ?? 45) + riskDelta);

      await prisma.$transaction(async (tx) => {
        await tx.simulationAttempt.update({
          where: { id: attempt.id },
          data: {
            reportedAt: now,
            status: SimulationAttemptStatus.COMPLETED,
            outcome: SimulationAction.REPORTED,
            riskDelta,
            feedback: "Good catch. You correctly identified and reported a suspicious email directly from your inbox.",
            completedAt: now
          }
        });

        await tx.riskScore.upsert({
          where: {
            tenantId_userId_topic: {
              tenantId: attempt.tenantId,
              userId: attempt.userId,
              topic: attempt.template.topic
            }
          },
          create: {
            tenantId: attempt.tenantId,
            userId: attempt.userId,
            topic: attempt.template.topic,
            score: nextRiskScore,
            reason: "Reported simulated phishing email from inbox"
          },
          update: {
            score: nextRiskScore,
            reason: "Reported simulated phishing email from inbox"
          }
        });

        await tx.simulationEvent.create({
          data: {
            tenantId: attempt.tenantId,
            userId: attempt.userId,
            attemptId: attempt.id,
            templateId: attempt.templateId,
            action: SimulationAction.REPORTED,
            topic: attempt.template.topic,
            riskDelta,
            riskScore: nextRiskScore,
            recommendation: "Good catch. You correctly identified and reported a suspicious email directly from your inbox.",
            metadata: {
              source: "email_report_link",
              clickToken,
              templateTitle: attempt.template.title
            }
          }
        });
      });

      await writeAuditLog({
        request,
        tenantId: attempt.tenantId,
        actorUserId: attempt.userId,
        action: "PHISHING_SIMULATION_REPORTED_FROM_EMAIL",
        targetType: "SimulationAttempt",
        targetId: attempt.id,
        outcome: "SUCCESS",
        metadata: {
          templateId: attempt.templateId,
          topic: attempt.template.topic,
          riskDelta,
          riskScore: nextRiskScore,
          source: "email_report_link"
        }
      });

      await recordLearningEvent({
        tenantId: attempt.tenantId,
        userId: attempt.userId,
        eventType: LearningEventType.SIMULATION_ACTION,
        targetType: "SimulationTemplate",
        targetId: attempt.templateId,
        topic: attempt.template.topic,
        riskSignal: "simulation_reported",
        metadata: {
          attemptId: attempt.id,
          action: "REPORTED",
          source: "email_report_link",
          title: attempt.template.title,
          riskDelta,
          riskScore: nextRiskScore
        }
      });
    }

    response.redirect(`${env.frontendUrl}/app/simulations?reported=1`);
  } catch (error) {
    next(error);
  }
});

phishingRouter.use(requireAuth);

phishingRouter.get("/remediation-status", async (request, response, next) => {
  try {
    const auth = request.auth;
    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const pendingRun = await prisma.simulationRun.findFirst({
      where: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        runType: "REMEDIATION",
        attempts: { some: { completedAt: null } }
      },
      include: {
        _count: { select: { attempts: { where: { completedAt: null } } } }
      },
      orderBy: { createdAt: "desc" }
    });

    response.json({
      hasPendingRemediation: Boolean(pendingRun),
      pendingRunId: pendingRun?.id ?? null,
      pendingRunName: pendingRun?.name ?? null,
      pendingStagesLeft: pendingRun?._count.attempts ?? 0
    });
  } catch (error) {
    next(error);
  }
});

phishingRouter.get("/simulations", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const now = new Date();

    // Load all attempts assigned to this user (including run-grouped ones)
    const attempts = await prisma.simulationAttempt.findMany({
      where: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        assignedAt: { lte: now }
      },
      include: {
        template: true,
        run: true
      },
      orderBy: [{ assignedAt: "asc" }, { stageIndex: "asc" }]
    });

    // Deduplicate: keep the latest attempt per templateId (user may have retried)
    const latestByTemplate = new Map<string, typeof attempts[number]>();
    for (const attempt of attempts) {
      const existing = latestByTemplate.get(attempt.templateId);
      if (!existing || attempt.assignedAt > existing.assignedAt) {
        latestByTemplate.set(attempt.templateId, attempt);
      }
    }

    // Group by runId — null runId = standalone simulation
    const runMap = new Map<string, typeof attempts>();
    for (const attempt of latestByTemplate.values()) {
      const key = attempt.runId ?? `standalone:${attempt.templateId}`;
      if (!runMap.has(key)) runMap.set(key, []);
      runMap.get(key)!.push(attempt);
    }

    // Sort stages within each run
    for (const stages of runMap.values()) {
      stages.sort((a, b) => a.stageIndex - b.stageIndex);
    }

    // Sort: remediation runs first, then by assignedAt desc
    const runGroups = Array.from(runMap.entries()).sort(([, a], [, b]) => {
      const aIsRem = a[0].run?.runType === "REMEDIATION" ? 0 : 1;
      const bIsRem = b[0].run?.runType === "REMEDIATION" ? 0 : 1;
      if (aIsRem !== bIsRem) return aIsRem - bIsRem;
      return b[0].assignedAt.getTime() - a[0].assignedAt.getTime();
    });

    const simulations = runGroups.flatMap(([, stages]) =>
      stages.map((attempt, indexInRun) => ({
        id: attempt.id,
        templateId: attempt.templateId,
        title: attempt.template.title,
        topic: attempt.template.topic,
        difficulty: attempt.template.difficulty,
        status: attempt.status,
        reason: attempt.template.reason,
        scenario: attempt.template.scenario,
        riskTags: attempt.template.riskTags,
        ...scenarioFields(attempt.template),
        lastAction: attempt.outcome ?? null,
        completedAt: attempt.completedAt?.toISOString() ?? null,
        runId: attempt.runId ?? null,
        runName: attempt.run?.name ?? null,
        runType: attempt.run?.runType ?? "PRACTICE",
        stageIndex: attempt.stageIndex,
        totalInRun: stages.length,
        isLocked: stages.slice(0, indexInRun).some((s) => !s.completedAt)
      }))
    );

    // Also include platform templates with no attempts for discovery (standalone mode)
    const assignedTemplateIds = new Set(latestByTemplate.keys());
    const platformTemplates = await prisma.simulationTemplate.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        isPlatform: true,
        id: { notIn: Array.from(assignedTemplateIds) }
      },
      orderBy: [{ difficulty: "asc" }, { title: "asc" }],
      take: 12
    });

    const discovery = platformTemplates.map((template, index) => ({
      id: template.id,
      templateId: template.id,
      title: template.title,
      topic: template.topic,
      difficulty: template.difficulty,
      status: index === 0 ? "ASSIGNED" : "AVAILABLE",
      reason: template.reason,
      scenario: template.scenario,
      riskTags: template.riskTags,
      ...scenarioFields(template),
      lastAction: null,
      completedAt: null,
      runId: null,
      runName: null,
      runType: "PRACTICE",
      stageIndex: 0,
      totalInRun: 1,
      isLocked: false
    }));

    response.json({
      simulations: [...simulations, ...discovery]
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

    // Non-email scenarios are answered by picking one of their choices.
    const scenarioContent = simulation.format === "EMAIL" ? null : parseScenarioContent(simulation.content);
    const chosen = scenarioContent && input.choiceId ? evaluateChoice(scenarioContent, input.choiceId) : null;

    if (scenarioContent && !chosen) {
      response.status(400).json({ message: "Choose one of the options for this scenario." });
      return;
    }

    if (!scenarioContent && input.action === undefined) {
      response.status(400).json({ message: "This scenario needs an action." });
      return;
    }

    const action = chosen
      ? chosen.choice.safe
        ? SimulationAction.SAFE_CHOICE
        : SimulationAction.RISKY_CHOICE
      : (input.action as SimulationAction);
    const riskDelta = chosen ? chosen.choice.riskDelta : getRiskDelta(action);
    const recommendation = chosen ? chosen.choice.explain : getRecommendation(action);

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
          reason: `Simulation action: ${action}`
        },
        update: {
          score: nextRiskScore,
          reason: `Simulation action: ${action}`
        }
      });
      const completedAttempt = await tx.simulationAttempt.update({
        where: { id: attempt.id },
        data: {
          status: SimulationAttemptStatus.COMPLETED,
          outcome: action,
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
          action: action,
          topic: simulation.topic,
          riskDelta,
          riskScore: risk.score,
          recommendation,
          metadata: {
            templateTitle: simulation.title,
            difficulty: simulation.difficulty,
            previousRiskScore: existingRisk?.score ?? null,
            choiceId: chosen?.choice.id ?? null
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
      outcome: action === "REPORTED" || action === "SAFE_CHOICE" ? "SUCCESS" : "FAILURE",
      metadata: {
        action: action,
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
      riskSignal: getSimulationActionRiskSignal(action),
      metadata: {
        simulationId: simulation.id,
        attemptId: result.attempt.id,
        action: action,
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
      risk: result.risk,
      // For the non-email scenarios: whether the answer was safe, and why each option is or isn't.
      choice: chosen
        ? {
            id: chosen.choice.id,
            safe: chosen.choice.safe,
            takeaway: chosen.takeaway,
            options: chosen.reveal
          }
        : null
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
  if (action === SimulationAction.REPORTED || action === SimulationAction.SAFE_CHOICE) return -10;
  if (action === SimulationAction.RISKY_CHOICE) return 12;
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
