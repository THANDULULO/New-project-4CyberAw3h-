import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { requirePermission } from "../security/authorization.js";
import { paginationQuerySchema } from "../shared/pagination.js";
import { getTenantSessions, revokeTenantSession } from "./sessions.service.js";

export const sessionsRouter = Router();

sessionsRouter.use(requireAuth);

sessionsRouter.get("/", requirePermission("sessions.read"), async (request, response, next) => {
  try {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const pagination = paginationQuerySchema.parse(request.query);

    response.json(await getTenantSessions(request.auth.tenantId, request.auth.sessionId, pagination));
  } catch (error) {
    next(error);
  }
});

sessionsRouter.post("/:sessionId/revoke", requirePermission("sessions.revoke"), async (request, response, next) => {
  try {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await revokeTenantSession({
      tenantId: request.auth.tenantId,
      sessionId: request.params.sessionId,
      currentSessionId: request.auth.sessionId
    });

    await writeAuditLog({
      request,
      tenantId: request.auth.tenantId,
      actorUserId: request.auth.userId,
      actorEmail: request.auth.email,
      actorRoles: request.auth.roles,
      action: "USER_SESSION_REVOKED",
      targetType: "UserSession",
      targetId: request.params.sessionId,
      outcome: result.ok ? "SUCCESS" : "FAILURE",
      reason: result.ok ? undefined : result.reason,
      metadata: result.ok
        ? {
            userId: result.session.userId,
            userEmail: result.session.userEmail
          }
        : undefined
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    response.json({ session: result.session });
  } catch (error) {
    next(error);
  }
});
