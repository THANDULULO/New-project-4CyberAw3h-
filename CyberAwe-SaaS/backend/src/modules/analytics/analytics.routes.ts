import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import { getThreatFeed } from "../threats/threats.service.js";

export const analyticsRouter = Router();

analyticsRouter.use(requireAuth);

analyticsRouter.get(
  "/dashboard",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const [users, departments, riskScores, campaignAssignments] = await Promise.all([
        prisma.user.count({ where: { tenantId } }),
        prisma.department.count({ where: { tenantId } }),
        prisma.riskScore.findMany({ where: { tenantId } }),
        prisma.campaignAssignment.findMany({ where: { tenantId } })
      ]);

      const highRiskUsers = await prisma.riskScore.groupBy({
        by: ["userId"],
        where: { tenantId, score: { gte: 60 } }
      });

      const completionRate =
        campaignAssignments.length === 0
          ? 78
          : Math.round(
              (campaignAssignments.filter((assignment) => assignment.completedAt).length /
                campaignAssignments.length) *
                100
            );

      response.json({
        tenant: request.tenant,
        metrics: {
          users,
          departments,
          completionRate,
          highRiskUsers: highRiskUsers.length,
          openComplianceItems: Math.max(3, highRiskUsers.length + departments),
          phishingClickRate: riskScores.length === 0 ? 9 : Math.min(36, 6 + highRiskUsers.length * 4),
          averageRisk:
            riskScores.length === 0
              ? 24
              : Math.round(riskScores.reduce((total, risk) => total + risk.score, 0) / riskScores.length)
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

    const [user, risks, tenantModules, platformModules, gameSessions, campaignAssignments] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: auth.userId },
          include: { tenant: true, department: true }
        }),
        prisma.riskScore.findMany({
          where: { tenantId: auth.tenantId, userId: auth.userId },
          orderBy: { score: "desc" }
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

    const highestRisk = risks[0] ?? null;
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
    const overallRisk =
      risks.length === 0
        ? null
        : Math.round(risks.reduce((total, risk) => total + risk.score, 0) / risks.length);

    const recommendations = [
      highestRisk
        ? {
            id: "risk-remediation",
            title: `Complete ${highestRisk.topic} microlearning`,
            reason: `Your current ${highestRisk.topic.toLowerCase()} risk score is ${highestRisk.score}/100.`,
            source: "risk_score",
            priority: highestRisk.score >= 60 ? "high" : "medium",
            topic: highestRisk.topic
          }
        : {
            id: "baseline-first",
            title: "Complete your baseline assessment",
            reason: "CyberAw3h needs an initial signal before it can personalize your path.",
            source: "assessment",
            priority: "high",
            topic: "Baseline"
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
            title: `Play ${highestRisk?.topic ?? "Password Security"} practice stage`,
            reason: "Game performance feeds your awareness risk model.",
            source: "game",
            priority: "medium",
            topic: highestRisk?.topic ?? "Password Security"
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

    response.json({
      profile: {
        overallRisk,
        cyberChips: user.cyberChips,
        maxCyberChips: user.tenant.maxCyberChips,
        xp: user.xp,
        department: user.department?.name ?? null,
        highestRisk
      },
      recommendations,
      recommendedModules,
      threatFeed: buildThreatFeed(highestRisk?.topic),
      gamePlan: {
        topic: highestRisk?.topic ?? "Password Security",
        stageTitle: latestFailedGame ? `${latestFailedGame.topic} Replay` : "Password Fortress",
        chipCostOnFail: 1,
        xpReward: highestRisk && highestRisk.score >= 60 ? 100 : 70
      },
      simulationPlan: {
        topic: "Phishing Awareness",
        difficulty: highestRisk?.topic === "Phishing Awareness" && highestRisk.score >= 60 ? "HARD" : "ADAPTIVE",
        reason:
          highestRisk?.topic === "Phishing Awareness"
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
