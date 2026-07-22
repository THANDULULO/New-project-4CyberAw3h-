import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { countAuditEvents, writeAuditLog } from "../audit/audit.service.js";
import { buildAdaptiveRiskProfile } from "../risk/riskEngine.js";
import { requirePermission } from "../security/authorization.js";
import { isUnsupportedExportFormatError, parseExportFormat, sendTabularExport } from "../shared/exportFormats.js";
import { getComplianceOverview } from "./compliance.service.js";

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

      const [overview, recentResults, campaignDetails] = await Promise.all([
        getComplianceOverview(tenantId),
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
        })
      ]);

      const {
        userCount: users,
        departmentRecords,
        campaignCount: campaigns,
        assignmentCount: assignments,
        completedAssignmentCount,
        completionRate,
        riskProfile,
        trainingEvidence,
        riskReductionTrend,
        departmentCoverage,
        riskReduction,
        readinessScore,
        learningEventCount
      } = overview;
      const departments = departmentRecords.length;
      const averageRisk = riskProfile.overallRisk;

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
          completedTraining: completedAssignmentCount,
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
      const overview = await getComplianceOverview(tenantId);

      rows = [
        ["Executive Summary Report"],
        ["Institution", tenant.name],
        ["Generated At", new Date().toISOString()],
        [],
        ["Metric", "Value"],
        ["Users", overview.userCount.toString()],
        ["Departments", overview.departmentRecords.length.toString()],
        ["Campaigns", overview.campaignCount.toString()],
        ["Assigned Training", overview.assignmentCount.toString()],
        ["Completed Training", overview.completedAssignmentCount.toString()],
        ["Completion Rate", `${overview.completionRate}%`],
        ["Average Human Risk", overview.riskProfile.overallRisk === null ? "No baseline" : `${overview.riskProfile.overallRisk}/100`],
        ["Risk Reduction", `${overview.riskReduction} points`],
        ["Evidence Signals", overview.riskProfile.signalCount.toString()],
        ["Behavior Events", overview.learningEventCount.toString()],
        ["Quiz Pass Rate", `${overview.trainingEvidence.quizPassRate}%`],
        [
          "Average Quiz Score",
          overview.trainingEvidence.averageQuizScore === null ? "" : `${overview.trainingEvidence.averageQuizScore}%`
        ],
        [],
        ["Department", "Users", "Assigned", "Completed", "Completion Rate", "Average Risk", "Average Quiz"],
        ...overview.departmentCoverage.map((department) => [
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
        ...overview.riskReductionTrend.map((point) => [
          point.label,
          point.riskScore === null ? "" : point.riskScore.toString(),
          point.evidenceCount.toString()
        ])
      ];
    } else if (reportId === "campaign-completion") {
      fileBaseName = `${tenant.slug}-campaign-completion`;
      title = "Campaign Completion Evidence";
      // Unbounded on purpose - this export is meant to be the complete evidence
      // record for every assignment, not a sample. Tenant-scoped and indexed on
      // (tenantId, assignedAt).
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
      // Unbounded on purpose - a risk register that silently drops users past an
      // arbitrary cap would misreport organizational risk, which is worse than
      // the query being expensive. Per-user nested evidence is already capped
      // below (results/quizAttempts/gameSessions/simulationEvents).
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
