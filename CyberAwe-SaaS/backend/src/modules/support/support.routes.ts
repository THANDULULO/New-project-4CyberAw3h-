import { Router } from "express";
import { z, ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";

export const supportRouter = Router();

const fallbackFaqs = [
  {
    id: "signin",
    question: "Why do I need to sign in?",
    answer:
      "CyberAw3h records personal progress and risk signals, so institution authentication protects your data.",
    topic: "Account"
  },
  {
    id: "chips",
    question: "What are Cyber Chips?",
    answer: "Cyber Chips are the game life system used when attempting awareness stages.",
    topic: "Game"
  },
  {
    id: "visibility",
    question: "Who sees my results?",
    answer:
      "Authorized institution roles can view the reporting level they are allowed to manage.",
    topic: "Privacy"
  }
];

const feedbackSchema = z.object({
  category: z.string().min(2).max(60),
  subject: z.string().min(3).max(140),
  message: z.string().min(10).max(1800)
});

supportRouter.use(requireAuth);

supportRouter.get("/faqs", async (_request, response, next) => {
  try {
    const faqs = await prisma.faqEntry.findMany({
      where: { audience: "USER", isActive: true },
      orderBy: [{ topic: "asc" }, { question: "asc" }]
    });

    response.json({ faqs: faqs.length ? faqs : fallbackFaqs });
  } catch (error) {
    next(error);
  }
});

supportRouter.post("/feedback", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = feedbackSchema.parse(request.body);
    const ticket = await prisma.feedbackTicket.create({
      data: {
        tenantId,
        userId: request.auth?.userId,
        category: input.category,
        subject: input.subject,
        message: input.message
      }
    });

    await writeAuditLog({
      request,
      tenantId,
      actorUserId: request.auth?.userId,
      actorEmail: request.auth?.email,
      actorRoles: request.auth?.roles,
      action: "FEEDBACK_SUBMITTED",
      targetType: "FeedbackTicket",
      targetId: ticket.id,
      metadata: {
        category: input.category,
        subject: input.subject
      }
    });

    response.status(201).json({ ticket });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid feedback payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});
