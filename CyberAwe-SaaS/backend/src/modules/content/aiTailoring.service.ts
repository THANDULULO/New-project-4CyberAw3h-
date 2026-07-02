import Anthropic from "@anthropic-ai/sdk";
import type { ContentModule } from "@prisma/client";

function getAnthropicClient(): Anthropic | null {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  return new Anthropic({ apiKey: key });
}

function extractText(content: Anthropic.ContentBlock[]): string {
  const block = content.find((c) => c.type === "text");
  return block && block.type === "text" ? block.text.trim() : "";
}

function parseJsonSafely<T>(text: string): T | null {
  const match = text.match(/```json\s*([\s\S]*?)```/) ?? text.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  try {
    return JSON.parse(match ? match[1] ?? match[0] : text) as T;
  } catch {
    return null;
  }
}

// ---- Tailoring Draft ----

export type TailoringInput = {
  module: ContentModule;
  audience: string;
  riskContext: string;
  tone: string;
  prompt?: string;
  tenantRequirements?: string;
};

export async function createTailoredDraftOutput(input: TailoringInput) {
  const client = getAnthropicClient();

  if (client) {
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 600,
        messages: [{
          role: "user",
          content: `You are a cybersecurity awareness content editor. Tailor this training module for the described audience.

Module title: "${input.module.title}"
Topic: ${input.module.topic}
Original summary: ${input.module.summary ?? "Not provided"}
Target audience: ${input.audience}
Workspace requirements: ${input.tenantRequirements ?? "None specified"}
Editor prompt: ${input.prompt ?? "Tailor for local context"}

Respond with a JSON object only (no markdown):
{
  "title": "adapted module title",
  "summary": "2-3 sentence tailored summary using a local example relevant to ${input.audience}",
  "suggestedActivities": ["activity 1", "activity 2", "activity 3"],
  "tone": "${input.tone}"
}`
        }]
      });

      const parsed = parseJsonSafely<{ title: string; summary: string; suggestedActivities: string[]; tone: string }>(
        extractText(message.content)
      );

      if (parsed) {
        return {
          title: parsed.title ?? input.module.title,
          summary: parsed.summary ?? input.module.summary,
          audience: input.audience,
          riskContext: input.riskContext,
          tone: input.tone,
          suggestedActivities: parsed.suggestedActivities ?? [],
          reviewRequired: true,
          provider: "claude-haiku"
        };
      }
    } catch {
      // fall through to local rules
    }
  }

  return {
    title: `${input.module.title} for ${input.audience}`,
    summary: input.module.summary,
    audience: input.audience,
    riskContext: input.riskContext,
    tone: input.tone,
    prompt: input.prompt,
    tenantRequirements: input.tenantRequirements,
    reviewRequired: true,
    suggestedActivities: [
      `Start with a local example about ${input.riskContext}.`,
      "Add a two-question knowledge check.",
      "Include a reporting or game practice action."
    ],
    provider: "local-rules-v1"
  };
}

// ---- Adaptive Quiz Draft ----

export type AdaptiveQuizDraftInput = {
  module: ContentModule;
  prompt?: string;
  weakTopics: string[];
  questionCount: number;
};

export async function createAdaptiveQuizDraftOutput(input: AdaptiveQuizDraftInput) {
  const client = getAnthropicClient();
  const topic = input.module.topic;
  const focusTopics = input.weakTopics.length ? input.weakTopics : [topic, "Reporting", "Account Protection"];

  if (client) {
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1800,
        messages: [{
          role: "user",
          content: `Create a scenario-based cybersecurity quiz for a training module.

Module: "${input.module.title}"
Topic: ${topic}
Focus areas (weakest topics): ${focusTopics.join(", ")}
Number of questions: ${input.questionCount}
Additional guidance: ${input.prompt ?? "Create realistic workplace scenarios"}

Respond with a JSON array only (no markdown). Each question must follow this exact structure:
[
  {
    "topic": "${topic}",
    "riskTag": "specific risk area being tested",
    "prompt": "realistic scenario question — describe a specific workplace situation",
    "options": [
      { "id": "a", "text": "safe and correct option" },
      { "id": "b", "text": "plausible but risky option" },
      { "id": "c", "text": "another incorrect option" },
      { "id": "d", "text": "clearly wrong option" }
    ],
    "correctOptionId": "a",
    "explanation": "Why this is correct and what risk it addresses"
  }
]

Make each scenario specific, realistic, and different. Use workplace contexts like emails, phone calls, file sharing, passwords, or physical access.`
        }]
      });

      const parsed = parseJsonSafely<Array<{
        topic: string; riskTag: string; prompt: string;
        options: Array<{ id: string; text: string }>;
        correctOptionId: string; explanation: string;
      }>>(extractText(message.content));

      if (parsed && Array.isArray(parsed) && parsed.length > 0) {
        return {
          title: `${input.module.title} adaptive quiz draft`,
          moduleId: input.module.id,
          moduleTitle: input.module.title,
          topic,
          passScore: 70,
          prompt: input.prompt,
          weakTopics: focusTopics,
          questions: parsed.map((q, i) => ({ ...q, id: `ai-draft-q${i + 1}` })),
          reviewRequired: true,
          publishState: "draft_only",
          provider: "claude-haiku"
        };
      }
    } catch {
      // fall through to local rules
    }
  }

  const questions = Array.from({ length: input.questionCount }, (_, index) => {
    const focus = focusTopics[index % focusTopics.length] ?? topic;
    const questionNumber = index + 1;
    return {
      id: `ai-draft-q${questionNumber}`,
      topic,
      riskTag: focus,
      prompt: `Scenario ${questionNumber}: A learner encounters a ${focus.toLowerCase()} risk while working through "${input.module.title}". What is the safest response?`,
      options: [
        { id: "a", text: "Pause, verify through an approved channel, and report the concern if it remains suspicious." },
        { id: "b", text: "Continue quickly because completing the task matters more than checking the request." },
        { id: "c", text: "Share the message or file with classmates or colleagues to ask what they think." },
        { id: "d", text: "Send login details or sensitive data so the requester can confirm access." }
      ],
      correctOptionId: "a",
      explanation: `This checks whether the learner can apply ${focus} guidance in context, not just remember a definition.`
    };
  });

  return {
    title: `${input.module.title} adaptive quiz draft`,
    moduleId: input.module.id,
    moduleTitle: input.module.title,
    topic,
    passScore: 70,
    prompt: input.prompt,
    weakTopics: focusTopics,
    questions,
    reviewRequired: true,
    publishState: "draft_only",
    provider: "local-rules-v1"
  };
}

// ---- Simulation Draft ----

export type SimulationDraftInput = {
  module: ContentModule;
  prompt?: string;
  scenarioType: string;
  difficulty: string;
};

export async function createSimulationDraftOutput(input: SimulationDraftInput) {
  const client = getAnthropicClient();
  const topic = input.module.topic;

  if (client) {
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 800,
        messages: [{
          role: "user",
          content: `Create a realistic cybersecurity simulation scenario for employee awareness training.

Module: "${input.module.title}"
Topic: ${topic}
Scenario type: ${input.scenarioType}
Difficulty: ${input.difficulty}
Additional guidance: ${input.prompt ?? "Make it believable and workplace-realistic"}

Respond with a JSON object only (no markdown):
{
  "title": "Scenario title",
  "scenario": "2-3 sentences describing the realistic situation the employee encounters — specific sender, subject line, urgency cues, etc.",
  "safeResponse": "Exactly what the employee should do to stay safe",
  "riskyResponses": ["risky action 1", "risky action 2", "risky action 3"],
  "redFlags": ["specific red flag in this scenario 1", "red flag 2", "red flag 3"],
  "scoring": { "reported": -10, "clickedLink": 15, "ignored": 5, "submittedCredentials": 30 }
}`
        }]
      });

      const parsed = parseJsonSafely<{
        title: string; scenario: string; safeResponse: string;
        riskyResponses: string[]; redFlags: string[];
        scoring: Record<string, number>;
      }>(extractText(message.content));

      if (parsed) {
        return {
          title: parsed.title ?? `${input.module.title} simulation scenario`,
          moduleId: input.module.id,
          moduleTitle: input.module.title,
          topic,
          difficulty: input.difficulty,
          scenarioType: input.scenarioType,
          prompt: input.prompt,
          scenario: parsed.scenario,
          safeResponse: parsed.safeResponse,
          riskyResponses: parsed.riskyResponses ?? [],
          redFlags: parsed.redFlags ?? [],
          scoring: parsed.scoring ?? { reported: -10, clickedLink: 12, ignored: 4, submittedCredentials: 24 },
          reviewRequired: true,
          publishState: "draft_only",
          provider: "claude-haiku"
        };
      }
    } catch {
      // fall through to local rules
    }
  }

  return {
    title: `${input.module.title} simulation scenario`,
    moduleId: input.module.id,
    moduleTitle: input.module.title,
    topic,
    difficulty: input.difficulty,
    scenarioType: input.scenarioType,
    prompt: input.prompt,
    scenario: `A learner receives a ${input.scenarioType.toLowerCase()} request related to ${topic.toLowerCase()} while working through "${input.module.title}". They must decide whether to verify, report, ignore, or interact.`,
    safeResponse: "Pause, inspect the request, verify through an approved channel, and report suspicious activity.",
    riskyResponses: [
      "Clicking an unverified link.",
      "Submitting credentials or sensitive information.",
      "Ignoring a suspicious request without reporting it."
    ],
    redFlags: [],
    scoring: { reported: -10, clickedLink: 12, ignored: 4, submittedCredentials: 24 },
    reviewRequired: true,
    publishState: "draft_only",
    provider: "local-rules-v1"
  };
}

// ---- AI Ingestion (text → module draft) ----

export type IngestInput = {
  rawText: string;
  topicHint?: string;
};

export async function ingestTextToModule(input: IngestInput) {
  const client = getAnthropicClient();

  if (client) {
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 1200,
        messages: [{
          role: "user",
          content: `You are a cybersecurity awareness content editor. Extract and structure training module metadata from the following text.

${input.topicHint ? `Topic hint: ${input.topicHint}\n` : ""}
Source text:
---
${input.rawText.slice(0, 4000)}
---

Respond with a JSON object only (no markdown):
{
  "title": "clear module title (max 80 chars)",
  "topic": "specific cybersecurity topic area",
  "summary": "2-3 sentence plain-English summary of what this module covers and what learners will do differently",
  "difficulty": "FOUNDATIONAL or INTERMEDIATE or ADVANCED",
  "estimatedMinutes": 10,
  "riskTags": ["tag1", "tag2", "tag3"],
  "questions": [
    {
      "topic": "topic area",
      "riskTag": "specific behaviour being tested",
      "prompt": "realistic scenario question based on this content",
      "options": [
        { "id": "a", "text": "safe correct option" },
        { "id": "b", "text": "plausible risky option" },
        { "id": "c", "text": "another wrong option" },
        { "id": "d", "text": "clearly wrong option" }
      ],
      "correctOptionId": "a",
      "explanation": "why this is correct"
    }
  ]
}

Generate exactly 3 questions. Risk tags should be lowercase hyphenated (e.g. phishing, mfa, data-protection). Add "source:ingested" as first tag.`
        }]
      });

      const parsed = parseJsonSafely<{
        title: string; topic: string; summary: string;
        difficulty: string; estimatedMinutes: number;
        riskTags: string[];
        questions: Array<{
          topic: string; riskTag: string; prompt: string;
          options: Array<{ id: string; text: string }>;
          correctOptionId: string; explanation: string;
        }>;
      }>(extractText(message.content));

      if (parsed) {
        const tags = parsed.riskTags ?? [];
        if (!tags.includes("source:ingested")) tags.unshift("source:ingested");
        return {
          title: parsed.title,
          topic: parsed.topic,
          summary: parsed.summary,
          difficulty: parsed.difficulty ?? "FOUNDATIONAL",
          estimatedMinutes: parsed.estimatedMinutes ?? 10,
          riskTags: tags.slice(0, 8),
          questions: parsed.questions ?? []
        };
      }
    } catch {
      // fall through to local rules
    }
  }

  // Local rules fallback
  const lines = input.rawText.trim().split(/\n+/).filter(Boolean);
  const fullText = input.rawText.toLowerCase();
  const rawTitle = lines[0]?.trim() ?? "Security Awareness Module";
  const title = rawTitle.length > 100 ? rawTitle.slice(0, 97) + "..." : rawTitle;
  const bodyText = lines.slice(1).join(" ").trim();
  const sentences = bodyText.match(/[^.!?]+[.!?]+/g) ?? [];
  const summaryRaw = sentences.slice(0, 3).join(" ").trim() || bodyText.slice(0, 400);
  const summary = summaryRaw.length > 400 ? summaryRaw.slice(0, 397) + "..." : summaryRaw || "Ingested security awareness content for workspace review.";
  const topic = input.topicHint?.trim() || detectIngestTopic(fullText);
  const wordCount = input.rawText.split(/\s+/).length;
  const difficulty = wordCount < 150 ? "FOUNDATIONAL" : wordCount < 400 ? "INTERMEDIATE" : "ADVANCED";
  const estimatedMinutes = Math.max(5, Math.min(60, Math.ceil(wordCount / 150)));
  const riskTags = detectIngestRiskTags(fullText);
  const questions = generateIngestionQuiz(title, topic, riskTags);
  return { title, topic, summary, difficulty, estimatedMinutes, riskTags, questions };
}

function detectIngestTopic(text: string): string {
  const map: [string, string][] = [
    ["phishing", "Phishing Awareness"],
    ["password", "Password Security"],
    ["credential", "Credential Protection"],
    ["multi-factor", "Multi-Factor Authentication"],
    [" mfa ", "Multi-Factor Authentication"],
    ["ransomware", "Ransomware Awareness"],
    ["malware", "Malware Prevention"],
    ["social engineering", "Social Engineering"],
    ["data protection", "Data Protection"],
    ["privacy", "Data Privacy"],
    ["email security", "Email Security"],
    ["usb", "Physical Security"],
    ["remote work", "Remote Work Security"],
    ["cloud", "Cloud Security"],
    ["mobile", "Mobile Device Security"],
    ["incident", "Incident Reporting"],
    ["scam", "Scam Awareness"],
    ["fraud", "Fraud Prevention"],
    ["insider", "Insider Risk"],
    ["zero trust", "Zero Trust Principles"],
    ["supply chain", "Supply Chain Risk"]
  ];
  for (const [keyword, t] of map) {
    if (text.includes(keyword)) return t;
  }
  return "Security Awareness";
}

function detectIngestRiskTags(text: string): string[] {
  const tags: string[] = ["source:ingested"];
  const matchers: [string, string][] = [
    ["phishing", "phishing"], ["spear", "spear-phishing"],
    ["password", "password-hygiene"], ["mfa", "mfa"],
    ["authenticat", "authentication"], ["malware", "malware"],
    ["ransomware", "ransomware"], ["social engineer", "social-engineering"],
    ["data protection", "data-protection"], ["gdpr", "gdpr-compliance"],
    ["privacy", "privacy"], ["incident report", "incident-reporting"],
    ["remote work", "remote-work"], ["cloud", "cloud-security"],
    ["mobile", "mobile-security"], ["scam", "scam-awareness"],
    ["verif", "verification"], ["report", "reporting"]
  ];
  for (const [keyword, tag] of matchers) {
    if (text.includes(keyword) && !tags.includes(tag)) tags.push(tag);
  }
  return tags.slice(0, 8);
}

function generateIngestionQuiz(title: string, topic: string, riskTags: string[]) {
  const displayTags = riskTags.filter((t) => !t.startsWith("source:")).slice(0, 2);
  const focus1 = displayTags[0] ?? topic;
  const focus2 = displayTags[1] ?? "Reporting";
  return [
    {
      topic, riskTag: focus1,
      prompt: `Based on the guidance in "${title}", which action best demonstrates the safe behaviour described?`,
      options: [
        { id: "a", text: "Pause, verify through an approved channel, and report any concern." },
        { id: "b", text: "Act quickly to avoid causing any delay in normal operations." },
        { id: "c", text: "Share the request with colleagues to get a second opinion." },
        { id: "d", text: "Wait and do nothing unless the situation gets worse." }
      ],
      correctOptionId: "a",
      explanation: "The training promotes verification and early reporting before taking action."
    },
    {
      topic, riskTag: focus1,
      prompt: `What is the most important reason to apply the ${focus1} guidance from this module?`,
      options: [
        { id: "a", text: "It reduces the chance of a successful attack and creates an audit trail." },
        { id: "b", text: "It eliminates all cybersecurity risk from the organisation." },
        { id: "c", text: "It proves that IT teams do not need to monitor systems." },
        { id: "d", text: "It speeds up response time so incidents can be ignored." }
      ],
      correctOptionId: "a",
      explanation: "Applying the guidance reduces attack surface and supports accountability."
    },
    {
      topic, riskTag: focus2,
      prompt: `If a learner encounters a suspicious situation related to ${topic.toLowerCase()}, what is the recommended first step?`,
      options: [
        { id: "a", text: "Report it through the official channel even if unsure." },
        { id: "b", text: "Ignore it because there is no confirmation of a threat." },
        { id: "c", text: "Handle it independently to avoid worrying others." },
        { id: "d", text: "Forward it to external contacts for their opinion." }
      ],
      correctOptionId: "a",
      explanation: "Early, uncertain reports help security teams catch threats before they escalate."
    }
  ];
}
