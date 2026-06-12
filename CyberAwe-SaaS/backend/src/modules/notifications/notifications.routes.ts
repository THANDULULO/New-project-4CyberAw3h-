import type { Response } from "express";
import { Router } from "express";
import { Role } from "@prisma/client";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { paginationQuerySchema } from "../shared/pagination.js";
import {
  dismissNotification,
  getTenantEmailDeliveryLogs,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  sendAdminAnnouncement,
  sendWeeklyDigest
} from "./notifications.service.js";

export const notificationsRouter = Router();

const sseClients = new Map<string, Set<Response>>();

export function broadcastNotification(userId: string, payload: Record<string, unknown>) {
  const clients = sseClients.get(userId);
  if (!clients || clients.size === 0) return;

  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(data);
    } catch {
      clients.delete(res);
    }
  }
}

notificationsRouter.use(requireAuth);

const announcementSchema = z.object({
  subject: z.string().trim().min(4).max(140),
  message: z.string().trim().min(10).max(1200),
  audience: z.enum(["all", "department", "role", "campaign", "overdue"]),
  departmentId: z.string().uuid().optional(),
  role: z.nativeEnum(Role).optional(),
  campaignId: z.string().uuid().optional(),
  targetUrl: z.string().trim().startsWith("/").max(160).optional()
});

const weeklyDigestSchema = z.object({
  audience: z.enum(["all", "department", "role"]),
  departmentId: z.string().uuid().optional(),
  role: z.nativeEnum(Role).optional()
});

notificationsRouter.get("/me", async (request, response, next) => {
  try {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const pagination = paginationQuerySchema.parse(request.query);

    response.json(await getMyNotifications(request.auth.tenantId, request.auth.userId, pagination));
  } catch (error) {
    next(error);
  }
});

notificationsRouter.get(
  "/admin/email-deliveries",
  requirePermission("campaigns.create"),
  async (request, response, next) => {
    try {
      if (!request.auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const pagination = paginationQuerySchema.parse(request.query);
      response.json(await getTenantEmailDeliveryLogs(request.auth.tenantId, pagination));
    } catch (error) {
      next(error);
    }
  }
);

notificationsRouter.post(
  "/admin/announcements",
  requirePermission("campaigns.create"),
  async (request, response, next) => {
    try {
      if (!request.auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = announcementSchema.parse(request.body);
      const result = await sendAdminAnnouncement(request.auth.tenantId, request.auth.userId, input);

      if (!result.ok) {
        response.status(result.status).json({ message: result.reason });
        return;
      }

      response.status(201).json(result);
    } catch (error) {
      if (error instanceof z.ZodError) {
        response.status(400).json({ message: "Invalid announcement payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

notificationsRouter.post(
  "/admin/weekly-digest",
  requirePermission("campaigns.create"),
  async (request, response, next) => {
    try {
      if (!request.auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = weeklyDigestSchema.parse(request.body);
      const result = await sendWeeklyDigest(request.auth.tenantId, request.auth.userId, input);

      if (!result.ok) {
        response.status(result.status).json({ message: result.reason });
        return;
      }

      response.status(201).json(result);
    } catch (error) {
      if (error instanceof z.ZodError) {
        response.status(400).json({ message: "Invalid weekly digest payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

notificationsRouter.post("/:notificationId/read", async (request, response, next) => {
  try {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const notification = await markNotificationRead(
      request.auth.tenantId,
      request.auth.userId,
      request.params.notificationId
    );

    if (!notification) {
      response.status(404).json({ message: "Notification not found." });
      return;
    }

    response.json({ notification });
  } catch (error) {
    next(error);
  }
});

notificationsRouter.post("/me/read-all", async (request, response, next) => {
  try {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const updatedCount = await markAllNotificationsRead(request.auth.tenantId, request.auth.userId);

    response.json({ updatedCount });
  } catch (error) {
    next(error);
  }
});

notificationsRouter.post("/:notificationId/dismiss", async (request, response, next) => {
  try {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const notification = await dismissNotification(
      request.auth.tenantId,
      request.auth.userId,
      request.params.notificationId
    );

    if (!notification) {
      response.status(404).json({ message: "Notification not found." });
      return;
    }

    response.json({ notification });
  } catch (error) {
    next(error);
  }
});

notificationsRouter.get("/me/stream", requireAuth, (request, response) => {
  const userId = request.auth?.userId;

  if (!userId) {
    response.status(401).json({ message: "Authentication required." });
    return;
  }

  response.setHeader("Content-Type", "text/event-stream");
  response.setHeader("Cache-Control", "no-cache");
  response.setHeader("Connection", "keep-alive");
  response.setHeader("X-Accel-Buffering", "no");
  response.flushHeaders();

  response.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

  if (!sseClients.has(userId)) sseClients.set(userId, new Set());
  sseClients.get(userId)!.add(response);

  const heartbeat = setInterval(() => {
    try {
      response.write(": heartbeat\n\n");
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  request.on("close", () => {
    clearInterval(heartbeat);
    sseClients.get(userId)?.delete(response);
    if (sseClients.get(userId)?.size === 0) sseClients.delete(userId);
  });
});
