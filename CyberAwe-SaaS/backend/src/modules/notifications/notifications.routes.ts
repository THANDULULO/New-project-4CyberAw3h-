import type { Response } from "express";
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { paginationQuerySchema } from "../shared/pagination.js";
import {
  dismissNotification,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead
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
