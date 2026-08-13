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

type QuizMicroLesson = {
  title: string;
  missedSignal: string;
  watchFor: string[];
  safeAction: string;
  nextPractice: string;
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
  const [assignment, riskScores] = await Promise.all([
    findLearnerAssignment(tenantId, userId, assignmentId),
    prisma.riskScore.findMany({
      where: { tenantId, userId },
      orderBy: { score: "desc" },
      take: 5,
      select: { topic: true }
    })
  ]);

  if (!assignment) {
    return { ok: false as const, reason: "Training assignment not found." };
  }

  const contentViewed = Boolean(assignment.contentViewedAt);
  const highRiskTopics = riskScores.map((r) => r.topic.toLowerCase());
  const questions = contentViewed ? buildQuizQuestions(assignment.campaign.contentModule, highRiskTopics) : [];
  const attempts = await prisma.quizAttempt.findMany({
    where: { tenantId, userId, assignmentId },
    orderBy: { createdAt: "desc" }
  });

  return {
    ok: true as const,
    assignment,
    attempts,
    contentViewed,
    questions: questions.map(({ correctOptionId: _correctOptionId, ...question }) => question),
    passScore: 70
  };
}

// Learners must view the content brief before the quiz unlocks -- this marks
// that moment and hands back the now-visible question set in one round trip.
export async function markAssignmentContentViewed(tenantId: string, userId: string, assignmentId: string) {
  const assignment = await findLearnerAssignment(tenantId, userId, assignmentId);

  if (!assignment) {
    return { ok: false as const, reason: "Training assignment not found." };
  }

  const updatedAssignment = assignment.contentViewedAt
    ? assignment
    : await prisma.campaignAssignment.update({
        where: { id: assignment.id },
        data: { contentViewedAt: new Date() },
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

  const riskScores = await prisma.riskScore.findMany({
    where: { tenantId, userId },
    orderBy: { score: "desc" },
    take: 5,
    select: { topic: true }
  });
  const highRiskTopics = riskScores.map((r) => r.topic.toLowerCase());
  const questions = buildQuizQuestions(updatedAssignment.campaign.contentModule, highRiskTopics);

  return {
    ok: true as const,
    assignment: updatedAssignment,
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
  const [assignment, riskScores] = await Promise.all([
    findLearnerAssignment(tenantId, userId, assignmentId),
    prisma.riskScore.findMany({
      where: { tenantId, userId },
      orderBy: { score: "desc" },
      take: 5,
      select: { topic: true }
    })
  ]);

  if (!assignment) {
    return { ok: false as const, status: 404, reason: "Training assignment not found." };
  }

  if (!assignment.contentViewedAt) {
    return { ok: false as const, status: 400, reason: "View the content brief before submitting the quiz." };
  }

  const highRiskTopics = riskScores.map((r) => r.topic.toLowerCase());
  const questions = buildQuizQuestions(assignment.campaign.contentModule, highRiskTopics);
  const gradedQuestions = questions.map((question) => {
    const selectedOptionId = input.answers[question.id] ?? "";
    const isCorrect = selectedOptionId === question.correctOptionId;
    const selectedOptionText = question.options.find((option) => option.id === selectedOptionId)?.text ?? "";
    const correctOptionText = question.options.find((option) => option.id === question.correctOptionId)?.text ?? "";

    return {
      id: question.id,
      topic: question.topic,
      riskTag: question.riskTag,
      prompt: question.prompt,
      selectedOptionId,
      selectedOptionText,
      correctOptionId: question.correctOptionId,
      correctOptionText,
      isCorrect,
      explanation: question.explanation,
      microLesson: isCorrect
        ? null
        : buildQuizMicroLesson({
            topic: question.topic,
            riskTag: question.riskTag,
            moduleTitle: assignment.campaign.contentModule?.title ?? assignment.campaign.name
          })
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

function buildQuizMicroLesson({
  topic,
  riskTag,
  moduleTitle
}: {
  topic: string;
  riskTag: string;
  moduleTitle: string;
}): QuizMicroLesson {
  const normalized = `${topic} ${riskTag}`.toLowerCase();

  if (normalized.includes("student") || normalized.includes("portal") || normalized.includes("qr")) {
    return {
      title: "Student portal safety reset",
      missedSignal: "External links and urgency around student results, bursaries, or account recovery.",
      watchFor: ["unofficial domains", "QR codes that bypass the portal", "WhatsApp or SMS urgency", "credential requests"],
      safeAction: "Open the official student portal yourself, then report the suspicious message with the link and sender details.",
      nextPractice: "Replay Fake Results Portal or QR Code Checkpoint in the game."
    };
  }

  if (normalized.includes("finance") || normalized.includes("payment") || normalized.includes("invoice")) {
    return {
      title: "Payment-change verification reset",
      missedSignal: "Supplier banking changes, urgent invoices, or approval pressure outside the normal finance workflow.",
      watchFor: ["new banking details", "last-minute urgency", "changed reply-to addresses", "requests to bypass approvers"],
      safeAction: "Verify the change through an approved supplier contact and keep the evidence with the payment record.",
      nextPractice: "Run a finance payment-fraud simulation."
    };
  }

  if (normalized.includes("hr") || normalized.includes("personal data") || normalized.includes("cv")) {
    return {
      title: "HR data handling reset",
      missedSignal: "Unusual attachments or personal-information requests that sit outside the approved HR process.",
      watchFor: ["unexpected file types", "requests for staff records", "off-portal applicant files", "pressure to share quickly"],
      safeAction: "Use the recruitment or HR system of record and escalate suspicious files before opening or sharing.",
      nextPractice: "Try an HR intake-screen scenario."
    };
  }

  if (normalized.includes("mfa") || normalized.includes("access") || normalized.includes("password")) {
    return {
      title: "Identity verification reset",
      missedSignal: "Requests to reset access, approve MFA, or share credentials without enough identity proof.",
      watchFor: ["unknown phone numbers", "push fatigue", "password reset links", "requests to skip ticket checks"],
      safeAction: "Verify identity through the approved support process and never approve access from pressure alone.",
      nextPractice: "Replay an identity reset mission."
    };
  }

  if (normalized.includes("executive") || normalized.includes("social")) {
    return {
      title: "Authority pressure reset",
      missedSignal: "Secrecy, urgency, and senior-name pressure used to push risky action.",
      watchFor: ["do-not-tell instructions", "confidential payment changes", "unusual supplier exceptions", "voice or email impersonation"],
      safeAction: "Slow down, verify through a second channel, and involve the approved owner before acting.",
      nextPractice: "Practice the authority pressure game mission."
    };
  }

  return {
    title: `${moduleTitle} reset`,
    missedSignal: "An unusual request needed more verification before action.",
    watchFor: ["urgency", "unverified source", "policy bypass", "missing evidence"],
    safeAction: "Pause, verify through an approved channel, and report when the request remains suspicious.",
    nextPractice: `Review ${moduleTitle}, then retry the quiz.`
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

function buildQuizQuestions(contentModule: QuizContentModule | null, highRiskTopics: string[] = []) {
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
    if (highRiskTopics.length > 0) {
      authoredQuestions.sort((a, b) => {
        const aIdx = highRiskTopics.findIndex(
          (t) => a.topic.toLowerCase().includes(t) || a.riskTag.toLowerCase().includes(t)
        );
        const bIdx = highRiskTopics.findIndex(
          (t) => b.topic.toLowerCase().includes(t) || b.riskTag.toLowerCase().includes(t)
        );
        return (aIdx === -1 ? 999 : aIdx) - (bIdx === -1 ? 999 : bIdx);
      });
    }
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
