import { Router } from "express";
import { z, ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { getThreatFeed } from "./threats.service.js";

export const threatsRouter = Router();

const controlsSchema = z.object({
  enabled: z.boolean().default(true),
  preferredTopics: z.array(z.string().min(2).max(80)).default([])
});

threatsRouter.use(requireAuth);

threatsRouter.get("/feed", requirePermission("threats.read"), (request, response) => {
  response.json({
    feed: getThreatFeed(request.query.topic?.toString())
  });
});

threatsRouter.post(
  "/controls",
  requireAuth,
  requirePermission("threats.controls.update"),
  (request, response) => {
    try {
      const controls = controlsSchema.parse(request.body);

      response.json({
        controls,
        message: "Threat feed controls accepted. Persistent institution policy storage is the next provider step."
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid threat feed controls.", issues: error.issues });
        return;
      }

      throw error;
    }
  }
);
