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

export const baselineSubmissionSchema = z.object({
  answers: z.record(z.string(), z.number().min(0).max(100))
});

export async function getBaselineAssessment() {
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

  return {
    assessment,
    questions: [
      {
        id: "phishing",
        topic: topicMap.phishing,
        prompt: "How confident are you spotting suspicious links, spoofed domains, and urgent payment requests?"
      },
      {
        id: "passwords",
        topic: topicMap.passwords,
        prompt: "How consistently do you use unique passwords and multi-factor authentication?"
      },
      {
        id: "data",
        topic: topicMap.data,
        prompt: "How carefully do you classify, share, and store institutional data?"
      },
      {
        id: "reporting",
        topic: topicMap.reporting,
        prompt: "How quickly would you report a suspected phishing email or account compromise?"
      },
      {
        id: "devices",
        topic: topicMap.devices,
        prompt: "How well do you secure laptops, mobile devices, browsers, and updates?"
      }
    ]
  };
}

export async function submitBaselineAssessment(
  tenantId: string,
  userId: string,
  input: z.infer<typeof baselineSubmissionSchema>
) {
  const { assessment } = await getBaselineAssessment();
  const entries = Object.entries(input.answers).filter(([topic]) => topic in topicMap);
  const averageScore =
    entries.length === 0
      ? 0
      : Math.round(entries.reduce((total, [, score]) => total + score, 0) / entries.length);

  const result = await prisma.assessmentResult.create({
    data: {
      tenantId,
      userId,
      assessmentId: assessment.id,
      score: averageScore,
      topicBreakdown: input.answers
    }
  });

  const risks = await Promise.all(
    entries.map(([topicKey, awarenessScore]) => {
      const riskScore = Math.max(0, 100 - awarenessScore);
      const topic = topicMap[topicKey as keyof typeof topicMap];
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
    result,
    risks,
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
