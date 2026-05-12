import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";

export const complianceRouter = Router();

complianceRouter.use(requireAuth);

complianceRouter.get(
  "/reports",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const [tenant, users, departments, campaigns, assignments, risks, assessmentResults] =
        await Promise.all([
          prisma.tenant.findUnique({ where: { id: tenantId }, include: { branding: true } }),
          prisma.user.count({ where: { tenantId } }),
          prisma.department.count({ where: { tenantId } }),
          prisma.campaign.findMany({ where: { tenantId }, orderBy: { updatedAt: "desc" } }),
          prisma.campaignAssignment.findMany({ where: { tenantId } }),
          prisma.riskScore.findMany({ where: { tenantId } }),
          prisma.assessmentResult.findMany({
            where: { tenantId },
            orderBy: { createdAt: "desc" },
            take: 10,
            include: { user: { select: { displayName: true, email: true } } }
          })
        ]);

      const completedAssignments = assignments.filter((assignment) => assignment.completedAt).length;
      const highRiskTopics = risks
        .filter((risk) => risk.score >= 45)
        .sort((left, right) => right.score - left.score)
        .slice(0, 8);

      response.json({
        tenant,
        reports: [
          {
            id: "executive-summary",
            title: "Executive Awareness Summary",
            format: "Dashboard",
            status: "Ready",
            description: "Tenant-level users, departments, training completion, and risk posture."
          },
          {
            id: "campaign-completion",
            title: "Campaign Completion Register",
            format: "CSV-ready",
            status: campaigns.length ? "Ready" : "Needs campaigns",
            description: "Assignment completion evidence for active and historical campaigns."
          },
          {
            id: "risk-exceptions",
            title: "Risk Exception Register",
            format: "Audit table",
            status: highRiskTopics.length ? "Action required" : "Ready",
            description: "High-risk users and topics requiring follow-up."
          }
        ],
        summary: {
          users,
          departments,
          campaigns: campaigns.length,
          assignedTraining: assignments.length,
          completedTraining: completedAssignments,
          completionRate:
            assignments.length === 0
              ? 0
              : Math.round((completedAssignments / assignments.length) * 100),
          averageRisk:
            risks.length === 0
              ? null
              : Math.round(risks.reduce((total, risk) => total + risk.score, 0) / risks.length)
        },
        highRiskTopics,
        recentAssessmentResults: assessmentResults
      });
    } catch (error) {
      next(error);
    }
  }
);

complianceRouter.get(
  "/reports/campaign-completion.csv",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const assignments = await prisma.campaignAssignment.findMany({
        where: { tenantId },
        orderBy: { assignedAt: "desc" },
        include: {
          campaign: true,
          user: {
            include: {
              department: true,
              riskScores: true
            }
          }
        }
      });

      const rows = [
        [
          "campaign",
          "status",
          "user",
          "email",
          "department",
          "assigned_at",
          "completed_at",
          "average_risk"
        ],
        ...assignments.map((assignment) => {
          const averageRisk =
            assignment.user.riskScores.length === 0
              ? ""
              : Math.round(
                  assignment.user.riskScores.reduce((total, risk) => total + risk.score, 0) /
                    assignment.user.riskScores.length
                ).toString();

          return [
            assignment.campaign.name,
            assignment.campaign.status,
            assignment.user.displayName,
            assignment.user.email,
            assignment.user.department?.name ?? "",
            assignment.assignedAt.toISOString(),
            assignment.completedAt?.toISOString() ?? "",
            averageRisk
          ];
        })
      ];

      response
        .status(200)
        .setHeader("Content-Type", "text/csv; charset=utf-8")
        .setHeader("Content-Disposition", 'attachment; filename="campaign-completion.csv"')
        .send(rows.map((row) => row.map(csvCell).join(",")).join("\n"));
    } catch (error) {
      next(error);
    }
  }
);

complianceRouter.get(
  "/reports/risk-exceptions.csv",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const risks = await prisma.riskScore.findMany({
        where: { tenantId, score: { gte: 45 } },
        orderBy: { score: "desc" },
        include: {
          user: {
            include: { department: true }
          }
        }
      });

      const rows = [
        ["user", "email", "department", "topic", "score", "reason", "updated_at"],
        ...risks.map((risk) => [
          risk.user.displayName,
          risk.user.email,
          risk.user.department?.name ?? "",
          risk.topic,
          risk.score.toString(),
          risk.reason ?? "",
          risk.updatedAt.toISOString()
        ])
      ];

      response
        .status(200)
        .setHeader("Content-Type", "text/csv; charset=utf-8")
        .setHeader("Content-Disposition", 'attachment; filename="risk-exceptions.csv"')
        .send(rows.map((row) => row.map(csvCell).join(",")).join("\n"));
    } catch (error) {
      next(error);
    }
  }
);

complianceRouter.get(
  "/reports/learner-history.csv",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const users = await prisma.user.findMany({
        where: { tenantId },
        include: {
          department: true,
          campaignAssignments: { include: { campaign: true } },
          gameSessions: true,
          results: true
        },
        orderBy: { displayName: "asc" }
      });

      const rows = [
        ["user", "email", "department", "campaigns_assigned", "campaigns_completed", "game_sessions", "assessments"],
        ...users.map((user) => [
          user.displayName,
          user.email,
          user.department?.name ?? "",
          user.campaignAssignments.length.toString(),
          user.campaignAssignments.filter((assignment) => assignment.completedAt).length.toString(),
          user.gameSessions.length.toString(),
          user.results.length.toString()
        ])
      ];

      response
        .status(200)
        .setHeader("Content-Type", "text/csv; charset=utf-8")
        .setHeader("Content-Disposition", 'attachment; filename="learner-history.csv"')
        .send(rows.map((row) => row.map(csvCell).join(",")).join("\n"));
    } catch (error) {
      next(error);
    }
  }
);

complianceRouter.get(
  "/reports/audit-snapshot.html",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const [tenant, users, assignments, risks] = await Promise.all([
        prisma.tenant.findUnique({ where: { id: tenantId }, include: { branding: true } }),
        prisma.user.count({ where: { tenantId } }),
        prisma.campaignAssignment.findMany({ where: { tenantId } }),
        prisma.riskScore.findMany({ where: { tenantId, score: { gte: 45 } } })
      ]);
      const completed = assignments.filter((assignment) => assignment.completedAt).length;

      response
        .status(200)
        .setHeader("Content-Type", "text/html; charset=utf-8")
        .send(`<!doctype html>
<html><head><title>CyberAw3h Audit Snapshot</title><style>
body{font-family:Arial,sans-serif;margin:40px;color:#172033} h1{color:#105c6e}
section{border-top:1px solid #d9e2ec;padding-top:16px;margin-top:20px}
.metric{display:inline-block;margin:10px 20px 10px 0;padding:12px;border:1px solid #d9e2ec}
</style></head><body>
<h1>CyberAw3h Audit Snapshot</h1>
<p><strong>Tenant:</strong> ${htmlEscape(tenant?.name ?? "Unknown")} (${htmlEscape(tenant?.slug ?? "")})</p>
<p><strong>Generated:</strong> ${new Date().toISOString()}</p>
<section>
<div class="metric"><strong>${users}</strong><br/>Users</div>
<div class="metric"><strong>${assignments.length}</strong><br/>Assigned Training</div>
<div class="metric"><strong>${completed}</strong><br/>Completed Training</div>
<div class="metric"><strong>${risks.length}</strong><br/>Risk Exceptions</div>
</section>
<section><h2>Evidence Notes</h2><p>This snapshot packages current tenant awareness evidence for audit review. Use CSV exports for detailed registers.</p></section>
</body></html>`);
    } catch (error) {
      next(error);
    }
  }
);

complianceRouter.get(
  "/audit-logs",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const logs = await prisma.auditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 100
      });

      response.json({ logs });
    } catch (error) {
      next(error);
    }
  }
);

function csvCell(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

function htmlEscape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
