import { Router } from "express";
import { z, ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";

export const phishingRouter = Router();

const simulationEventSchema = z.object({
  simulationId: z.string().min(2),
  action: z.enum(["CLICKED_LINK", "REPORTED", "IGNORED", "SUBMITTED_CREDENTIALS"])
});

const simulations = [
  {
    id: "invoice-lure",
    title: "Suspicious invoice email",
    topic: "Phishing Awareness",
    difficulty: "FOUNDATIONAL",
    status: "ASSIGNED",
    reason: "Finance-themed lures are common and easy to miss under deadline pressure."
  },
  {
    id: "fake-login",
    title: "Fake login page check",
    topic: "Credential Theft",
    difficulty: "INTERMEDIATE",
    status: "AVAILABLE",
    reason: "Credential harvesting is one of the highest-impact awareness scenarios."
  },
  {
    id: "file-share",
    title: "Unexpected shared document",
    topic: "Data Handling",
    difficulty: "FOUNDATIONAL",
    status: "AVAILABLE",
    reason: "Shared-document lures test link inspection and approved storage behavior."
  }
];

phishingRouter.use(requireAuth);

phishingRouter.get("/simulations", (_request, response) => {
  response.json({ simulations });
});

phishingRouter.post("/simulations/events", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = simulationEventSchema.parse(request.body);
    const simulation =
      simulations.find((item) => item.id === input.simulationId) ?? simulations[0];
    const riskDelta = getRiskDelta(input.action);
    const recommendation =
      input.action === "REPORTED"
        ? "Good response. Keep reporting suspicious messages even when uncertain."
        : "Review sender verification, link inspection, and reporting steps before the next simulation.";

    const risk = await prisma.riskScore.upsert({
      where: {
        tenantId_userId_topic: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          topic: simulation.topic
        }
      },
      create: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        topic: simulation.topic,
        score: Math.max(0, Math.min(100, 45 + riskDelta)),
        reason: `Simulation action: ${input.action}`
      },
      update: {
        score: {
          increment: riskDelta
        },
        reason: `Simulation action: ${input.action}`
      }
    });
    const normalizedRisk = await prisma.riskScore.update({
      where: { id: risk.id },
      data: {
        score: Math.max(0, Math.min(100, risk.score))
      }
    });

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "PHISHING_SIMULATION_EVENT_RECORDED",
      targetType: "PhishingSimulation",
      targetId: input.simulationId,
      outcome: input.action === "REPORTED" ? "SUCCESS" : "FAILURE",
      metadata: {
        action: input.action,
        topic: simulation.topic,
        riskScore: normalizedRisk.score
      }
    });

    response.json({
      recommendation,
      risk: normalizedRisk
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid simulation event.", issues: error.issues });
      return;
    }

    next(error);
  }
});

function getRiskDelta(action: z.infer<typeof simulationEventSchema>["action"]) {
  if (action === "REPORTED") return -10;
  if (action === "CLICKED_LINK") return 12;
  if (action === "SUBMITTED_CREDENTIALS") return 24;
  return 4;
}
