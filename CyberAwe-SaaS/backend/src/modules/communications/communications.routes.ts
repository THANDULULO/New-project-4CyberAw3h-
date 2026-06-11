import { Router } from "express";
import { z, ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { paginationQuerySchema, buildPaginationMeta } from "../shared/pagination.js";
import { listEmailDeliveries, sendTenantAnnouncement, sendWeeklyDigest } from "./communications.service.js";

export const communicationsRouter = Router();

communicationsRouter.use(requireAuth);

const announcementSchema = z.object({
  subject: z.string().trim().min(3).max(150),
  heading: z.string().trim().min(3).max(150),
  body: z.string().trim().min(10).max(5000),
  ctaLabel: z.string().trim().min(1).max(60).optional(),
  ctaUrl: z.string().trim().url().optional(),
  audience: z.enum(["all", "admins", "learners"]).default("all")
});

communicationsRouter.get("/deliveries", requirePermission("communications.read"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const pagination = paginationQuerySchema.parse(request.query);
    const { total, deliveries } = await listEmailDeliveries(auth.tenantId, pagination);

    response.json({
      deliveries,
      pagination: buildPaginationMeta(total, pagination)
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid email delivery query.", issues: error.issues });
      return;
    }

    next(error);
  }
});

communicationsRouter.post("/announce", requirePermission("communications.send"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = announcementSchema.parse(request.body);
    const result = await sendTenantAnnouncement({ tenantId: auth.tenantId, ...input });

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "EMAIL_ANNOUNCEMENT_SENT",
      targetType: "Tenant",
      targetId: auth.tenantId,
      metadata: {
        audience: result.audience,
        recipientCount: result.recipientCount,
        sentCount: result.sentCount,
        subject: input.subject
      }
    });

    response.json({ result });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid announcement payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});

communicationsRouter.post("/digest", requirePermission("communications.send"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await sendWeeklyDigest(auth.tenantId);

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "EMAIL_DIGEST_SENT",
      targetType: "Tenant",
      targetId: auth.tenantId,
      metadata: {
        recipientCount: result.recipientCount,
        sentCount: result.sentCount,
        stats: result.stats
      }
    });

    response.json({ result });
  } catch (error) {
    next(error);
  }
});
