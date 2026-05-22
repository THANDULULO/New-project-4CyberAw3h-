import { prisma } from "../../config/prisma.js";
import { z } from "zod";

type QuizQuestion = {
  id: string;
  topic: string;
  riskTag: string;
  prompt: string;
  options: {
    id: string;
    text: string;
  }[];
  correctOptionId: string;
  explanation: string;
};

type AuthoredQuizQuestion = {
  id: string;
  topic: string;
  riskTag: string;
  prompt: string;
  options: unknown;
  correctOptionId: string;
  explanation: string;
};

type QuizContentModule = {
  title: string;
  topic: string;
  summary: string | null;
  riskTags: string[];
  quizQuestions?: AuthoredQuizQuestion[];
};

export const submitQuizSchema = z.object({
  answers: z.record(z.string().min(1), z.string().min(1)),
  durationSeconds: z.number().int().min(0).max(60 * 60).optional()
});

export type SubmitQuizInput = z.infer<typeof submitQuizSchema>;

export async function getMyTrainingAssignments(tenantId: string, userId: string) {
  const assignments = await prisma.campaignAssignment.findMany({
    where: {
      tenantId,
      userId
    },
    orderBy: { assignedAt: "desc" },
    include: {
      campaign: {
        include: {
          contentModule: true
        }
      }
    }
  });

  return assignments;
}

export async function completeTrainingAssignment({
  tenantId,
  userId,
  assignmentId
}: {
  tenantId: string;
  userId: string;
  assignmentId: string;
}) {
  const assignment = await prisma.campaignAssignment.findFirst({
    where: {
      id: assignmentId,
      tenantId,
      userId
    }
  });

  if (!assignment) {
    return { ok: false as const, reason: "Training assignment not found." };
  }

  const updatedAssignment = await prisma.campaignAssignment.update({
    where: { id: assignment.id },
    data: { completedAt: assignment.completedAt ?? new Date() },
    include: {
      campaign: {
        include: {
          contentModule: true
        }
      }
    }
  });

  return { ok: true as const, assignment: updatedAssignment };
}

export async function getAssignmentQuiz(tenantId: string, userId: string, assignmentId: string) {
  const assignment = await findLearnerAssignment(tenantId, userId, assignmentId);

  if (!assignment) {
    return { ok: false as const, reason: "Training assignment not found." };
  }

  const questions = buildQuizQuestions(assignment.campaign.contentModule);
  const attempts = await prisma.quizAttempt.findMany({
    where: { tenantId, userId, assignmentId },
    orderBy: { createdAt: "desc" }
  });

  return {
    ok: true as const,
    assignment,
    attempts,
    questions: questions.map(({ correctOptionId: _correctOptionId, ...question }) => question),
    passScore: 70
  };
}

export async function submitAssignmentQuiz({
  tenantId,
  userId,
  assignmentId,
  input
}: {
  tenantId: string;
  userId: string;
  assignmentId: string;
  input: SubmitQuizInput;
}) {
  const assignment = await findLearnerAssignment(tenantId, userId, assignmentId);

  if (!assignment) {
    return { ok: false as const, reason: "Training assignment not found." };
  }

  const questions = buildQuizQuestions(assignment.campaign.contentModule);
  const gradedQuestions = questions.map((question) => {
    const selectedOptionId = input.answers[question.id] ?? "";
    const isCorrect = selectedOptionId === question.correctOptionId;

    return {
      id: question.id,
      topic: question.topic,
      riskTag: question.riskTag,
      prompt: question.prompt,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      isCorrect,
      explanation: question.explanation
    };
  });

  const correctAnswers = gradedQuestions.filter((question) => question.isCorrect).length;
  const score = Math.round((correctAnswers / questions.length) * 100);
  const passed = score >= 70;
  const weakTopics = Array.from(
    new Set(
      gradedQuestions
        .filter((question) => !question.isCorrect)
        .map((question) => question.riskTag || question.topic)
    )
  );

  const attempt = await prisma.quizAttempt.create({
    data: {
      tenantId,
      userId,
      assignmentId,
      score,
      passed,
      weakTopics,
      answers: gradedQuestions,
      topicBreakdown: {
        topic: assignment.campaign.contentModule?.topic ?? assignment.campaign.name,
        correctAnswers,
        totalQuestions: questions.length,
        weakTopics
      }
    }
  });

  const updatedAssignment = passed
    ? await prisma.campaignAssignment.update({
        where: { id: assignment.id },
        data: { completedAt: assignment.completedAt ?? new Date() },
        include: {
          campaign: {
            include: {
              contentModule: true
            }
          },
          quizAttempts: {
            orderBy: { createdAt: "desc" }
          }
        }
      })
    : assignment;

  return {
    ok: true as const,
    attempt,
    assignment: updatedAssignment,
    result: {
      score,
      passed,
      passScore: 70,
      correctAnswers,
      totalQuestions: questions.length,
      weakTopics,
      questions: gradedQuestions
    }
  };
}

async function findLearnerAssignment(tenantId: string, userId: string, assignmentId: string) {
  return prisma.campaignAssignment.findFirst({
    where: {
      id: assignmentId,
      tenantId,
      userId
    },
    include: {
      campaign: {
        include: {
          contentModule: {
            include: {
              quizQuestions: {
                orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
              }
            }
          }
        }
      },
      quizAttempts: {
        orderBy: { createdAt: "desc" }
      }
    }
  });
}

function buildQuizQuestions(contentModule: QuizContentModule | null) {
  const topic = contentModule?.topic ?? "Cybersecurity Awareness";
  const title = contentModule?.title ?? "Assigned CyberAw3h Training";
  const summary = contentModule?.summary ?? "Use secure behavior when handling institutional systems and data.";
  const riskTags = contentModule?.riskTags?.length ? contentModule.riskTags : [topic, "Policy", "Reporting"];
  const primaryRisk = riskTags[0] ?? topic;
  const secondaryRisk = riskTags[1] ?? "Account Protection";
  const tertiaryRisk = riskTags[2] ?? "Incident Reporting";
  const authoredQuestions =
    contentModule?.quizQuestions
      ?.map((question, index) => normalizeAuthoredQuizQuestion(question, index))
      .filter((question): question is QuizQuestion => Boolean(question)) ?? [];

  if (authoredQuestions.length > 0) {
    return authoredQuestions;
  }

  return [
    {
      id: "scenario-signal",
      topic,
      riskTag: primaryRisk,
      prompt: `A message related to ${title} asks you to act urgently and bypass normal checks. What is the safest first response?`,
      options: [
        { id: "a", text: "Follow the instruction because urgent messages should be handled quickly." },
        { id: "b", text: "Pause, verify the request through an approved channel, and report it if suspicious." },
        { id: "c", text: "Forward it to classmates or colleagues to ask what they think." },
        { id: "d", text: "Reply with your login details so the sender can confirm your identity." }
      ],
      correctOptionId: "b",
      explanation: "Urgency is a common attack signal. Verification and reporting protect the user and the institution."
    },
    {
      id: "data-handling",
      topic,
      riskTag: secondaryRisk,
      prompt: `Which behavior best supports the goal of this module: "${summary}"?`,
      options: [
        { id: "a", text: "Use approved systems, protect sensitive data, and ask when a request feels unusual." },
        { id: "b", text: "Use personal email when institutional systems are slower." },
        { id: "c", text: "Share access with a trusted friend to finish tasks faster." },
        { id: "d", text: "Store files anywhere as long as they are easy to find." }
      ],
      correctOptionId: "a",
      explanation: "CyberAw3h measures secure behavior, not only memory. Approved systems and caution reduce institutional risk."
    },
    {
      id: "credential-choice",
      topic,
      riskTag: "Credentials",
      prompt: "You suspect your password or account may have been exposed. What should you do?",
      options: [
        { id: "a", text: "Wait to see if anything bad happens first." },
        { id: "b", text: "Change the password, enable MFA where available, and report the concern." },
        { id: "c", text: "Use the same password on another account so you do not forget it." },
        { id: "d", text: "Send the password to IT so they can check it manually." }
      ],
      correctOptionId: "b",
      explanation: "Password changes, MFA, and reporting reduce damage quickly when credentials may be compromised."
    },
    {
      id: "reporting",
      topic,
      riskTag: tertiaryRisk,
      prompt: "Why does CyberAw3h encourage reporting suspicious activity even if you are not completely sure?",
      options: [
        { id: "a", text: "Early reporting helps the institution detect patterns and respond before harm spreads." },
        { id: "b", text: "Reporting is only useful after money or data has already been lost." },
        { id: "c", text: "It allows users to avoid all future training." },
        { id: "d", text: "It proves the user caused the incident." }
      ],
      correctOptionId: "a",
      explanation: "Uncertain reports are still useful because security teams look for patterns across the institution."
    },
    {
      id: "adaptive-focus",
      topic,
      riskTag: primaryRisk,
      prompt: "If you miss several questions on this topic, what should the platform do next?",
      options: [
        { id: "a", text: "Ignore the result because every user should receive identical training." },
        { id: "b", text: "Record the weak topic and recommend more practice connected to that risk." },
        { id: "c", text: "Immediately lock the account without review." },
        { id: "d", text: "Remove the user from all campaigns." }
      ],
      correctOptionId: "b",
      explanation: "This is the adaptive learning principle: use evidence from attempts to guide the next mission."
    }
  ] satisfies QuizQuestion[];
}

function normalizeAuthoredQuizQuestion(question: AuthoredQuizQuestion, index: number): QuizQuestion | null {
  const options = Array.isArray(question.options)
    ? question.options
        .map((option) => normalizeQuizOption(option))
        .filter((option): option is { id: string; text: string } => Boolean(option))
    : [];

  if (options.length < 2 || !options.some((option) => option.id === question.correctOptionId)) {
    return null;
  }

  return {
    id: question.id || `authored-${index + 1}`,
    topic: question.topic,
    riskTag: question.riskTag,
    prompt: question.prompt,
    options,
    correctOptionId: question.correctOptionId,
    explanation: question.explanation
  };
}

function normalizeQuizOption(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const option = value as Record<string, unknown>;
  const id = typeof option.id === "string" ? option.id.trim() : "";
  const text = typeof option.text === "string" ? option.text.trim() : "";

  if (!id || !text) return null;
  return { id, text };
}
