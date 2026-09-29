import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { buildAdaptiveRiskProfile } from "../risk/riskEngine.js";

const topicMap = {
  phishing: "Phishing Awareness",
  passwords: "Password Security",
  data: "Data Handling",
  reporting: "Incident Reporting",
  devices: "Device Security"
} as const;

type BaselineOption = { id: string; text: string };

type BaselineVariant = {
  prompt: string;
  options: BaselineOption[];
  explanation: string;
};

// Audience categories the baseline currently tailors scenarios for. Every
// other InstitutionCategory (IT_STAFF, ADMIN_STAFF, MANAGEMENT, EXECUTIVE,
// EXTERNAL_AUDITOR) falls back to `default` below — a real, working
// distinction for the two categories most requested (students vs
// lecturers), not full coverage of every role yet.
type BaselineAudience = "STUDENT" | "LECTURER";

type BaselineQuestionDefinition = {
  id: string;
  topic: (typeof topicMap)[keyof typeof topicMap];
  // Kept identical across every variant of a question on purpose — only the
  // scenario wording changes per audience, never which option is correct,
  // so scores stay comparable across categories and grading never has to
  // track a different answer key per variant.
  correctOptionId: string;
  default: BaselineVariant;
  variants?: Partial<Record<BaselineAudience, BaselineVariant>>;
};

const BASELINE_QUESTIONS: BaselineQuestionDefinition[] = [
  {
    id: "phishing-1",
    topic: topicMap.phishing,
    correctOptionId: "a",
    default: {
      prompt: "An email claims to be from your organisation's IT team and asks you to confirm your password by clicking a link before your account is suspended. What should you do?",
      options: [
        { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
        { id: "b", text: "Click the link and enter your password to avoid losing access" },
        { id: "c", text: "Reply asking IT to confirm the request first" },
        { id: "d", text: "Forward it to a colleague to double-check" }
      ],
      explanation: "IT and other legitimate services never ask you to confirm a password by clicking a link. Urgency combined with a password request is a classic trick used by attackers — report it instead."
    },
    variants: {
      STUDENT: {
        prompt: "An email claims to be from your university's IT helpdesk and asks you to confirm your student portal password by clicking a link before your account is suspended. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — the real helpdesk never asks for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing access to your modules" },
          { id: "c", text: "Reply asking the helpdesk to confirm the request first" },
          { id: "d", text: "Forward it to a classmate to double-check" }
        ],
        explanation: "A real university helpdesk never asks you to confirm a password by clicking a link. Urgency about losing portal access combined with a password request is a classic trick — report it instead."
      },
      LECTURER: {
        prompt: "An email claims to be from your institution's IT team and asks you to confirm your staff password by clicking a link before you lose access to the grading system. What should you do?",
        options: [
          { id: "a", text: "Ignore or report it — legitimate IT teams never ask for your password this way" },
          { id: "b", text: "Click the link and enter your password to avoid losing grading access before deadlines" },
          { id: "c", text: "Reply asking IT to confirm the request first" },
          { id: "d", text: "Forward it to a colleague to double-check" }
        ],
        explanation: "IT never asks you to confirm a password by clicking a link. A threat against your grading-system access is designed to make you act before you think — report it instead."
      }
    }
  },
  {
    id: "phishing-2",
    topic: topicMap.phishing,
    correctOptionId: "c",
    default: {
      prompt: "You get an invoice email from a supplier's domain that's spelled slightly differently than usual (e.g. an extra letter). What's the safest response?",
      options: [
        { id: "a", text: "Pay it since the amount looks normal" },
        { id: "b", text: "Open the attachment to check the invoice details" },
        { id: "c", text: "Verify the sender's real domain and confirm with the supplier through a known channel" },
        { id: "d", text: "Forward it straight to accounts payable for processing" }
      ],
      explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique. Always verify through a channel you already trust, not the email itself."
    },
    variants: {
      STUDENT: {
        prompt: "You get an email about a 'scholarship payment' or 'exam results' from a domain that's spelled slightly differently than your university's real one. What's the safest response?",
        options: [
          { id: "a", text: "Follow the instructions since the message looks official" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Check the real university domain and confirm through the official student portal or office" },
          { id: "d", text: "Forward it to a classmate to process on your behalf" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common trick, especially around results and payments — always verify through the official portal, not the email itself."
      },
      LECTURER: {
        prompt: "You get an email from a 'publisher' or 'conference' asking you to submit or review a paper via a link, from a domain spelled slightly differently than usual. What's the safest response?",
        options: [
          { id: "a", text: "Click through since the request looks routine for academic work" },
          { id: "b", text: "Open the attachment to check the details" },
          { id: "c", text: "Verify the sender's real domain and confirm through a known contact or the publisher's official site" },
          { id: "d", text: "Forward it straight to a colleague to handle" }
        ],
        explanation: "A slightly misspelled domain (lookalike domain) is a common spoofing technique that targets academics through familiar-sounding publisher and conference names — verify independently first."
      }
    }
  },
  {
    id: "passwords-1",
    topic: topicMap.passwords,
    correctOptionId: "d",
    default: {
      prompt: "Which password approach is the strongest practice?",
      options: [
        { id: "a", text: "One strong password reused across every account" },
        { id: "b", text: "A short password that's easy to remember" },
        { id: "c", text: "A password shared with a trusted colleague for convenience" },
        { id: "d", text: "A unique password per account plus multi-factor authentication" }
      ],
      explanation: "Unique passwords per account limit the damage of any single breach, and Multi-Factor Authentication (MFA) — where the system also sends a code to your phone — blocks most account takeover attempts even if a password leaks."
    },
    variants: {
      STUDENT: {
        prompt: "Which password approach is the strongest practice for your student accounts (portal, email, online banking)?",
        options: [
          { id: "a", text: "One strong password reused across every account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with a trusted friend for convenience" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA — a second code sent to your phone — blocks most account takeover attempts even if a password leaks."
      },
      LECTURER: {
        prompt: "Which password approach is the strongest practice for your staff and research accounts?",
        options: [
          { id: "a", text: "One strong password reused across every account" },
          { id: "b", text: "A short password that's easy to remember" },
          { id: "c", text: "A password shared with a research assistant for convenience" },
          { id: "d", text: "A unique password per account plus multi-factor authentication" }
        ],
        explanation: "Unique passwords per account limit the damage of any single breach, and MFA blocks most account takeover attempts even if a password leaks — including access to student records and research data."
      }
    }
  },
  {
    id: "passwords-2",
    topic: topicMap.passwords,
    correctOptionId: "a",
    default: {
      prompt: "You receive a verification prompt on your phone asking you to approve a login — but you did not try to log in anywhere. What should you do? (This type of prompt is called Multi-Factor Authentication, or MFA — it is a second security check sent to your phone when someone tries to sign into your account.)",
      options: [
        { id: "a", text: "Deny it and change your password immediately" },
        { id: "b", text: "Approve it — it's probably just a delayed login" },
        { id: "c", text: "Ignore it and continue what you were doing" },
        { id: "d", text: "Approve it once to make the notification stop" }
      ],
      explanation: "An unexpected login verification prompt usually means someone else already has your password and is trying to sign in as you. Deny it and reset your password straight away."
    },
    variants: {
      STUDENT: {
        prompt: "You get a verification prompt asking you to approve a login to your student account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your student account password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password. Deny it and reset your password straight away."
      },
      LECTURER: {
        prompt: "You get a verification prompt asking you to approve a login to your staff account — but you didn't try to log in anywhere. What should you do?",
        options: [
          { id: "a", text: "Deny it and change your staff account password immediately" },
          { id: "b", text: "Approve it — it's probably just a delayed login" },
          { id: "c", text: "Ignore it and continue what you were doing" },
          { id: "d", text: "Approve it once to make the notification stop" }
        ],
        explanation: "An unexpected login prompt usually means someone else already has your password and is trying to reach systems like the gradebook or student records through your account. Deny it and reset your password straight away."
      }
    }
  },
  {
    id: "data-1",
    topic: topicMap.data,
    correctOptionId: "c",
    default: {
      prompt: "A colleague asks you to share a spreadsheet containing other people's personal details over a personal chat app. What's the right move?",
      options: [
        { id: "a", text: "Share it since they're a trusted contact" },
        { id: "b", text: "Send it but ask them to delete it after" },
        { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
        { id: "d", text: "Compress it into a password-protected file and send it anyway" }
      ],
      explanation: "Personal data should only move through approved, monitored institutional channels with access limited to people who genuinely need it — not personal chat apps, regardless of trust."
    },
    variants: {
      STUDENT: {
        prompt: "A classmate asks you to share a spreadsheet containing other students' personal details (like ID numbers or contact info) over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted classmate" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Other students' personal data should only move through approved, monitored institutional tools — not a personal chat app, regardless of how well you know your classmate."
      },
      LECTURER: {
        prompt: "A colleague asks you to share a spreadsheet containing students' personal details (marks, ID numbers) over a personal chat app. What's the right move?",
        options: [
          { id: "a", text: "Share it since they're a trusted colleague" },
          { id: "b", text: "Send it but ask them to delete it after" },
          { id: "c", text: "Use only approved institutional storage/sharing tools and limit access to who needs it" },
          { id: "d", text: "Compress it into a password-protected file and send it anyway" }
        ],
        explanation: "Student records carry real data-protection obligations. They should only move through approved, monitored institutional channels with access limited to who genuinely needs it — never a personal chat app."
      }
    }
  },
  {
    id: "data-2",
    topic: topicMap.data,
    correctOptionId: "d",
    default: {
      prompt: "You finish a project and no longer need a file containing sensitive data. What should you do with it?",
      options: [
        { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
        { id: "b", text: "Email it to your personal account as a backup" },
        { id: "c", text: "Move it to a public shared drive so others can find it" },
        { id: "d", text: "Delete or archive it following your institution's data retention policy" }
      ],
      explanation: "Data you no longer need should be retired according to policy — keeping it around indefinitely, or moving it somewhere less controlled, increases exposure with no benefit."
    },
    variants: {
      STUDENT: {
        prompt: "You finish a group project and no longer need a file containing other students' contact details. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so the whole class can find it" },
          { id: "d", text: "Delete it, following your institution's guidance on handling classmates' data" }
        ],
        explanation: "Other people's contact details should be retired once you no longer need them — keeping them around, or making them more widely accessible, increases exposure for no benefit."
      },
      LECTURER: {
        prompt: "You finish grading and no longer need a spreadsheet containing students' marks and ID numbers. What should you do with it?",
        options: [
          { id: "a", text: "Leave it in your downloads folder in case it's needed later" },
          { id: "b", text: "Email it to your personal account as a backup" },
          { id: "c", text: "Move it to a public shared drive so others can find it" },
          { id: "d", text: "Delete or archive it following your institution's data retention policy" }
        ],
        explanation: "Marks and ID numbers are exactly the kind of record institutional retention policy exists for — retire it properly rather than letting it sit somewhere less controlled indefinitely."
      }
    }
  },
  {
    id: "reporting-1",
    topic: topicMap.reporting,
    correctOptionId: "a",
    default: {
      prompt: "You accidentally clicked a suspicious link before realizing it might be a phishing attempt. What should you do first?",
      options: [
        { id: "a", text: "Report it immediately through the approved security channel" },
        { id: "b", text: "Say nothing and hope it was harmless" },
        { id: "c", text: "Delete the email and move on" },
        { id: "d", text: "Wait to see if anything bad happens before reporting" }
      ],
      explanation: "Reporting immediately gives security teams the best chance to contain any damage. Delays and silence are what let small incidents turn into bigger ones."
    },
    variants: {
      STUDENT: {
        prompt: "You accidentally clicked a suspicious link in your student email before realizing it might be a phishing attempt. What should you do first?",
        options: [
          { id: "a", text: "Report it immediately through the university's approved reporting channel" },
          { id: "b", text: "Say nothing and hope it was harmless" },
          { id: "c", text: "Delete the email and move on" },
          { id: "d", text: "Wait to see if anything bad happens before reporting" }
        ],
        explanation: "Reporting immediately gives IT the best chance to contain any damage to your account or the wider student network. Delays and silence let small incidents turn into bigger ones."
      },
      LECTURER: {
        prompt: "You accidentally clicked a suspicious link in your staff email before realizing it might be a phishing attempt. What should you do first?",
        options: [
          { id: "a", text: "Report it immediately through the approved security channel" },
          { id: "b", text: "Say nothing and hope it was harmless" },
          { id: "c", text: "Delete the email and move on" },
          { id: "d", text: "Wait to see if anything bad happens before reporting" }
        ],
        explanation: "Reporting immediately gives security teams the best chance to contain any damage — including to systems holding student records that a staff account can reach. Delays let small incidents turn into bigger ones."
      }
    }
  },
  {
    id: "reporting-2",
    topic: topicMap.reporting,
    correctOptionId: "d",
    default: {
      prompt: "Why does reporting a suspected phishing email matter even if you didn't click anything?",
      options: [
        { id: "a", text: "It doesn't matter if you didn't interact with it" },
        { id: "b", text: "Only IT staff need to report suspicious emails" },
        { id: "c", text: "Reporting is only useful after an account has already been compromised" },
        { id: "d", text: "It helps security teams block the sender and warn others who may have received the same email" }
      ],
      explanation: "A single reported email can help block a sender or domain for an entire organization before someone else falls for the same message."
    }
  },
  {
    id: "devices-1",
    topic: topicMap.devices,
    correctOptionId: "d",
    default: {
      prompt: "Your laptop keeps prompting you to install a security update. What's the best practice?",
      options: [
        { id: "a", text: "Postpone it indefinitely since updates can be disruptive" },
        { id: "b", text: "Only install updates once a year" },
        { id: "c", text: "Disable update notifications entirely" },
        { id: "d", text: "Install it promptly — security updates patch known vulnerabilities" }
      ],
      explanation: "Security updates exist specifically to close known vulnerabilities that attackers actively target. Delaying them leaves an open door."
    }
  },
  {
    id: "devices-2",
    topic: topicMap.devices,
    correctOptionId: "b",
    default: {
      prompt: "You need to use public Wi-Fi at a cafe to access institutional systems. What's the safest approach?",
      options: [
        { id: "a", text: "Connect directly and log in as normal" },
        { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
        { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
        { id: "d", text: "Share the same login across multiple public networks for convenience" }
      ],
      explanation: "Public Wi-Fi can expose your internet activity to anyone else on the same network. A Virtual Private Network (VPN) encrypts your connection so your data stays private — always connect through one before accessing work or institution systems on public Wi-Fi."
    },
    variants: {
      STUDENT: {
        prompt: "You need to use public Wi-Fi at a cafe to access the student portal. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before logging in" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your activity to anyone else on the same network. A VPN encrypts your connection so your portal login stays private."
      },
      LECTURER: {
        prompt: "You need to use public Wi-Fi at a conference to access the grading system or student records. What's the safest approach?",
        options: [
          { id: "a", text: "Connect directly and log in as normal" },
          { id: "b", text: "Use an approved Virtual Private Network (VPN) — a tool that encrypts your internet connection — before accessing anything sensitive" },
          { id: "c", text: "Use the Wi-Fi only for less sensitive tasks and hope for the best" },
          { id: "d", text: "Share the same login across multiple public networks for convenience" }
        ],
        explanation: "Public Wi-Fi can expose your activity to anyone else on the same network. A VPN encrypts your connection — always use one before reaching student records or grading systems on public Wi-Fi."
      }
    }
  }
];

function resolveBaselineAudience(institutionCategory: string | null | undefined): BaselineAudience | null {
  if (institutionCategory === "STUDENT" || institutionCategory === "LECTURER") return institutionCategory;
  return null;
}

// The one place both serving and grading resolve a question's wording from
// — keeping them in sync matters: if a lecturer is served the lecturer
// variant but graded against the generic one, a reordered/reworded option
// could silently mark a correct answer wrong.
export function resolveBaselineQuestions(institutionCategory: string | null | undefined) {
  const audience = resolveBaselineAudience(institutionCategory);
  return BASELINE_QUESTIONS.map((question) => {
    const variant = (audience && question.variants?.[audience]) || question.default;
    return {
      id: question.id,
      topic: question.topic,
      correctOptionId: question.correctOptionId,
      prompt: variant.prompt,
      options: variant.options,
      explanation: variant.explanation
    };
  });
}

export const baselineSubmissionSchema = z.object({
  answers: z.record(z.string(), z.string())
});

export async function getBaselineAssessment(userContext?: { tenantId: string; userId: string }) {
  const existingAssessment = await prisma.assessment.findFirst({
    where: { title: "CyberAw3h Baseline Cybersecurity Assessment" }
  });

  const assessment =
    existingAssessment ??
    (await prisma.assessment.create({
      data: {
        title: "CyberAw3h Baseline Cybersecurity Assessment",
        purpose: "Measure initial cybersecurity awareness and generate adaptive risk signals."
      }
    }));

  const existingResult = userContext
    ? await prisma.assessmentResult.findFirst({
        where: { tenantId: userContext.tenantId, userId: userContext.userId, assessmentId: assessment.id },
        orderBy: { createdAt: "desc" }
      })
    : null;

  // Tailored by the logged-in account's own institution category (student
  // vs lecturer, for now) — no separate targeting step for the learner,
  // the login already carries this.
  const user = userContext
    ? await prisma.user.findFirst({
        where: { id: userContext.userId, tenantId: userContext.tenantId },
        select: { institutionCategory: true }
      })
    : null;
  const resolvedQuestions = resolveBaselineQuestions(user?.institutionCategory);

  return {
    assessment,
    alreadyCompleted: Boolean(existingResult),
    existingResult,
    questions: resolvedQuestions.map((question) => ({
      id: question.id,
      topic: question.topic,
      prompt: question.prompt,
      options: question.options
    }))
  };
}

export async function submitBaselineAssessment(
  tenantId: string,
  userId: string,
  input: z.infer<typeof baselineSubmissionSchema>
) {
  const { assessment, existingResult } = await getBaselineAssessment({ tenantId, userId });

  if (existingResult) {
    return { ok: false as const, reason: "You've already completed the baseline assessment." };
  }

  // Grade against the SAME variant the user was actually shown — grading
  // against the generic wording while a lecturer answered the lecturer
  // variant would silently mark correct answers wrong if any option order
  // or phrasing differs.
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    select: { institutionCategory: true }
  });
  const resolvedQuestions = resolveBaselineQuestions(user?.institutionCategory);

  const gradedQuestions = resolvedQuestions.map((question) => {
    const selectedOptionId = input.answers[question.id] ?? "";
    const isCorrect = selectedOptionId === question.correctOptionId;

    return {
      id: question.id,
      topic: question.topic,
      isCorrect,
      selectedOptionId,
      correctOptionId: question.correctOptionId,
      explanation: question.explanation
    };
  });

  const topicGroups = new Map<string, { correct: number; total: number }>();
  for (const question of gradedQuestions) {
    const group = topicGroups.get(question.topic) ?? { correct: 0, total: 0 };
    group.total += 1;
    if (question.isCorrect) group.correct += 1;
    topicGroups.set(question.topic, group);
  }

  const topicBreakdown: Record<string, number> = {};
  for (const [topic, group] of topicGroups) {
    topicBreakdown[topic] = Math.round((group.correct / group.total) * 100);
  }

  const totalCorrect = gradedQuestions.filter((question) => question.isCorrect).length;
  const overallScore = Math.round((totalCorrect / gradedQuestions.length) * 100);

  const result = await prisma.assessmentResult.create({
    data: {
      tenantId,
      userId,
      assessmentId: assessment.id,
      score: overallScore,
      topicBreakdown
    }
  });

  const risks = await Promise.all(
    Object.entries(topicBreakdown).map(([topic, awarenessScore]) => {
      const riskScore = Math.max(0, 100 - awarenessScore);
      const reason =
        riskScore >= 60
          ? "Baseline assessment indicates targeted training is required."
          : "Baseline assessment indicates acceptable awareness.";

      return prisma.riskScore.upsert({
        where: {
          tenantId_userId_topic: {
            tenantId,
            userId,
            topic
          }
        },
        update: {
          score: riskScore,
          reason
        },
        create: {
          tenantId,
          userId,
          topic,
          score: riskScore,
          reason
        }
      });
    })
  );

  return {
    ok: true as const,
    result,
    risks,
    questionResults: gradedQuestions,
    correctCount: totalCorrect,
    totalQuestions: gradedQuestions.length,
    overallRisk: Math.round(
      risks.reduce((total, risk) => total + risk.score, 0) / Math.max(risks.length, 1)
    ),
    recommendedTopics: risks
      .filter((risk) => risk.score >= 45)
      .sort((left, right) => right.score - left.score)
      .map((risk) => risk.topic)
  };
}

export async function getMyRiskProfile(tenantId: string, userId: string) {
  const [latestResult, risks, assessmentResults, quizAttempts, gameSessions] = await Promise.all([
    prisma.assessmentResult.findFirst({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" }
    }),
    prisma.riskScore.findMany({
      where: { tenantId, userId },
      orderBy: { score: "desc" }
    }),
    prisma.assessmentResult.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" },
      take: 10
    }),
    prisma.quizAttempt.findMany({
      where: { tenantId, userId },
      orderBy: { createdAt: "desc" },
      take: 20
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      take: 20
    })
  ]);
  const profile = buildAdaptiveRiskProfile({
    riskScores: risks,
    assessmentResults,
    quizAttempts,
    gameSessions
  });

  return {
    latestResult,
    risks: profile.topics,
    overallRisk: profile.overallRisk,
    riskModel: {
      version: profile.modelVersion,
      confidence: profile.confidence,
      evidenceCounts: profile.evidenceCounts,
      signalCount: profile.signalCount
    }
  };
}
