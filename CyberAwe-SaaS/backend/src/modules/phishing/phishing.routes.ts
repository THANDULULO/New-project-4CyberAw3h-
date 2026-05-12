import { Router } from "express";
import { ZodError } from "zod";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";

export const phishingRouter = Router();

const simulationEventSchema = z.object({
  action: z.enum(["CLICKED_LINK", "REPORTED", "IGNORED", "SUBMITTED_CREDENTIALS"]),
  simulationId: z.string().min(2)
});
const templateSchema = z.object({
  title: z.string().min(2).max(120),
  topic: z.string().min(2).max(80),
  difficulty: z.string().min(2).max(40).default("FOUNDATIONAL"),
  lureType: z.string().min(2).max(80).default("Email"),
  redFlags: z.array(z.string()).default([])
});

phishingRouter.use(requireAuth);

phishingRouter.get("/simulations", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const phishingRisk = await prisma.riskScore.findFirst({
      where: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        topic: "Phishing Awareness"
      }
    });

    const difficulty = phishingRisk && phishingRisk.score >= 60 ? "HARD" : "ADAPTIVE";

    response.json({
      simulations: [
        {
          id: "suspicious-email-drill",
          title: "Suspicious Email Drill",
          topic: "Phishing Awareness",
          difficulty,
          status: "READY",
          reason:
            difficulty === "HARD"
              ? "Your phishing risk score calls for a more realistic challenge."
              : "A periodic adaptive drill keeps your behavior profile current."
        },
        {
          id: "fake-login-page-check",
          title: "Fake Login Page Check",
          topic: "Credential Theft",
          difficulty: phishingRisk && phishingRisk.score >= 45 ? "MEDIUM" : "FOUNDATIONAL",
          status: "READY",
          reason: "Credential-harvesting recognition is linked to password and MFA hygiene."
        }
      ]
    });
  } catch (error) {
    next(error);
  }
});

phishingRouter.get(
  "/templates",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR", "DEPARTMENT_MANAGER"),
  (_request, response) => {
    response.json({
      templates: defaultPhishingTemplates()
    });
  }
);

phishingRouter.post(
  "/templates",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  (request, response) => {
    try {
      const template = templateSchema.parse(request.body);

      response.status(201).json({
        template: {
          id: template.title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
          ...template,
          status: "DRAFT"
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid phishing template.", issues: error.issues });
        return;
      }

      throw error;
    }
  }
);

phishingRouter.post("/simulations/events", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = simulationEventSchema.parse(request.body);
    const riskDelta =
      input.action === "SUBMITTED_CREDENTIALS" ? 25 : input.action === "CLICKED_LINK" ? 15 : input.action === "REPORTED" ? -10 : 5;

    const risk = await prisma.riskScore.upsert({
      where: {
        tenantId_userId_topic: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          topic: "Phishing Awareness"
        }
      },
      update: {
        score: { increment: riskDelta },
        reason:
          input.action === "REPORTED"
            ? "Simulation was reported correctly, reducing phishing risk."
            : "Simulation behavior increased phishing remediation priority."
      },
      create: {
        tenantId: auth.tenantId,
        userId: auth.userId,
        topic: "Phishing Awareness",
        score: Math.max(0, 35 + riskDelta),
        reason: "Simulation behavior initialized this phishing risk signal."
      }
    });

    response.status(201).json({
      event: input,
      risk,
      recommendation:
        riskDelta > 0
          ? "Assign phishing microlearning and replay the Link Labyrinth game stage."
          : "Offer challenge-mode simulation or advanced reporting scenario."
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid simulation event.", issues: error.issues });
      return;
    }

    next(error);
  }
});

function defaultPhishingTemplates() {
  return [
    {
      id: "invoice-approval",
      title: "Invoice Approval Request",
      topic: "Phishing Awareness",
      difficulty: "ADAPTIVE",
      lureType: "Email",
      redFlags: ["urgent payment language", "spoofed sender", "unusual attachment"]
    },
    {
      id: "fake-sso-login",
      title: "Fake SSO Login",
      topic: "Credential Theft",
      difficulty: "HARD",
      lureType: "Landing Page",
      redFlags: ["lookalike domain", "password prompt", "missing institutional branding"]
    }
  ];
}
