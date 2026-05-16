import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  getUserPreferences,
  updateUserPreferences,
  userPreferenceSchema
} from "./settings.service.js";

export const settingsRouter = Router();

settingsRouter.use(requireAuth);

settingsRouter.get("/me/preferences", async (request, response, next) => {
  try {
    const userId = request.auth?.userId;

    if (!userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json({ preferences: await getUserPreferences(userId) });
  } catch (error) {
    next(error);
  }
});

settingsRouter.patch("/me/preferences", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = userPreferenceSchema.parse(request.body);
    const preferences = await updateUserPreferences(auth.userId, input);

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_PREFERENCES_UPDATED",
      targetType: "UserPreference",
      targetId: preferences.id,
      metadata: {
        changedFields: Object.keys(input)
      }
    });

    response.json({ preferences });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid user preferences.", issues: error.issues });
      return;
    }

    next(error);
  }
});
