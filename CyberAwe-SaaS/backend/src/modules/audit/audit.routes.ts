import { Router } from "express";
import { z, ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { paginationQuerySchema } from "../shared/pagination.js";
import { requirePermission, hasRole } from "../security/authorization.js";
import { auditEventsToCsv, listAuditEvents, listAuditEventsPage } from "./audit.service.js";
import { Role } from "@prisma/client";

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

auditRouter.get("/export", requirePermission("audit.export"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const query = auditQuerySchema.parse(request.query);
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

    response.setHeader("Content-Type", "text/csv; charset=utf-8");
    response.setHeader("Content-Disposition", `attachment; filename="cyberaw3h-audit-events.csv"`);
    response.send(auditEventsToCsv(events));
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid audit export query.", issues: error.issues });
      return;
    }

    next(error);
  }
});
