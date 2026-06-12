import Anthropic from "@anthropic-ai/sdk";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";

function getClient(): Anthropic {
  if (!env.anthropicApiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured.");
  }
  return new Anthropic({ apiKey: env.anthropicApiKey });
}

function extractText(content: Anthropic.ContentBlock[]): string {
  const block = content.find((c) => c.type === "text");
  return block && block.type === "text" ? block.text : "";
}

export async function getRiskNarrative(userId: string, tenantId: string): Promise<string> {
  const [riskScores, recentEvents] = await Promise.all([
    prisma.riskScore.findMany({
      where: { userId, tenantId },
      orderBy: { score: "desc" },
      take: 5
    }),
    prisma.learningEvent.findMany({
      where: { userId, tenantId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { eventType: true, topic: true, riskSignal: true }
    })
  ]);

  if (riskScores.length === 0) {
    return "Complete your first training module or simulation to receive a personalized risk assessment.";
  }

  const topRisks = riskScores.slice(0, 3);
  const recentSignals = recentEvents
    .map((e) => `${e.eventType}${e.topic ? ` on ${e.topic}` : ""}`)
    .slice(0, 5)
    .join(", ");

  const prompt = `You are a cybersecurity awareness coach writing a brief personal risk assessment for an employee.

Behavioural data:
- Top risk areas (topic → score out of 100, higher = more risk): ${topRisks.map((r) => `${r.topic}: ${r.score}`).join(", ")}
- Recent activity signals: ${recentSignals || "none recorded yet"}

Write exactly 2–3 plain English sentences. State what the person is most vulnerable to, why it matters to them specifically, and one concrete action they should take today. Be direct but encouraging. No bullet points, no jargon.`;

  const client = getClient();
  const message = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 220,
    messages: [{ role: "user", content: prompt }]
  });

  return extractText(message.content);
}

export async function getCampaignAIReport(campaignId: string, tenantId: string): Promise<string> {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, tenantId },
    include: {
      assignments: {
        include: {
          quizAttempts: { orderBy: { createdAt: "desc" }, take: 1 }
        }
      },
      contentModule: { select: { title: true, topic: true } }
    }
  });

  if (!campaign) throw new Error("Campaign not found.");

  const total = campaign.assignments.length;
  const completed = campaign.assignments.filter((a) => a.completedAt).length;
  const passed = campaign.assignments.filter((a) => a.quizAttempts[0]?.passed === true).length;
  const scores = campaign.assignments.flatMap((a) => a.quizAttempts.slice(0, 1).map((q) => q.score));
  const avgScore = scores.length > 0 ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length) : 0;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const passRate = completed > 0 ? Math.round((passed / completed) * 100) : 0;

  const prompt = `You are writing an executive summary for a cybersecurity training campaign report.

Campaign: "${campaign.name}"
Topic: ${campaign.contentModule?.topic ?? "General Security Awareness"}
Module: ${campaign.contentModule?.title ?? "Unspecified"}
Enrolled: ${total} employees
Completion rate: ${completionRate}%
Quiz pass rate: ${passRate}% (of completions)
Average quiz score: ${avgScore}%

Write one concise executive paragraph (4–5 sentences) suitable for a CISO or board briefing. Include the key metrics, identify the main concern if completion or pass rate is below 80%, and recommend one specific follow-up action. Tone: professional, factual, action-oriented.`;

  const client = getClient();
  const message = await client.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 380,
    messages: [{ role: "user", content: prompt }]
  });

  return extractText(message.content);
}
