import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { z, ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { paginationQuerySchema } from "../shared/pagination.js";
import { requirePermission, hasRole } from "../security/authorization.js";
import { auditEventsToRows, listAuditEvents, listAuditEventsPage } from "./audit.service.js";
import { Role } from "@prisma/client";
import { isUnsupportedExportFormatError, parseExportFormat, sendTabularExport } from "../shared/exportFormats.js";
import { renderReportPdf, sendPdfBuffer, type ReportPdfSection } from "../shared/reportPdfKit.js";

export const auditRouter = Router();

const auditQuerySchema = z.object({
  tenantId: z.string().optional(),
  action: z.string().min(2).max(120).optional(),
  targetType: z.string().min(2).max(120).optional(),
  actorUserId: z.string().optional(),
  outcome: z.enum(["SUCCESS", "FAILURE", "DENIED"]).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  ...paginationQuerySchema.shape
});
const exportParamSchema = z.object({
  format: z.enum(["csv", "pdf", "xlsx"]).optional()
});

auditRouter.use(requireAuth);

auditRouter.get("/", requirePermission("audit.read"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const query = auditQuerySchema.parse(request.query);
    const tenantId = hasRole(auth, Role.PLATFORM_OWNER) ? query.tenantId : auth.tenantId;
    const result = await listAuditEventsPage({
      tenantId,
      action: query.action,
      targetType: query.targetType,
      actorUserId: query.actorUserId,
      outcome: query.outcome,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      pageSize: query.limit ?? query.pageSize
    });

    response.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid audit query.", issues: error.issues });
      return;
    }

    next(error);
  }
});

auditRouter.get("/export", requirePermission("audit.export"), exportAuditEvents);
auditRouter.get("/export/:format", requirePermission("audit.export"), exportAuditEvents);

async function exportAuditEvents(request: Request, response: Response, next: NextFunction) {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const query = auditQuerySchema.parse(request.query);
    const params = exportParamSchema.parse(request.params);
    const format = parseExportFormat(params.format ?? request.query.format);
    const tenantId = hasRole(auth, Role.PLATFORM_OWNER) ? query.tenantId : auth.tenantId;
    const events = await listAuditEvents({
      tenantId,
      action: query.action,
      targetType: query.targetType,
      actorUserId: query.actorUserId,
      outcome: query.outcome,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      limit: query.limit ?? query.pageSize
    });

    if (format === "pdf") {
      const outcomeCounts: Record<string, number> = { SUCCESS: 0, FAILURE: 0, DENIED: 0 };
      events.forEach((event) => {
        outcomeCounts[event.outcome] = (outcomeCounts[event.outcome] ?? 0) + 1;
      });
      const byAction = new Map<string, number>();
      events.forEach((event) => byAction.set(event.action, (byAction.get(event.action) ?? 0) + 1));
      const topActions = [...byAction.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
      const maxAction = topActions.length > 0 ? topActions[0][1] : 1;
      const total = events.length || 1;

      const sections: ReportPdfSection[] = [
        {
          kind: "donuts",
          items: [
            {
              label: "Success",
              caption: `${outcomeCounts.SUCCESS} of ${events.length}`,
              value: Math.round((outcomeCounts.SUCCESS / total) * 100),
              color: "green"
            },
            {
              label: "Denied",
              caption: `${outcomeCounts.DENIED} of ${events.length}`,
              value: Math.round((outcomeCounts.DENIED / total) * 100),
              color: "amber"
            },
            {
              label: "Failure",
              caption: `${outcomeCounts.FAILURE} of ${events.length}`,
              value: Math.round((outcomeCounts.FAILURE / total) * 100),
              color: "rose"
            }
          ]
        },
        {
          kind: "hbars",
          title: "Most Frequent Actions",
          color: "cyan",
          items: topActions.map(([action, count]) => ({ label: action, value: count, max: maxAction }))
        },
        {
          kind: "table",
          title: "Audit Trail",
          columns: ["Created At", "Actor", "Action", "Target", "Outcome"],
          rows: events.slice(0, 500).map((event) => [
            event.createdAt.toISOString().slice(0, 16).replace("T", " "),
            event.actorEmail ?? "—",
            event.action,
            `${event.targetType}${event.targetId ? ` #${event.targetId.slice(0, 8)}` : ""}`,
            event.outcome
          ])
        }
      ];

      const buffer = await renderReportPdf({
        title: "CyberAw3h Audit Trail",
        subtitle: "Tamper-evident log of sensitive actions across the workspace",
        tenantName: tenantId ? "Workspace Audit Trail" : "All Workspaces",
        generatedAt: new Date(),
        sections
      });
      sendPdfBuffer(response, buffer, "cyberaw3h-audit-events");
      return;
    }

    const rows = auditEventsToRows(events);

    await sendTabularExport(
      response,
      {
        title: "CyberAw3h Audit Events",
        fileBaseName: "cyberaw3h-audit-events",
        rows
      },
      format
    );
  } catch (error) {
    if (isUnsupportedExportFormatError(error)) {
      response.status(400).json({ message: error.message });
      return;
    }

    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid audit export query.", issues: error.issues });
      return;
    }

    next(error);
  }
}
