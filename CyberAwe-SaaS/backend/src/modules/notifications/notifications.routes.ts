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
