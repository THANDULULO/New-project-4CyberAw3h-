import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { countAuditEvents, writeAuditLog } from "../audit/audit.service.js";
import { buildAdaptiveRiskProfile } from "../risk/riskEngine.js";
import { requirePermission } from "../security/authorization.js";
import { isUnsupportedExportFormatError, parseExportFormat, sendTabularExport } from "../shared/exportFormats.js";

export const complianceRouter = Router();

complianceRouter.use(requireAuth);

complianceRouter.get(
  "/reports",
  requirePermission("compliance.reports.read"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const [
        users,
        departmentRecords,
        campaigns,
        assignments,
        completedAssignments,
        riskScores,
        assessmentResults,
        quizAttempts,
        gameSessions,
        simulationEvents,
        learningEventCount,
        recentResults,
        campaignDetails,
        assignmentEvidence
      ] =
        await Promise.all([
          prisma.user.count({ where: { tenantId } }),
          prisma.department.findMany({
            where: { tenantId },
            orderBy: { name: "asc" },
            include: {
              _count: {
                select: { users: true }
              }
            }
          }),
          prisma.campaign.count({ where: { tenantId } }),
          prisma.campaignAssignment.count({ where: { tenantId } }),
          prisma.campaignAssignment.count({ where: { tenantId, completedAt: { not: null } } }),
          prisma.riskScore.findMany({
            where: { tenantId },
            orderBy: { score: "desc" },
            include: {
              user: {
                select: {
                  departmentId: true,
                  department: {
                    select: {
                      id: true,
                      name: true
                    }
                  }
                }
              }
            }
          }),
          prisma.assessmentResult.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: 250
          }),
          prisma.quizAttempt.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: 250
          }),
          prisma.gameSession.findMany({
            where: { tenantId, completedAt: { not: null } },
            orderBy: { completedAt: "desc" },
            take: 250
          }),
          prisma.simulationEvent.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: 250
          }),
          prisma.learningEvent.count({ where: { tenantId } }),
          prisma.assessmentResult.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: 8,
            include: {
              user: {
                select: {
                  displayName: true,
                  email: true
                }
              }
            }
          }),
          prisma.campaign.findMany({
            where: { tenantId },
            orderBy: { updatedAt: "desc" },
            take: 8,
            include: {
              contentModule: true,
              assignments: {
                include: {
                  quizAttempts: {
                    orderBy: { createdAt: "desc" },
                    take: 1
                  },
                  user: {
                    select: {
                      department: { select: { id: true, name: true } }
                    }
                  }
                }
              }
            }
          }),
          prisma.campaignAssignment.findMany({
            where: { tenantId },
            orderBy: { assignedAt: "desc" },
            take: 1000,
            include: {
              campaign: {
                include: {
                  contentModule: true
                }
              },
              quizAttempts: {
                orderBy: { createdAt: "desc" },
                take: 1
              },
              user: {
                select: {
                  id: true,
                  departmentId: true,
                  department: {
                    select: {
                      id: true,
                      name: true
                    }
                  }
                }
              }
            }
          })
        ]);

      const departments = departmentRecords.length;
      const completionRate =
        assignments === 0 ? 0 : Math.round((completedAssignments / assignments) * 100);
      const riskProfile = buildAdaptiveRiskProfile({
        riskScores,
        assessmentResults,
        quizAttempts,
        gameSessions,
        simulationEvents
      });
      const averageRisk = riskProfile.overallRisk;
      const trainingEvidence = buildTrainingEvidence({
        assignments: assignmentEvidence,
        assignmentCount: assignments,
        completedAssignmentCount: completedAssignments
      });
      const riskReductionTrend = buildComplianceRiskTrend({
        assessmentResults,
        quizAttempts,
        gameSessions
      });
      const departmentCoverage = buildDepartmentCoverage({
        departments: departmentRecords,
        assignments: assignmentEvidence,
        riskScores
      });
      const firstTrendPoint = riskReductionTrend.find((point) => point.riskScore !== null);
      const lastTrendPoint = [...riskReductionTrend].reverse().find((point) => point.riskScore !== null);
      const riskReduction =
        firstTrendPoint?.riskScore !== null && lastTrendPoint?.riskScore !== null
          ? Math.max(0, Math.round((firstTrendPoint?.riskScore ?? 0) - (lastTrendPoint?.riskScore ?? 0)))
          : 0;
      const readinessScore = Math.round(
        completionRate * 0.35 +
          Math.max(0, 100 - (averageRisk ?? 70)) * 0.35 +
          Math.min(100, riskProfile.signalCount * 6) * 0.2 +
          Math.min(100, departments * 20) * 0.1
      );

      response.json({
        reports: [
          {
            id: "executive-summary",
            title: "Executive Summary Report",
            format: "CSV / XLSX / PDF-ready",
            status: assignments > 0 || riskProfile.signalCount > 0 ? "READY" : "WAITING_FOR_ACTIVITY",
            description: "Board-ready readiness, completion, risk reduction, and department coverage summary."
          },
          {
            id: "campaign-completion",
            title: "Campaign Completion Evidence",
            format: "CSV",
            status: assignments > 0 ? "READY" : "WAITING_FOR_ASSIGNMENTS",
            description: "Assigned training, completion rate, due dates, and learner evidence."
          },
          {
            id: "risk-register",
            title: "Human Risk Register",
            format: "CSV / PDF-ready",
            status: riskProfile.signalCount > 0 ? "READY" : "WAITING_FOR_BASELINE",
            description: "Highest risk topics, average risk, and assessment history."
          },
          {
            id: "audit-pack",
            title: "Institution Audit Pack",
            format: "CSV / Audit-ready",
            status: "READY",
            description: "Institution settings, user counts, campaigns, and compliance snapshots."
          },
          {
            id: "behavior-evidence",
            title: "Behavior Evidence Export",
            format: "CSV / XLSX / PDF-ready",
            status: learningEventCount > 0 ? "READY" : "WAITING_FOR_ACTIVITY",
            description: "Learner activity trail, durations, rushed attempts, simulations, quizzes, and game evidence."
          }
        ],
        summary: {
          users,
          departments,
          campaigns,
          assignedTraining: assignments,
          completedTraining: completedAssignments,
          completionRate,
          averageRisk,
          behaviorEvents: learningEventCount
        },
        executiveSummary: {
          readinessScore,
          completionRate,
          averageRisk,
          riskReduction,
          evidenceSignals: riskProfile.signalCount,
          behaviorEvents: learningEventCount,
          departmentsCovered: departmentCoverage.filter((department) => department.assigned > 0).length,
          reportStatus:
            assignments > 0 && riskProfile.signalCount > 0
              ? "Evidence-ready"
              : "Needs more learner activity"
        },
        trainingEvidence,
        riskReductionTrend,
        departmentCoverage,
        highRiskTopics: riskProfile.topics.slice(0, 6),
        riskModel: {
          version: riskProfile.modelVersion,
          confidence: riskProfile.confidence,
          evidenceCounts: riskProfile.evidenceCounts,
          signalCount: riskProfile.signalCount
        },
        campaignDrilldowns: campaignDetails.map((campaign) => {
          const campaignCompleted = campaign.assignments.filter((assignment) => assignment.completedAt).length;
          const overdue = campaign.assignments.filter(
            (assignment) =>
              !assignment.completedAt &&
              campaign.dueDate &&
              campaign.dueDate.getTime() < Date.now()
          ).length;
          const quizScores = campaign.assignments.flatMap((assignment) =>
            assignment.quizAttempts.map((attempt) => attempt.score)
          );
          const departmentCount = new Set(
            campaign.assignments.map((assignment) => assignment.user.department?.id ?? "unassigned")
          ).size;

          return {
            id: campaign.id,
            name: campaign.name,
            module: campaign.contentModule?.title ?? "No module",
            topic: campaign.contentModule?.topic ?? "General Awareness",
            status: campaign.status,
            dueDate: campaign.dueDate,
            assigned: campaign.assignments.length,
            completed: campaignCompleted,
            overdue,
            departments: departmentCount,
            completionRate:
              campaign.assignments.length === 0
                ? 0
                : Math.round((campaignCompleted / campaign.assignments.length) * 100),
            averageQuizScore:
              quizScores.length === 0
                ? null
                : Math.round(quizScores.reduce((total, score) => total + score, 0) / quizScores.length)
          };
        }),
        recentAssessmentResults: recentResults
      });
    } catch (error) {
      next(error);
    }
  }
);

function buildTrainingEvidence({
  assignments,
  assignmentCount,
  completedAssignmentCount
}: {
  assignments: Array<{
    completedAt: Date | null;
    campaign: { dueDate: Date | null; contentModule: { topic: string } | null };
    quizAttempts: Array<{ score: number; passed: boolean }>;
    user: { departmentId: string | null };
  }>;
  assignmentCount: number;
  completedAssignmentCount: number;
}) {
  const latestQuizAttempts = assignments.flatMap((assignment) => assignment.quizAttempts.slice(0, 1));
  const overdue = assignments.filter(
    (assignment) =>
      !assignment.completedAt &&
      assignment.campaign.dueDate &&
      assignment.campaign.dueDate.getTime() < Date.now()
  ).length;
  const departmentsCovered = new Set(
    assignments.map((assignment) => assignment.user.departmentId ?? "unassigned")
  ).size;
  const topicsCovered = new Set(
    assignments.map((assignment) => assignment.campaign.contentModule?.topic ?? "General Awareness")
  ).size;

  return {
    assigned: assignmentCount,
    completed: completedAssignmentCount,
    overdue,
    completionRate: assignmentCount === 0 ? 0 : Math.round((completedAssignmentCount / assignmentCount) * 100),
    departmentsCovered,
    topicsCovered,
    quizAttempts: latestQuizAttempts.length,
    quizPassRate:
      latestQuizAttempts.length === 0
        ? 0
        : Math.round((latestQuizAttempts.filter((attempt) => attempt.passed).length / latestQuizAttempts.length) * 100),
    averageQuizScore:
      latestQuizAttempts.length === 0
        ? null
        : Math.round(latestQuizAttempts.reduce((total, attempt) => total + attempt.score, 0) / latestQuizAttempts.length)
  };
}

function buildComplianceRiskTrend({
  assessmentResults,
  quizAttempts,
  gameSessions
}: {
  assessmentResults: Array<{ score: number; createdAt: Date }>;
  quizAttempts: Array<{ score: number; createdAt: Date }>;
  gameSessions: Array<{ outcome: string; stars: number; completedAt: Date | null }>;
}) {
  const buckets = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    date.setMonth(date.getMonth() - (5 - index));
    return {
      key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleString("en", { month: "short" }),
      values: [] as number[]
    };
  });
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  for (const result of assessmentResults) {
    const bucket = bucketByKey.get(monthKey(result.createdAt));
    if (bucket) bucket.values.push(Math.max(0, Math.min(100, 100 - result.score)));
  }

  for (const attempt of quizAttempts) {
    const bucket = bucketByKey.get(monthKey(attempt.createdAt));
    if (bucket) bucket.values.push(Math.max(0, Math.min(100, 100 - attempt.score)));
  }

  for (const session of gameSessions) {
    if (!session.completedAt) continue;
    const bucket = bucketByKey.get(monthKey(session.completedAt));
    if (!bucket) continue;
    const gameRisk = session.outcome === "PASSED" ? Math.max(10, 55 - session.stars * 12) : 72;
    bucket.values.push(gameRisk);
  }

  return buckets.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    riskScore:
      bucket.values.length === 0
        ? null
        : Math.round(bucket.values.reduce((total, value) => total + value, 0) / bucket.values.length),
    evidenceCount: bucket.values.length
  }));
}

function buildDepartmentCoverage({
  departments,
  assignments,
  riskScores
}: {
  departments: Array<{ id: string; name: string; _count: { users: number } }>;
  assignments: Array<{
    completedAt: Date | null;
    quizAttempts: Array<{ score: number; passed: boolean }>;
    user: { departmentId: string | null; department: { id: string; name: string } | null };
  }>;
  riskScores: Array<{ score: number; user?: { departmentId: string | null; department: { id: string; name: string } | null } }>;
}) {
  const stats = new Map<
    string,
    {
      departmentId: string | null;
      department: string;
      users: number;
      assigned: number;
      completed: number;
      quizScores: number[];
      riskScores: number[];
    }
  >();

  for (const department of departments) {
    stats.set(department.id, {
      departmentId: department.id,
      department: department.name,
      users: department._count.users,
      assigned: 0,
      completed: 0,
      quizScores: [],
      riskScores: []
    });
  }

  for (const assignment of assignments) {
    const departmentId = assignment.user.departmentId ?? "unassigned";
    const current = stats.get(departmentId) ?? {
      departmentId: assignment.user.departmentId,
      department: assignment.user.department?.name ?? "Unassigned",
      users: 0,
      assigned: 0,
      completed: 0,
      quizScores: [],
      riskScores: []
    };

    current.assigned += 1;
    current.completed += assignment.completedAt ? 1 : 0;
    const latestQuiz = assignment.quizAttempts[0];
    if (latestQuiz) current.quizScores.push(latestQuiz.score);
    stats.set(departmentId, current);
  }

  for (const riskScore of riskScores) {
    const departmentId = riskScore.user?.departmentId ?? "unassigned";
    const current = stats.get(departmentId) ?? {
      departmentId: riskScore.user?.departmentId ?? null,
      department: riskScore.user?.department?.name ?? "Unassigned",
      users: 0,
      assigned: 0,
      completed: 0,
      quizScores: [],
      riskScores: []
    };
    current.riskScores.push(riskScore.score);
    stats.set(departmentId, current);
  }

  return Array.from(stats.values())
    .map((department) => ({
      departmentId: department.departmentId,
      department: department.department,
      users: department.users,
      assigned: department.assigned,
      completed: department.completed,
      completionRate:
        department.assigned === 0 ? 0 : Math.round((department.completed / department.assigned) * 100),
      averageQuizScore:
        department.quizScores.length === 0
          ? null
          : Math.round(department.quizScores.reduce((total, score) => total + score, 0) / department.quizScores.length),
      averageRisk:
        department.riskScores.length === 0
          ? null
          : Math.round(department.riskScores.reduce((total, score) => total + score, 0) / department.riskScores.length)
    }))
    .sort((left, right) => right.assigned - left.assigned || left.department.localeCompare(right.department));
}

function monthKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
}

complianceRouter.get("/reports/:reportId/export", requireAuth, requirePermission("compliance.reports.export"), exportComplianceReport);
complianceRouter.get("/reports/:reportId/export/:format", requireAuth, requirePermission("compliance.reports.export"), exportComplianceReport);

async function exportComplianceReport(request: Request, response: Response, next: NextFunction) {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const reportId = request.params.reportId;
    const format = parseExportFormat(request.params.format ?? request.query.format);
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { branding: true }
    });

    if (!tenant) {
      response.status(404).json({ message: "Institution not found." });
      return;
    }

      let fileBaseName = `${tenant.slug}-${reportId}`;
      let title = reportId;
      let rows: string[][] = [];

      if (reportId === "executive-summary") {
        fileBaseName = `${tenant.slug}-executive-summary`;
        title = "Executive Summary Report";
        const [
          userCount,
          departmentRecords,
          campaignCount,
          assignmentCount,
          completedAssignmentCount,
          riskScores,
          assessmentResults,
          quizAttempts,
          gameSessions,
          simulationEvents,
          learningEventCount,
          assignmentEvidence
        ] = await Promise.all([
          prisma.user.count({ where: { tenantId } }),
          prisma.department.findMany({
            where: { tenantId },
            orderBy: { name: "asc" },
            include: { _count: { select: { users: true } } }
          }),
          prisma.campaign.count({ where: { tenantId } }),
          prisma.campaignAssignment.count({ where: { tenantId } }),
          prisma.campaignAssignment.count({ where: { tenantId, completedAt: { not: null } } }),
          prisma.riskScore.findMany({
            where: { tenantId },
            include: {
              user: {
                select: {
                  departmentId: true,
                  department: { select: { id: true, name: true } }
                }
              }
            }
          }),
          prisma.assessmentResult.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 250 }),
          prisma.quizAttempt.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 250 }),
          prisma.gameSession.findMany({
            where: { tenantId, completedAt: { not: null } },
            orderBy: { completedAt: "desc" },
            take: 250
          }),
          prisma.simulationEvent.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" }, take: 250 }),
          prisma.learningEvent.count({ where: { tenantId } }),
          prisma.campaignAssignment.findMany({
            where: { tenantId },
            orderBy: { assignedAt: "desc" },
            take: 1000,
            include: {
              campaign: { include: { contentModule: true } },
              quizAttempts: { orderBy: { createdAt: "desc" }, take: 1 },
              user: {
                select: {
                  id: true,
                  departmentId: true,
                  department: { select: { id: true, name: true } }
                }
              }
            }
          })
        ]);
        const completionRate =
          assignmentCount === 0 ? 0 : Math.round((completedAssignmentCount / assignmentCount) * 100);
        const riskProfile = buildAdaptiveRiskProfile({
          riskScores,
          assessmentResults,
          quizAttempts,
          gameSessions,
          simulationEvents
        });
        const trainingEvidence = buildTrainingEvidence({
          assignments: assignmentEvidence,
          assignmentCount,
          completedAssignmentCount
        });
        const departmentCoverage = buildDepartmentCoverage({
          departments: departmentRecords,
          assignments: assignmentEvidence,
          riskScores
        });
        const riskTrend = buildComplianceRiskTrend({ assessmentResults, quizAttempts, gameSessions });
        const firstTrendPoint = riskTrend.find((point) => point.riskScore !== null);
        const lastTrendPoint = [...riskTrend].reverse().find((point) => point.riskScore !== null);
        const riskReduction =
          firstTrendPoint?.riskScore !== null && lastTrendPoint?.riskScore !== null
            ? Math.max(0, Math.round((firstTrendPoint?.riskScore ?? 0) - (lastTrendPoint?.riskScore ?? 0)))
            : 0;

        rows = [
          ["Executive Summary Report"],
          ["Institution", tenant.name],
          ["Generated At", new Date().toISOString()],
          [],
          ["Metric", "Value"],
          ["Users", userCount.toString()],
          ["Departments", departmentRecords.length.toString()],
          ["Campaigns", campaignCount.toString()],
          ["Assigned Training", assignmentCount.toString()],
          ["Completed Training", completedAssignmentCount.toString()],
          ["Completion Rate", `${completionRate}%`],
          ["Average Human Risk", riskProfile.overallRisk === null ? "No baseline" : `${riskProfile.overallRisk}/100`],
          ["Risk Reduction", `${riskReduction} points`],
          ["Evidence Signals", riskProfile.signalCount.toString()],
          ["Behavior Events", learningEventCount.toString()],
          ["Quiz Pass Rate", `${trainingEvidence.quizPassRate}%`],
          ["Average Quiz Score", trainingEvidence.averageQuizScore === null ? "" : `${trainingEvidence.averageQuizScore}%`],
          [],
          ["Department", "Users", "Assigned", "Completed", "Completion Rate", "Average Risk", "Average Quiz"],
          ...departmentCoverage.map((department) => [
            department.department,
            department.users.toString(),
            department.assigned.toString(),
            department.completed.toString(),
            `${department.completionRate}%`,
            department.averageRisk === null ? "" : department.averageRisk.toString(),
            department.averageQuizScore === null ? "" : department.averageQuizScore.toString()
          ]),
          [],
          ["Risk Trend", "Risk Score", "Evidence Count"],
          ...riskTrend.map((point) => [
            point.label,
            point.riskScore === null ? "" : point.riskScore.toString(),
            point.evidenceCount.toString()
          ])
        ];
      } else if (reportId === "campaign-completion") {
        fileBaseName = `${tenant.slug}-campaign-completion`;
        title = "Campaign Completion Evidence";
        const assignments = await prisma.campaignAssignment.findMany({
          where: { tenantId },
          orderBy: { assignedAt: "desc" },
          include: {
            campaign: {
              include: {
                contentModule: true
              }
            },
            user: {
              include: {
                department: true,
                roleAssignments: true
              }
            }
          }
        });

        rows = [
          [
            "Institution",
            "Campaign",
            "Module",
            "Topic",
            "User",
            "Email",
            "Department",
            "Category",
            "Roles",
            "Assigned At",
            "Completed At",
            "Status"
          ],
          ...assignments.map((assignment) => [
            tenant.name,
            assignment.campaign.name,
            assignment.campaign.contentModule?.title ?? "",
            assignment.campaign.contentModule?.topic ?? "",
            assignment.user.displayName,
            assignment.user.email,
            assignment.user.department?.name ?? "",
            assignment.user.institutionCategory,
            assignment.user.roleAssignments.map((role) => role.role).join("; "),
            assignment.assignedAt.toISOString(),
            assignment.completedAt?.toISOString() ?? "",
            assignment.completedAt ? "COMPLETED" : "OPEN"
          ])
        ];
      } else if (reportId === "risk-register") {
        fileBaseName = `${tenant.slug}-human-risk-register`;
        title = "Human Risk Register";
        const users = await prisma.user.findMany({
          where: { tenantId },
          orderBy: { displayName: "asc" },
          include: {
            department: true,
            roleAssignments: true,
            riskScores: true,
            results: {
              orderBy: { createdAt: "desc" },
              take: 10
            },
            quizAttempts: {
              orderBy: { createdAt: "desc" },
              take: 20
            },
            gameSessions: {
              where: { completedAt: { not: null } },
              orderBy: { completedAt: "desc" },
              take: 20
            },
            simulationEvents: {
              orderBy: { createdAt: "desc" },
              take: 20
            }
          }
        });
        const riskRows = users.flatMap((user) => {
          const profile = buildAdaptiveRiskProfile({
            riskScores: user.riskScores,
            assessmentResults: user.results,
            quizAttempts: user.quizAttempts,
            gameSessions: user.gameSessions,
            simulationEvents: user.simulationEvents
          });

          return profile.topics.map((risk) => ({
            user,
            risk,
            profile
          }));
        });

        rows = [
          [
            "Institution",
            "User",
            "Email",
            "Department",
            "Category",
            "Roles",
            "Topic",
            "Risk Score",
            "Reason",
            "Sources",
            "Model Version",
            "Model Confidence",
            "Evidence Signals"
          ],
          ...riskRows.map(({ user, risk, profile }) => [
            tenant.name,
            user.displayName,
            user.email,
            user.department?.name ?? "",
            user.institutionCategory,
            user.roleAssignments.map((role) => role.role).join("; "),
            risk.topic,
            risk.score.toString(),
            risk.reason ?? "",
            risk.sources.join("; "),
            profile.modelVersion,
            profile.confidence,
            profile.signalCount.toString()
          ])
        ];
      } else if (reportId === "audit-pack") {
        fileBaseName = `${tenant.slug}-institution-audit-pack`;
        title = "Institution Audit Pack";
        const [users, departments, campaigns, assignments, completedAssignments, modules, auditLogs] =
          await Promise.all([
            prisma.user.count({ where: { tenantId } }),
            prisma.department.count({ where: { tenantId } }),
            prisma.campaign.count({ where: { tenantId } }),
            prisma.campaignAssignment.count({ where: { tenantId } }),
            prisma.campaignAssignment.count({ where: { tenantId, completedAt: { not: null } } }),
            prisma.contentModule.count({ where: { tenantId } }),
            countAuditEvents(tenantId)
          ]);

        rows = [
          ["Institution Audit Pack"],
          ["Institution", tenant.name],
          ["Workspace ID", tenant.slug],
          ["Workspace Name", tenant.branding?.productName ?? "CyberAw3h"],
          ["Generated At", new Date().toISOString()],
          [],
          ["Metric", "Value"],
          ["Users", users.toString()],
          ["Departments", departments.toString()],
          ["Campaigns", campaigns.toString()],
          ["Assignments", assignments.toString()],
          ["Completed Assignments", completedAssignments.toString()],
          [
            "Completion Rate",
            assignments === 0 ? "0%" : `${Math.round((completedAssignments / assignments) * 100)}%`
          ],
          ["Institution Modules", modules.toString()],
          ["Audit Events", auditLogs.toString()],
          ["Cyber Chip Max", tenant.maxCyberChips.toString()],
          ["Cyber Chip Regen Minutes", tenant.cyberChipRegenMinutes.toString()]
        ];
      } else if (reportId === "behavior-evidence") {
        fileBaseName = `${tenant.slug}-behavior-evidence`;
        title = "Behavior Evidence Export";
        const events = await prisma.learningEvent.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 1000,
          include: {
            user: {
              include: {
                department: true,
                roleAssignments: true
              }
            }
          }
        });

        rows = [
          [
            "Institution",
            "User",
            "Email",
            "Department",
            "Roles",
            "Event Type",
            "Topic",
            "Target Type",
            "Target ID",
            "Duration Seconds",
            "Risk Signal",
            "Metadata",
            "Occurred At"
          ],
          ...events.map((event) => [
            tenant.name,
            event.user.displayName,
            event.user.email,
            event.user.department?.name ?? "",
            event.user.roleAssignments.map((role) => role.role).join("; "),
            event.eventType,
            event.topic ?? "",
            event.targetType ?? "",
            event.targetId ?? "",
            event.durationSeconds?.toString() ?? "",
            event.riskSignal ?? "",
            event.metadata ? JSON.stringify(event.metadata) : "",
            event.createdAt.toISOString()
          ])
        ];
      } else {
        response.status(404).json({ message: "Report pack not found." });
        return;
      }

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "COMPLIANCE_REPORT_EXPORTED",
        targetType: "ComplianceReport",
        targetId: reportId,
        metadata: {
          fileName: `${fileBaseName}.${format}`,
          format
        }
      });

    await sendTabularExport(response, { title, fileBaseName, rows }, format);
  } catch (error) {
    if (isUnsupportedExportFormatError(error)) {
      response.status(400).json({ message: error.message });
      return;
    }

    next(error);
  }
}
