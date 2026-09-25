import { Router } from "express";
import { LearningEventType } from "@prisma/client";
import { z, ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  buildBehaviorEvidenceAnalytics,
  buildPersonalizedLearningInsights,
  getContentCompletionRiskSignal,
  recordLearningEvent
} from "../learning/learningEvents.service.js";
import { buildAdaptiveRiskProfile } from "../risk/riskEngine.js";
import { getDepartmentScope, requirePermission } from "../security/authorization.js";
import { getThreatFeed } from "../threats/threats.service.js";
import {
  calculateEngagementScore,
  calculatePhishingClickRate,
  calculateReadinessScore,
  calculateReportResponseRate
} from "./readiness.js";

export const analyticsRouter = Router();

const learnerEventSchema = z.object({
  eventType: z.enum(["CONTENT_STARTED", "CONTENT_COMPLETED", "AUDIO_BRIEFING_PLAYED"]),
  targetType: z.string().trim().min(1).max(80).optional(),
  targetId: z.string().trim().min(1).max(160).optional(),
  topic: z.string().trim().min(1).max(120).optional(),
  durationSeconds: z.number().int().min(0).max(24 * 60 * 60).optional(),
  metadata: z.record(z.unknown()).optional()
});

analyticsRouter.use(requireAuth);

analyticsRouter.post("/me/events", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = learnerEventSchema.parse(request.body);
    const event = await recordLearningEvent({
      tenantId: auth.tenantId,
      userId: auth.userId,
      eventType: input.eventType as LearningEventType,
      targetType: input.targetType,
      targetId: input.targetId,
      topic: input.topic,
      durationSeconds: input.durationSeconds,
      riskSignal:
        input.eventType === "CONTENT_COMPLETED"
          ? getContentCompletionRiskSignal(input.durationSeconds)
          : input.eventType.toLowerCase(),
      metadata: (input.metadata ?? {}) as Record<string, unknown>
    });

    response.status(201).json({ event });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid learning event.", issues: error.issues });
      return;
    }

    next(error);
  }
});

analyticsRouter.get(
  "/dashboard",
  requireAuth,
  requirePermission("analytics.read"),
  async (request, response, next) => {
    try {
      const auth = request.auth;

      if (!auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const tenantId = auth.tenantId;
      const departmentScopeId = getDepartmentScope(auth, "analytics.read");

      if (departmentScopeId === undefined) {
        response.status(403).json({ message: "Department manager account is not assigned to a department." });
        return;
      }

      const userWhere = {
        tenantId,
        ...(departmentScopeId ? { departmentId: departmentScopeId } : {})
      };
      const userRelationWhere = departmentScopeId ? { user: { departmentId: departmentScopeId } } : {};
      const campaignWhere = departmentScopeId
        ? {
            tenantId,
            assignments: {
              some: {
                user: {
                  departmentId: departmentScopeId
                }
              }
            }
          }
        : { tenantId };

      const [
        users,
        departments,
        riskScores,
        campaignAssignments,
        campaigns,
        quizAttempts,
        gameSessions,
        simulationEvents,
        learningEvents,
        assessmentResults
      ] = await Promise.all([
        prisma.user.findMany({
          where: userWhere,
          include: {
            department: true,
            roleAssignments: true,
            riskScores: true
          }
        }),
        prisma.department.findMany({
          where: {
            tenantId,
            ...(departmentScopeId ? { id: departmentScopeId } : {})
          },
          orderBy: { name: "asc" }
        }),
        prisma.riskScore.findMany({ where: { tenantId, ...userRelationWhere } }),
        prisma.campaignAssignment.findMany({
          where: { tenantId, ...userRelationWhere },
          include: {
            user: {
              select: {
                id: true,
                departmentId: true,
                institutionCategory: true
              }
            },
            campaign: {
              select: {
                id: true,
                name: true,
                status: true,
                dueDate: true,
                contentModule: {
                  select: {
                    title: true,
                    topic: true
                  }
                }
              }
            }
          }
        }),
        prisma.campaign.findMany({
          where: campaignWhere,
          include: {
            contentModule: true,
            assignments: {
              where: userRelationWhere,
              include: {
                user: {
                  select: {
                    departmentId: true
                  }
                }
              }
            }
          },
          orderBy: { updatedAt: "desc" }
        }),
        prisma.quizAttempt.findMany({
          where: { tenantId, ...userRelationWhere },
          orderBy: { createdAt: "desc" },
          take: 250
        }),
        prisma.gameSession.findMany({
          where: { tenantId, completedAt: { not: null }, ...userRelationWhere },
          include: {
            telemetryEventRows: {
              orderBy: { sequence: "asc" },
              select: {
                eventType: true,
                behavior: true,
                topic: true,
                severity: true,
                riskDelta: true,
                reason: true,
                timestampOffsetMs: true,
                createdAt: true
              }
            },
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
                departmentId: true,
                department: {
                  select: {
                    id: true,
                    name: true
                  }
                }
              }
            }
          },
          orderBy: { completedAt: "desc" },
          take: 250
        }),
        prisma.simulationEvent.findMany({
          where: { tenantId, ...userRelationWhere },
          orderBy: { createdAt: "desc" },
          take: 250
        }),
        prisma.learningEvent.findMany({
          where: { tenantId, ...userRelationWhere },
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
                departmentId: true,
                department: {
                  select: {
                    id: true,
                    name: true
                  }
                }
              }
            }
          },
          orderBy: { createdAt: "desc" },
          take: 600
        }),
        prisma.assessmentResult.findMany({
          where: { tenantId, ...userRelationWhere },
          orderBy: { createdAt: "desc" },
          take: 250
        })
      ]);

      const tenantRiskProfile = buildAdaptiveRiskProfile({
        riskScores,
        assessmentResults,
        quizAttempts,
        gameSessions,
        simulationEvents
      });
      // Group each evidence array by userId once (O(n)) instead of re-scanning the
      // full array per user inside the map below (O(users * n)) - at a few thousand
      // users this turned a single request into millions of array comparisons.
      const assessmentResultsByUser = groupByUserId(assessmentResults);
      const quizAttemptsByUser = groupByUserId(quizAttempts);
      const gameSessionsByUser = groupByUserId(gameSessions);
      const simulationEventsByUser = groupByUserId(simulationEvents);
      const userRiskProfiles = users.map((user) => {
        const profile = buildAdaptiveRiskProfile({
          riskScores: user.riskScores,
          assessmentResults: assessmentResultsByUser.get(user.id) ?? [],
          quizAttempts: quizAttemptsByUser.get(user.id) ?? [],
          gameSessions: gameSessionsByUser.get(user.id) ?? [],
          simulationEvents: simulationEventsByUser.get(user.id) ?? []
        });

        return {
          user,
          averageRisk: profile.overallRisk
        };
      });
      // Same fix one level up: the department breakdown below used to re-filter the
      // full userRiskProfiles/campaignAssignments arrays once per department
      // (O(departments * users)). Pre-group once instead.
      const userRiskProfilesByDepartment = groupBy(userRiskProfiles, (profile) => profile.user.departmentId);
      const campaignAssignmentsByDepartment = groupBy(campaignAssignments, (assignment) => assignment.user.departmentId);
      const completionRate =
        campaignAssignments.length === 0
          ? 0
          : Math.round(
              (campaignAssignments.filter((assignment) => assignment.completedAt).length /
                campaignAssignments.length) *
                100
            );
      const highRiskUsers = userRiskProfiles.filter(
        (profile) => profile.averageRisk !== null && profile.averageRisk >= 60
      );
      const averageRisk = tenantRiskProfile.overallRisk ?? 0;
      const latestSimulationSignals = simulationEvents;
      const measuredReportRate = calculateReportResponseRate(latestSimulationSignals);
      const reportResponseRate = measuredReportRate ?? 0;
      const engagementScore = calculateEngagementScore({
        people: users.length,
        quizAttempts: quizAttempts.length,
        gameSessions: gameSessions.length,
        assessments: assessmentResults.length
      }) ?? 0;
      // Null (shown as "no activity yet") when nothing has been measured, instead of a made-up score.
      const readinessScore = calculateReadinessScore({
        completionRate: campaignAssignments.length === 0 ? null : completionRate,
        averageRisk: tenantRiskProfile.signalCount === 0 ? null : tenantRiskProfile.overallRisk,
        reportResponseRate: measuredReportRate,
        engagementScore: users.length === 0 ? null : engagementScore
      });
      const projectedRiskIn30Days =
        tenantRiskProfile.signalCount === 0
          ? null
          : Math.max(
              0,
              Math.min(100, Math.round(averageRisk - completionRate * 0.08 + highRiskUsers.length * 0.7))
            );
      const behavioralRiskForecast = buildBehavioralRiskForecast({
        averageRisk,
        projectedRiskIn30Days,
        completionRate,
        highRiskUsers: highRiskUsers.length,
        reportResponseRate,
        engagementScore,
        riskSignalCount: tenantRiskProfile.signalCount,
        topRisk: tenantRiskProfile.highestRisk?.topic ?? null
      });

      response.json({
        tenant: request.tenant,
        metrics: {
          users: users.length,
          departments: departments.length,
          completionRate,
          highRiskUsers: highRiskUsers.length,
          openComplianceItems: countOpenComplianceItems({ campaigns, highRiskUsers: highRiskUsers.length }),
          phishingClickRate: calculatePhishingClickRate(latestSimulationSignals) ?? 0,
          averageRisk
        },
        insights: {
          modelVersion: tenantRiskProfile.modelVersion,
          riskConfidence: tenantRiskProfile.confidence,
          riskEvidence: tenantRiskProfile.evidenceCounts,
          riskSignalCount: tenantRiskProfile.signalCount,
          topRiskTopics: tenantRiskProfile.topics.slice(0, 6),
          readinessScore,
          projectedRiskIn30Days,
          behavioralRiskForecast,
          reportResponseRate,
          engagementScore,
          riskDistribution: buildRiskDistribution(userRiskProfiles.map((profile) => profile.averageRisk)),
          departmentRisk: departments.map((department) => {
            const departmentUsers = userRiskProfilesByDepartment.get(department.id) ?? [];
            const departmentAssignments = campaignAssignmentsByDepartment.get(department.id) ?? [];
            const departmentCompletion =
              departmentAssignments.length === 0
                ? 0
                : Math.round(
                    (departmentAssignments.filter((assignment) => assignment.completedAt).length /
                      departmentAssignments.length) *
                      100
                  );

            return {
              departmentId: department.id,
              department: department.name,
              users: departmentUsers.length,
              averageRisk: average(
                departmentUsers
                  .map((profile) => profile.averageRisk)
                  .filter((score): score is number => score !== null)
              ),
              highRiskUsers: departmentUsers.filter(
                (profile) => profile.averageRisk !== null && profile.averageRisk >= 60
              ).length,
              completionRate: departmentCompletion
            };
          }),
          categoryRisk: buildCategoryRisk(userRiskProfiles),
          trainingTrend: buildTrainingTrend(campaignAssignments),
          phishingSignals: buildPhishingSignals(latestSimulationSignals),
          behaviorEvidence: buildBehaviorEvidenceAnalytics(learningEvents),
          gameBehavior: buildGameBehaviorAnalytics(gameSessions),
          contentEffectiveness: campaigns.slice(0, 6).map((campaign) => {
            const completed = campaign.assignments.filter((assignment) => assignment.completedAt).length;
            return {
              campaignId: campaign.id,
              campaign: campaign.name,
              module: campaign.contentModule?.title ?? "No module",
              topic: campaign.contentModule?.topic ?? "General Awareness",
              assigned: campaign.assignments.length,
              completed,
              completionRate:
                campaign.assignments.length === 0
                  ? 0
                  : Math.round((completed / campaign.assignments.length) * 100),
              status: campaign.status
            };
          }),
          recommendedActions: buildRecommendedActions({
            campaigns: campaigns.length,
            completionRate,
            highRiskUsers: highRiskUsers.length,
            departments: departments.length,
            riskScores: tenantRiskProfile.signalCount,
            reportResponseRate
          })
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

analyticsRouter.get("/me/adaptive-feed", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const [
      user,
      risks,
      assessmentResults,
      quizAttempts,
      tenantModules,
      platformModules,
      gameSessions,
      simulationEvents,
      learningEvents,
      campaignAssignments
    ] =
      await Promise.all([
        prisma.user.findFirst({
          where: { id: auth.userId, tenantId: auth.tenantId },
          include: { tenant: true, department: true }
        }),
        prisma.riskScore.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          orderBy: { score: "desc" }
        }),
        prisma.assessmentResult.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          orderBy: { createdAt: "desc" },
          take: 10
        }),
        prisma.quizAttempt.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          orderBy: { createdAt: "desc" },
          take: 20
        }),
        prisma.contentModule.findMany({
          where: { tenantId: auth.tenantId, isPlatform: false },
          orderBy: { updatedAt: "desc" }
        }),
        prisma.contentModule.findMany({
          where: { isPlatform: true, status: "PUBLISHED" },
          orderBy: { updatedAt: "desc" }
        }),
        prisma.gameSession.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          orderBy: { startedAt: "desc" },
          take: 8
        }),
        prisma.simulationEvent.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          orderBy: { createdAt: "desc" },
          take: 12
        }),
        prisma.learningEvent.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
                departmentId: true,
                department: {
                  select: {
                    id: true,
                    name: true
                  }
                }
              }
            }
          },
          orderBy: { createdAt: "desc" },
          take: 120
        }),
        prisma.campaignAssignment.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          include: { campaign: true },
          orderBy: { assignedAt: "desc" }
        })
      ]);

    if (!user) {
      response.status(404).json({ message: "User not found." });
      return;
    }

    const riskProfile = buildAdaptiveRiskProfile({
      riskScores: risks,
      assessmentResults,
      quizAttempts,
      gameSessions,
      simulationEvents
    });
    const highestRisk = riskProfile.highestRisk;
    const sourceModules = tenantModules.length ? tenantModules : platformModules;
    const recommendedModules = sourceModules
      .filter((module) => {
        const categoryMatch =
          module.targetCategories.length === 0 ||
          module.targetCategories.includes(user.institutionCategory);
        const riskMatch =
          !highestRisk ||
          module.topic === highestRisk.topic ||
          module.riskTags.some((tag) =>
            tag.toLowerCase().includes(highestRisk.topic.toLowerCase().split(" ")[0])
          );

        return categoryMatch && riskMatch;
      })
      .slice(0, 4);

    const latestFailedGame = gameSessions.find((session) => session.outcome === "FAILED");
    const openAssignments = campaignAssignments.filter((assignment) => !assignment.completedAt);
    const overallRisk = riskProfile.overallRisk;
    const practiceTopic = highestRisk?.topic ?? "Password Security";
    const phishingIsHighestRisk = highestRisk?.topic === "Phishing Awareness" && highestRisk.score >= 60;
    const hasCompletedBaseline = assessmentResults.length > 0;

    const recommendations = [
      !hasCompletedBaseline
        ? {
            id: "baseline-first",
            title: "Complete your baseline assessment",
            reason: "CyberAw3h needs an initial signal before it can personalize your path.",
            source: "assessment",
            priority: "high",
            topic: "Baseline"
          }
        : highestRisk
          ? {
              id: "risk-remediation",
              title: `Complete ${highestRisk.topic} microlearning`,
              reason: `Your current ${highestRisk.topic.toLowerCase()} risk score is ${highestRisk.score}/100.`,
              source: "risk_score",
              priority: highestRisk.score >= 60 ? "high" : "medium",
              topic: highestRisk.topic
            }
          : {
              id: "keep-building-evidence",
              title: "Keep building your evidence trail",
              reason: "Complete a quiz, simulation, or game mission so CyberAw3h can keep refining your path.",
              source: "evidence",
              priority: "medium",
              topic: "Training"
            },
      latestFailedGame
        ? {
            id: "game-replay",
            title: `Replay ${latestFailedGame.topic} game stage`,
            reason: "A recent failed stage raised a behavioral signal for this topic.",
            source: "game",
            priority: "high",
            topic: latestFailedGame.topic
          }
        : {
            id: "game-practice",
            title: `Play ${practiceTopic} practice stage`,
            reason: "Game performance feeds your awareness risk model.",
            source: "game",
            priority: "medium",
            topic: practiceTopic
          },
      openAssignments[0]
        ? {
            id: "campaign-open",
            title: `Finish ${openAssignments[0].campaign.name}`,
            reason: "This campaign is still open in your compliance evidence trail.",
            source: "campaign",
            priority: "medium",
            topic: highestRisk?.topic ?? "Training"
          }
        : {
            id: "simulation-challenge",
            title: "Try the next adaptive phishing simulation",
            reason: "Simulation outcomes tune future difficulty and remediation.",
            source: "phishing",
            priority: "low",
            topic: "Phishing Awareness"
          }
    ];
    const learningPlan = buildAdaptiveLearningPlan({
      highestRisk,
      riskTopics: riskProfile.topics,
      recommendedModules,
      openAssignments,
      latestFailedGame
    });
    const audioBriefing = buildAudioBriefing({
      displayName: user.displayName,
      highestRisk,
      overallRisk,
      learningPlan,
      simulationDifficulty: phishingIsHighestRisk ? "hard" : "adaptive"
    });
    const personalizedInsights = buildPersonalizedLearningInsights({
      learningEvents,
      quizAttempts,
      gameSessions,
      simulationEvents,
      openAssignments,
      highestRisk
    });

    response.json({
      profile: {
        overallRisk,
        cyberChips: user.cyberChips,
        maxCyberChips: user.tenant.maxCyberChips,
        xp: user.xp,
        department: user.department?.name ?? null,
        highestRisk,
        riskTopics: riskProfile.topics,
        riskModel: {
          version: riskProfile.modelVersion,
          confidence: riskProfile.confidence,
          evidenceCounts: riskProfile.evidenceCounts,
          signalCount: riskProfile.signalCount
        }
      },
      recommendations,
      personalizedInsights,
      recommendedModules,
      learningPlan,
      audioBriefing,
      threatFeed: buildThreatFeed(highestRisk?.topic),
      gamePlan: {
        topic: practiceTopic,
        stageTitle: latestFailedGame ? `${latestFailedGame.topic} Replay` : "Fake Results Portal",
        chipCostOnFail: 1,
        xpReward: highestRisk && highestRisk.score >= 60 ? 100 : 70
      },
      simulationPlan: {
        topic: "Phishing Awareness",
        difficulty: phishingIsHighestRisk ? "HARD" : "ADAPTIVE",
        reason: phishingIsHighestRisk
          ? "Phishing is currently your top risk signal."
          : "A periodic phishing check keeps your behavior model fresh."
      }
    });
  } catch (error) {
    next(error);
  }
});

export function buildThreatFeed(primaryTopic?: string) {
  return getThreatFeed(primaryTopic);
}

function average(values: number[]) {
  if (values.length === 0) return null;
  return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

function groupByUserId<T extends { userId: string }>(items: T[]): Map<string, T[]> {
  return groupBy(items, (item) => item.userId);
}

function groupBy<T, K>(items: T[], keyFn: (item: T) => K | null | undefined): Map<K, T[]> {
  const groups = new Map<K, T[]>();

  for (const item of items) {
    const key = keyFn(item);
    if (key === null || key === undefined) continue;

    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  return groups;
}

function buildRiskDistribution(values: Array<number | null>) {
  const buckets = [
    { label: "Low", min: 0, max: 29, count: 0 },
    { label: "Medium", min: 30, max: 59, count: 0 },
    { label: "High", min: 60, max: 79, count: 0 },
    { label: "Critical", min: 80, max: 100, count: 0 }
  ];

  values.forEach((value) => {
    if (value === null) return;
    const bucket = buckets.find((item) => value >= item.min && value <= item.max);
    if (bucket) bucket.count += 1;
  });

  return buckets;
}

function buildCategoryRisk(
  userRiskProfiles: Array<{
    user: {
      institutionCategory: string;
    };
    averageRisk: number | null;
  }>
) {
  const categories = new Map<string, Array<number | null>>();

  userRiskProfiles.forEach((profile) => {
    const current = categories.get(profile.user.institutionCategory) ?? [];
    current.push(profile.averageRisk);
    categories.set(profile.user.institutionCategory, current);
  });

  return Array.from(categories.entries())
    .map(([category, scores]) => {
      const usableScores = scores.filter((score): score is number => score !== null);
      return {
        category,
        users: scores.length,
        averageRisk: average(usableScores)
      };
    })
    .sort((left, right) => (right.averageRisk ?? 0) - (left.averageRisk ?? 0));
}

function buildTrainingTrend(
  assignments: Array<{
    assignedAt: Date;
    completedAt: Date | null;
  }>
) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleString("en", { month: "short" }),
      assigned: 0,
      completed: 0
    };
  });

  assignments.forEach((assignment) => {
    const assignedKey = `${assignment.assignedAt.getFullYear()}-${String(
      assignment.assignedAt.getMonth() + 1
    ).padStart(2, "0")}`;
    const assignedMonth = months.find((month) => month.key === assignedKey);
    if (assignedMonth) assignedMonth.assigned += 1;

    if (assignment.completedAt) {
      const completedKey = `${assignment.completedAt.getFullYear()}-${String(
        assignment.completedAt.getMonth() + 1
      ).padStart(2, "0")}`;
      const completedMonth = months.find((month) => month.key === completedKey);
      if (completedMonth) completedMonth.completed += 1;
    }
  });

  return months;
}

function buildPhishingSignals(events: Array<{ action: string }>) {
  const counts = new Map<string, number>();

  events.forEach((event) => {
    counts.set(event.action, (counts.get(event.action) ?? 0) + 1);
  });

  return Array.from(counts.entries()).map(([action, count]) => ({ action, count }));
}

export function buildBehavioralRiskForecast({
  averageRisk,
  projectedRiskIn30Days,
  completionRate,
  highRiskUsers,
  reportResponseRate,
  engagementScore,
  riskSignalCount,
  topRisk
}: {
  averageRisk: number;
  projectedRiskIn30Days: number | null;
  completionRate: number;
  highRiskUsers: number;
  reportResponseRate: number;
  engagementScore: number;
  riskSignalCount: number;
  topRisk: string | null;
}) {
  const riskDelta = projectedRiskIn30Days === null ? null : projectedRiskIn30Days - averageRisk;
  const trend =
    riskDelta === null ? "INSUFFICIENT_DATA" : riskDelta >= 5 ? "RISING" : riskDelta <= -5 ? "IMPROVING" : "STABLE";
  const confidence = riskSignalCount >= 25 ? "high" : riskSignalCount >= 8 ? "medium" : riskSignalCount > 0 ? "low" : "none";
  const drivers: string[] = [];

  if (highRiskUsers > 0) drivers.push(`${highRiskUsers} high-risk user(s) need targeted remediation`);
  if (completionRate < 70) drivers.push(`training completion is ${completionRate}%`);
  if (reportResponseRate > 0 && reportResponseRate < 60) drivers.push(`simulation reporting response is ${reportResponseRate}%`);
  if (engagementScore < 45) drivers.push(`behavioural engagement is ${engagementScore}%`);
  if (topRisk) drivers.push(`${topRisk} is the dominant risk topic`);

  const intervention =
    trend === "RISING"
      ? "Escalate targeted campaigns and manager nudges this week."
      : trend === "IMPROVING"
        ? "Keep the current cadence and monitor for risk regression."
        : riskSignalCount === 0
          ? "Run baseline assessments and simulations to establish the first predictive signal set."
          : "Maintain weekly microlearning and refresh simulations for the top risk topic.";

  return {
    trend,
    confidence,
    riskDelta,
    drivers: drivers.slice(0, 4),
    intervention
  };
}

export function buildAdaptiveLearningPlan({
  highestRisk,
  riskTopics,
  recommendedModules,
  openAssignments,
  latestFailedGame
}: {
  highestRisk: { topic: string; score: number } | null;
  riskTopics: Array<{ topic: string; score: number; sources?: string[]; signalCount?: number }>;
  recommendedModules: Array<{ id: string; title: string; topic: string; estimatedMinutes: number | null }>;
  openAssignments: Array<{ id: string; campaign: { name: string; dueDate: Date | null } }>;
  latestFailedGame: { topic: string } | undefined;
}) {
  const focusTopic = highestRisk?.topic ?? riskTopics[0]?.topic ?? "Baseline Awareness";
  const module = recommendedModules[0];
  const assignment = openAssignments[0];
  const steps = [
    {
      id: "listen-briefing",
      mode: "audio",
      title: `Listen to the ${focusTopic} briefing`,
      reason: "A short audio primer helps you start the learning path before a quiz or simulation.",
      estimatedMinutes: 2,
      topic: focusTopic,
      priority: "high"
    },
    module
      ? {
          id: `module-${module.id}`,
          mode: "microlearning",
          title: module.title,
          reason: `Recommended because it matches your ${focusTopic.toLowerCase()} risk signal.`,
          estimatedMinutes: module.estimatedMinutes ?? 8,
          topic: module.topic,
          priority: highestRisk && highestRisk.score >= 60 ? "high" : "medium"
        }
      : {
          id: "baseline-module",
          mode: "assessment",
          title: "Complete the baseline assessment",
          reason: "The adaptive engine needs an initial score before it can rank your learning path.",
          estimatedMinutes: 5,
          topic: focusTopic,
          priority: "high"
        },
    assignment
      ? {
          id: `assignment-${assignment.id}`,
          mode: "quiz",
          title: `Complete ${assignment.campaign.name}`,
          reason: assignment.campaign.dueDate
            ? `This assigned campaign is due ${assignment.campaign.dueDate.toLocaleDateString("en")}.`
            : "Open assigned training should be completed before optional practice.",
          estimatedMinutes: 6,
          topic: focusTopic,
          priority: "high"
        }
      : {
          id: "simulation-practice",
          mode: "simulation",
          title: `Run a ${focusTopic} simulation check`,
          reason: "Simulation behavior adds a fresh signal to your risk model.",
          estimatedMinutes: 4,
          topic: focusTopic,
          priority: "medium"
        },
    {
      id: "game-reinforcement",
      mode: "game",
      title: latestFailedGame ? `Replay ${latestFailedGame.topic}` : `Practice ${focusTopic} in the game`,
      reason: latestFailedGame
        ? "A failed game mission should be replayed while the lesson is still fresh."
        : "Game performance reinforces behavior and updates your model.",
      estimatedMinutes: 5,
      topic: latestFailedGame?.topic ?? focusTopic,
      priority: latestFailedGame ? "high" : "low"
    }
  ];

  return {
    model: "adaptive-learning-recommender-v1",
    focusTopic,
    riskScore: highestRisk?.score ?? null,
    steps
  };
}

export function buildAudioBriefing({
  displayName,
  highestRisk,
  overallRisk,
  learningPlan,
  simulationDifficulty
}: {
  displayName: string;
  highestRisk: { topic: string; score: number } | null;
  overallRisk: number | null;
  learningPlan: { focusTopic: string; steps: Array<{ title: string }> };
  simulationDifficulty: string;
}) {
  const riskSentence = highestRisk
    ? `Your strongest signal today is ${highestRisk.topic}, with a score of ${highestRisk.score} out of 100.`
    : "You do not have enough behavior signals yet, so your first goal is to complete the baseline assessment.";
  const overallSentence =
    overallRisk === null ? "Your overall risk score is not available yet." : `Your overall risk is ${overallRisk} out of 100.`;
  const nextSteps = learningPlan.steps.slice(0, 3).map((step, index) => `${index + 1}. ${step.title}`).join(" ");

  return {
    title: `${learningPlan.focusTopic} audio briefing`,
    voice: "browser-speech-synthesis",
    durationSeconds: Math.max(35, 18 + learningPlan.steps.length * 8),
    transcript: `Hi ${displayName}. ${riskSentence} ${overallSentence} Your recommended learning path is: ${nextSteps}. Your next simulation difficulty is ${simulationDifficulty}.`,
    checkpoints: learningPlan.steps.slice(0, 3).map((step) => step.title)
  };
}

type GameAnalyticsSession = {
  id: string;
  userId: string;
  topic: string;
  outcome: string;
  score: number;
  stars: number;
  mistakes?: unknown;
  riskSignals?: unknown;
  telemetryEvents?: unknown;
  telemetryEventRows?: GameTelemetryEventRow[];
  createdAt?: Date | string | null;
  completedAt?: Date | string | null;
  user?: {
    id: string;
    displayName: string;
    email: string;
    departmentId: string | null;
    department: {
      id: string;
      name: string;
    } | null;
  } | null;
};

type GameTelemetryEventRow = {
  eventType: string;
  behavior: string;
  topic: string;
  severity: string;
  riskDelta: number;
  reason: string | null;
  timestampOffsetMs: number;
  createdAt: Date | string;
};

type GameRiskSignalItem = {
  topic: string | null;
  delta: number;
  reason: string | null;
  behavior: string | null;
};

type GameBehaviorSummaryItem = {
  behavior: string;
  events: number;
  riskDelta: number;
};

function buildGameBehaviorAnalytics(gameSessions: GameAnalyticsSession[]) {
  const summary = {
    sessions: gameSessions.length,
    passed: 0,
    failed: 0,
    abandoned: 0,
    passRate: 0,
    averageStars: 0,
    telemetryEvents: 0,
    riskSignals: 0
  };
  const behaviorStats = new Map<
    string,
    { behavior: string; label: string; events: number; riskDelta: number; sessions: Set<string> }
  >();
  const topicStats = new Map<
    string,
    {
      topic: string;
      sessions: number;
      passed: number;
      starTotal: number;
      starCount: number;
      riskDelta: number;
      reasons: Map<string, number>;
    }
  >();
  const departmentStats = new Map<
    string,
    {
      departmentId: string | null;
      department: string;
      users: Set<string>;
      sessions: number;
      passed: number;
      starTotal: number;
      starCount: number;
      riskDelta: number;
    }
  >();
  const learnerStats = new Map<
    string,
    {
      userId: string;
      displayName: string;
      email: string;
      department: string | null;
      sessions: number;
      passed: number;
      starTotal: number;
      starCount: number;
      riskDelta: number;
      topics: Map<string, number>;
      lastPlayedAt: Date | null;
    }
  >();
  const improvementStats = new Map<
    string,
    {
      key: string;
      label: string;
      sessions: number;
      passed: number;
      scoreTotal: number;
      riskDelta: number;
    }
  >();
  let riskIncrease = 0;
  let riskReduction = 0;

  for (const session of gameSessions) {
    const outcome = session.outcome.toUpperCase();
    const passed = outcome === "PASSED";
    const stars = Number.isFinite(session.stars) ? session.stars : 0;
    const completedAt = coerceAnalyticsDate(session.completedAt);
    const riskSignals = extractGameRiskSignalItems(session.riskSignals);
    const telemetryRows = session.telemetryEventRows ?? [];
    const behaviorSummary =
      telemetryRows.length > 0
        ? summarizeGameTelemetryRows(telemetryRows)
        : extractGameBehaviorSummary(session.telemetryEvents);
    const telemetryEvents =
      telemetryRows.length > 0 ? telemetryRows : extractGameTelemetryEvents(session.telemetryEvents);
    const sessionRiskDelta = riskSignals.reduce((total, signal) => total + signal.delta, 0);
    const strongestReason = strongestGameReason(riskSignals);
    const topic = session.topic.trim() || "General Awareness";
    const departmentId = session.user?.department?.id ?? session.user?.departmentId ?? null;
    const department = session.user?.department?.name ?? "Unassigned";
    const learnerName = session.user?.displayName?.trim() || "Unassigned learner";
    const learnerEmail = session.user?.email ?? "";
    const trendDate = completedAt ?? coerceAnalyticsDate(session.createdAt);
    const trendKey = trendDate ? `${trendDate.getFullYear()}-${String(trendDate.getMonth() + 1).padStart(2, "0")}` : "unknown";
    const trendLabel = trendDate ? trendDate.toLocaleString("en", { month: "short" }) : "Unknown";

    if (sessionRiskDelta > 0) riskIncrease += sessionRiskDelta;
    if (sessionRiskDelta < 0) riskReduction += Math.abs(sessionRiskDelta);

    const trendCurrent = improvementStats.get(trendKey) ?? {
      key: trendKey,
      label: trendLabel,
      sessions: 0,
      passed: 0,
      scoreTotal: 0,
      riskDelta: 0
    };
    trendCurrent.sessions += 1;
    trendCurrent.passed += passed ? 1 : 0;
    trendCurrent.scoreTotal += session.score;
    trendCurrent.riskDelta += sessionRiskDelta;
    improvementStats.set(trendKey, trendCurrent);

    if (passed) summary.passed += 1;
    else if (outcome === "FAILED") summary.failed += 1;
    else if (outcome === "ABANDONED") summary.abandoned += 1;

    summary.telemetryEvents += telemetryEvents.length;
    summary.riskSignals += riskSignals.length;

    const behaviorItems =
      behaviorSummary.length > 0
        ? behaviorSummary
        : [
            {
              behavior: riskSignals[0]?.behavior ?? inferGameBehavior(topic),
              events: telemetryEvents.length || riskSignals.length || 1,
              riskDelta: sessionRiskDelta
            }
          ];

    for (const item of behaviorItems) {
      const key = item.behavior;
      const current = behaviorStats.get(key) ?? {
        behavior: key,
        label: formatGameBehaviorLabel(key),
        events: 0,
        riskDelta: 0,
        sessions: new Set<string>()
      };

      current.events += item.events;
      current.riskDelta += item.riskDelta;
      current.sessions.add(session.id);
      behaviorStats.set(key, current);
    }

    const topicCurrent = topicStats.get(topic) ?? {
      topic,
      sessions: 0,
      passed: 0,
      starTotal: 0,
      starCount: 0,
      riskDelta: 0,
      reasons: new Map<string, number>()
    };
    topicCurrent.sessions += 1;
    topicCurrent.passed += passed ? 1 : 0;
    topicCurrent.starTotal += stars;
    topicCurrent.starCount += 1;
    topicCurrent.riskDelta += sessionRiskDelta;
    if (strongestReason) {
      topicCurrent.reasons.set(strongestReason, (topicCurrent.reasons.get(strongestReason) ?? 0) + 1);
    }
    topicStats.set(topic, topicCurrent);

    const departmentKey = departmentId ?? "unassigned";
    const departmentCurrent = departmentStats.get(departmentKey) ?? {
      departmentId,
      department,
      users: new Set<string>(),
      sessions: 0,
      passed: 0,
      starTotal: 0,
      starCount: 0,
      riskDelta: 0
    };
    departmentCurrent.users.add(session.userId);
    departmentCurrent.sessions += 1;
    departmentCurrent.passed += passed ? 1 : 0;
    departmentCurrent.starTotal += stars;
    departmentCurrent.starCount += 1;
    departmentCurrent.riskDelta += sessionRiskDelta;
    departmentStats.set(departmentKey, departmentCurrent);

    const learnerCurrent = learnerStats.get(session.userId) ?? {
      userId: session.userId,
      displayName: learnerName,
      email: learnerEmail,
      department: departmentId ? department : null,
      sessions: 0,
      passed: 0,
      starTotal: 0,
      starCount: 0,
      riskDelta: 0,
      topics: new Map<string, number>(),
      lastPlayedAt: null
    };
    learnerCurrent.sessions += 1;
    learnerCurrent.passed += passed ? 1 : 0;
    learnerCurrent.starTotal += stars;
    learnerCurrent.starCount += 1;
    learnerCurrent.riskDelta += sessionRiskDelta;
    learnerCurrent.topics.set(topic, (learnerCurrent.topics.get(topic) ?? 0) + Math.max(1, Math.abs(sessionRiskDelta)));
    learnerCurrent.lastPlayedAt =
      completedAt && (!learnerCurrent.lastPlayedAt || completedAt > learnerCurrent.lastPlayedAt)
        ? completedAt
        : learnerCurrent.lastPlayedAt;
    learnerStats.set(session.userId, learnerCurrent);
  }

  summary.passRate = summary.sessions === 0 ? 0 : Math.round((summary.passed / summary.sessions) * 100);
  summary.averageStars = averageDecimal(gameSessions.map((session) => session.stars));

  return {
    summary,
    behaviorAreas: Array.from(behaviorStats.values())
      .map((item) => ({
        behavior: item.behavior,
        label: item.label,
        events: item.events,
        riskDelta: Math.round(item.riskDelta),
        sessions: item.sessions.size
      }))
      .sort((left, right) => right.riskDelta - left.riskDelta || right.events - left.events)
      .slice(0, 7),
    topicRisk: Array.from(topicStats.values())
      .map((item) => ({
        topic: item.topic,
        sessions: item.sessions,
        passRate: item.sessions === 0 ? 0 : Math.round((item.passed / item.sessions) * 100),
        averageStars: item.starCount === 0 ? 0 : Number((item.starTotal / item.starCount).toFixed(1)),
        riskDelta: Math.round(item.riskDelta),
        topReason: topGameReason(item.reasons)
      }))
      .sort((left, right) => right.riskDelta - left.riskDelta || right.sessions - left.sessions)
      .slice(0, 6),
    weakTopics: Array.from(topicStats.values())
      .map((item) => ({
        topic: item.topic,
        sessions: item.sessions,
        passRate: item.sessions === 0 ? 0 : Math.round((item.passed / item.sessions) * 100),
        averageStars: item.starCount === 0 ? 0 : Number((item.starTotal / item.starCount).toFixed(1)),
        riskDelta: Math.round(item.riskDelta),
        topReason: topGameReason(item.reasons)
      }))
      .filter((item) => item.riskDelta > 0 || item.passRate < 70 || item.averageStars < 1.8)
      .sort((left, right) => right.riskDelta - left.riskDelta || left.passRate - right.passRate)
      .slice(0, 5),
    improvementTrend: Array.from(improvementStats.values())
      .sort((left, right) => left.key.localeCompare(right.key))
      .slice(-6)
      .map((item) => ({
        key: item.key,
        label: item.label,
        sessions: item.sessions,
        passRate: item.sessions === 0 ? 0 : Math.round((item.passed / item.sessions) * 100),
        averageScore: item.sessions === 0 ? 0 : Math.round(item.scoreTotal / item.sessions),
        riskDelta: Math.round(item.riskDelta)
      })),
    riskScoreImpact: {
      riskIncreasedBy: Math.round(riskIncrease),
      riskReducedBy: Math.round(riskReduction),
      netRiskDelta: Math.round(riskIncrease - riskReduction),
      explanation:
        riskIncrease - riskReduction > 0
          ? "Game mistakes are currently adding risk signals; assign remediation to weak topics."
          : "Game completions are reducing or stabilizing risk signals through successful mission behavior."
    },
    departmentSignals: Array.from(departmentStats.values())
      .map((item) => ({
        departmentId: item.departmentId,
        department: item.department,
        users: item.users.size,
        sessions: item.sessions,
        passRate: item.sessions === 0 ? 0 : Math.round((item.passed / item.sessions) * 100),
        averageStars: item.starCount === 0 ? 0 : Number((item.starTotal / item.starCount).toFixed(1)),
        riskDelta: Math.round(item.riskDelta)
      }))
      .sort((left, right) => right.riskDelta - left.riskDelta || right.sessions - left.sessions)
      .slice(0, 6),
    learnerSignals: Array.from(learnerStats.values())
      .map((item) => ({
        userId: item.userId,
        displayName: item.displayName,
        email: item.email,
        department: item.department,
        sessions: item.sessions,
        passRate: item.sessions === 0 ? 0 : Math.round((item.passed / item.sessions) * 100),
        averageStars: item.starCount === 0 ? 0 : Number((item.starTotal / item.starCount).toFixed(1)),
        riskDelta: Math.round(item.riskDelta),
        topTopic: topGameTopic(item.topics),
        lastPlayedAt: item.lastPlayedAt?.toISOString() ?? null
      }))
      .sort((left, right) => right.riskDelta - left.riskDelta || right.sessions - left.sessions)
      .slice(0, 8)
  };
}

function countOpenComplianceItems({
  campaigns,
  highRiskUsers
}: {
  campaigns: Array<{ dueDate: Date | null; assignments: Array<{ completedAt: Date | null }> }>;
  highRiskUsers: number;
}) {
  const overdueCampaigns = campaigns.filter(
    (campaign) =>
      campaign.dueDate &&
      campaign.dueDate.getTime() < Date.now() &&
      campaign.assignments.some((assignment) => !assignment.completedAt)
  ).length;

  return overdueCampaigns + highRiskUsers;
}

function buildRecommendedActions({
  campaigns,
  completionRate,
  highRiskUsers,
  departments,
  riskScores,
  reportResponseRate
}: {
  campaigns: number;
  completionRate: number;
  highRiskUsers: number;
  departments: number;
  riskScores: number;
  reportResponseRate: number;
}) {
  const actions: Array<{ title: string; priority: "HIGH" | "MEDIUM" | "LOW"; rationale: string }> = [];

  if (campaigns === 0) {
    actions.push({
      title: "Launch the first institution-wide awareness campaign",
      priority: "HIGH",
      rationale: "No campaign evidence exists yet, so executive reporting cannot show training movement."
    });
  }

  if (riskScores === 0) {
    actions.push({
      title: "Run the baseline risk assessment for all active users",
      priority: "HIGH",
      rationale: "Adaptive learning and human-risk scoring need an initial signal per user."
    });
  }

  if (highRiskUsers > 0) {
    actions.push({
      title: "Assign remediation to high-risk users and their managers",
      priority: "HIGH",
      rationale: `${highRiskUsers} user(s) are currently above the high-risk threshold.`
    });
  }

  if (completionRate > 0 && completionRate < 85) {
    actions.push({
      title: "Send completion nudges before the next executive report",
      priority: "MEDIUM",
      rationale: `Completion is ${completionRate}%, below an enterprise-ready 85% operating target.`
    });
  }

  if (reportResponseRate > 0 && reportResponseRate < 60) {
    actions.push({
      title: "Prioritize report-button and suspicious email training",
      priority: "MEDIUM",
      rationale: `Only ${reportResponseRate}% of latest simulation signals ended in a report action.`
    });
  }

  if (departments === 0) {
    actions.push({
      title: "Create departments before importing the full institution",
      priority: "LOW",
      rationale: "Department structure unlocks meaningful heatmaps and manager reporting."
    });
  }

  return actions.slice(0, 5);
}

function extractGameTelemetryEvents(value: unknown) {
  const record = asAnalyticsRecord(value);
  const events = Array.isArray(record.events) ? record.events : [];

  return events;
}

function summarizeGameTelemetryRows(rows: GameTelemetryEventRow[]): GameBehaviorSummaryItem[] {
  const stats = new Map<string, { behavior: string; events: number; riskDelta: number }>();

  for (const row of rows) {
    const behavior = row.behavior || inferGameBehavior(row.topic);
    const current = stats.get(behavior) ?? { behavior, events: 0, riskDelta: 0 };
    current.events += 1;
    current.riskDelta += row.riskDelta;
    stats.set(behavior, current);
  }

  return Array.from(stats.values());
}

function extractGameBehaviorSummary(value: unknown): GameBehaviorSummaryItem[] {
  const record = asAnalyticsRecord(value);
  const items = Array.isArray(record.behaviorSummary) ? record.behaviorSummary : [];

  return items
    .map((item) => {
      const recordItem = asAnalyticsRecord(item);
      const behavior = stringValue(recordItem.behavior);
      const events = numberValue(recordItem.events);
      const riskDelta = numberValue(recordItem.riskDelta);

      if (!behavior) return null;

      return {
        behavior,
        events: Math.max(0, Math.round(events ?? 0)),
        riskDelta: riskDelta ?? 0
      };
    })
    .filter((item): item is GameBehaviorSummaryItem => Boolean(item));
}

function extractGameRiskSignalItems(value: unknown): GameRiskSignalItem[] {
  const record = asAnalyticsRecord(value);
  const items = Array.isArray(record.items) ? record.items : Array.isArray(value) ? value : [];

  return items
    .map((item) => {
      const signal = asAnalyticsRecord(item);
      const delta = numberValue(signal.delta);

      if (delta === null) return null;

      return {
        topic: stringValue(signal.topic),
        delta,
        reason: stringValue(signal.reason),
        behavior: stringValue(signal.behavior)
      };
    })
    .filter((signal): signal is GameRiskSignalItem => Boolean(signal));
}

function strongestGameReason(signals: GameRiskSignalItem[]) {
  return [...signals].sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta))[0]?.reason ?? null;
}

function topGameReason(reasons: Map<string, number>) {
  return [...reasons.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

function topGameTopic(topics: Map<string, number>) {
  return [...topics.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? null;
}

function inferGameBehavior(topic: string) {
  const normalized = topic.toLowerCase();

  if (normalized.includes("phish") || normalized.includes("email") || normalized.includes("inbox")) {
    return "phishing_detection";
  }
  if (normalized.includes("credential") || normalized.includes("password") || normalized.includes("mfa")) {
    return "credential_hygiene";
  }
  if (normalized.includes("malware") || normalized.includes("device")) return "malware_handling";
  if (normalized.includes("data") || normalized.includes("privacy")) return "data_protection";
  if (normalized.includes("incident") || normalized.includes("report")) return "incident_reporting";
  if (normalized.includes("access") || normalized.includes("zero trust")) return "access_control";
  if (normalized.includes("social") || normalized.includes("urgency")) return "social_engineering";

  return "credential_hygiene";
}

function formatGameBehaviorLabel(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function averageDecimal(values: number[]) {
  const usableValues = values.filter((value) => Number.isFinite(value));
  if (usableValues.length === 0) return 0;

  return Number((usableValues.reduce((total, value) => total + value, 0) / usableValues.length).toFixed(1));
}

function coerceAnalyticsDate(value: Date | string | null | undefined) {
  if (value instanceof Date) return value;
  if (typeof value !== "string") return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function asAnalyticsRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function numberValue(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}
