import { Router } from "express";
import { z, ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { getThreatFeed, getTenantThreatControls, saveTenantThreatControls } from "./threats.service.js";

export const threatsRouter = Router();

const controlsSchema = z.object({
  enabled: z.boolean().default(true),
  preferredTopics: z.array(z.string().min(2).max(80)).default([])
});

threatsRouter.use(requireAuth);

threatsRouter.get("/feed", requirePermission("threats.read"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const controls = await getTenantThreatControls(auth.tenantId);
    const topic = request.query.topic?.toString();
    const preferredTopics = controls?.preferredTopics ?? [];

    if (controls && !controls.enabled) {
      response.json({ feed: [] });
      return;
    }

    response.json({ feed: getThreatFeed(topic, preferredTopics) });
  } catch (error) {
    next(error);
  }
});

threatsRouter.get("/controls", requirePermission("threats.controls.update"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const controls = await getTenantThreatControls(auth.tenantId);
    response.json({ controls: controls ?? { enabled: true, preferredTopics: [] } });
  } catch (error) {
    next(error);
  }
});

threatsRouter.post(
  "/controls",
  requireAuth,
  requirePermission("threats.controls.update"),
  async (request, response, next) => {
    try {
      const auth = request.auth;

      if (!auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const controls = controlsSchema.parse(request.body);
      await saveTenantThreatControls(auth.tenantId, controls);
      response.json({ controls, message: "Threat feed controls saved." });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid threat feed controls.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);
