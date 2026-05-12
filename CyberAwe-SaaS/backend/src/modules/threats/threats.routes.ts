import { Router } from "express";
import { z, ZodError } from "zod";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import { getThreatFeed } from "./threats.service.js";

export const threatsRouter = Router();

const controlsSchema = z.object({
  enabled: z.boolean().default(true),
  preferredTopics: z.array(z.string().min(2).max(80)).default([])
});

threatsRouter.use(requireAuth);

threatsRouter.get("/feed", (request, response) => {
  response.json({
    feed: getThreatFeed(request.query.topic?.toString())
  });
});

threatsRouter.post(
  "/controls",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  (request, response) => {
    try {
      const controls = controlsSchema.parse(request.body);

      response.json({
        controls,
        message: "Threat feed controls accepted. Persistent tenant policy storage is the next provider step."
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
