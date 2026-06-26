import type { ContentModule } from "@prisma/client";

// ---- AI Ingestion (text → module draft) ----

export type IngestInput = {
  rawText: string;
  topicHint?: string;
};

export function ingestTextToModule(input: IngestInput) {
  const lines = input.rawText.trim().split(/\n+/).filter(Boolean);
  const fullText = input.rawText.toLowerCase();

  const rawTitle = lines[0]?.trim() ?? "Security Awareness Module";
  const title = rawTitle.length > 100 ? rawTitle.slice(0, 97) + "..." : rawTitle;

  const bodyText = lines.slice(1).join(" ").trim();
  const sentences = bodyText.match(/[^.!?]+[.!?]+/g) ?? [];
  const summaryRaw = sentences.slice(0, 3).join(" ").trim() || bodyText.slice(0, 400);
  const summary =
    summaryRaw.length > 400 ? summaryRaw.slice(0, 397) + "..." : summaryRaw || "Ingested security awareness content for workspace review.";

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
    ["spear-phishing", "Phishing Awareness"],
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
    ["phishing email", "Email Security"],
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
  for (const [keyword, topic] of map) {
    if (text.includes(keyword)) return topic;
  }
  return "Security Awareness";
}

function detectIngestRiskTags(text: string): string[] {
  const tags: string[] = ["source:ingested"];
  const matchers: [string, string][] = [
    ["phishing", "phishing"],
    ["spear", "spear-phishing"],
    ["password", "password-hygiene"],
    ["mfa", "mfa"],
    ["authenticat", "authentication"],
    ["malware", "malware"],
    ["ransomware", "ransomware"],
    ["social engineer", "social-engineering"],
    ["data protection", "data-protection"],
    ["gdpr", "gdpr-compliance"],
    ["privacy", "privacy"],
    ["incident report", "incident-reporting"],
    ["remote work", "remote-work"],
    ["cloud", "cloud-security"],
    ["mobile", "mobile-security"],
    ["scam", "scam-awareness"],
    ["verif", "verification"],
    ["report", "reporting"]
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
      topic,
      riskTag: focus1,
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
      topic,
      riskTag: focus1,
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
      topic,
      riskTag: focus2,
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

export type TailoringInput = {
  module: ContentModule;
  audience: string;
  riskContext: string;
  tone: string;
  prompt?: string;
  tenantRequirements?: string;
};

export function createTailoredDraftOutput(input: TailoringInput) {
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

export type AdaptiveQuizDraftInput = {
  module: ContentModule;
  prompt?: string;
  weakTopics: string[];
  questionCount: number;
};

export function createAdaptiveQuizDraftOutput(input: AdaptiveQuizDraftInput) {
  const topic = input.module.topic;
  const riskTags = input.weakTopics.length ? input.weakTopics : input.module.riskTags.slice(0, 3);
  const focusTopics = riskTags.length ? riskTags : [topic, "Reporting", "Account Protection"];
  const questions = Array.from({ length: input.questionCount }, (_, index) => {
    const focus = focusTopics[index % focusTopics.length] ?? topic;
    const questionNumber = index + 1;

    return {
      id: `ai-draft-q${questionNumber}`,
      topic,
      riskTag: focus,
      prompt: `Scenario ${questionNumber}: A learner encounters a ${focus.toLowerCase()} risk while working through "${input.module.title}". What is the safest response?`,
      options: [
        {
          id: "a",
          text: "Pause, verify through an approved channel, and report the concern if it remains suspicious."
        },
        {
          id: "b",
          text: "Continue quickly because completing the task matters more than checking the request."
        },
        {
          id: "c",
          text: "Share the message or file with classmates or colleagues to ask what they think."
        },
        {
          id: "d",
          text: "Send login details or sensitive data so the requester can confirm access."
        }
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

export type SimulationDraftInput = {
  module: ContentModule;
  prompt?: string;
  scenarioType: string;
  difficulty: string;
};

export function createSimulationDraftOutput(input: SimulationDraftInput) {
  const topic = input.module.topic;

  return {
    title: `${input.module.title} simulation scenario`,
    moduleId: input.module.id,
    moduleTitle: input.module.title,
    topic,
    difficulty: input.difficulty,
    scenarioType: input.scenarioType,
    prompt: input.prompt,
    scenario:
      `A learner receives a ${input.scenarioType.toLowerCase()} request related to ${topic.toLowerCase()} ` +
      `while working through "${input.module.title}". They must decide whether to verify, report, ignore, or interact.`,
    safeResponse: "Pause, inspect the request, verify through an approved channel, and report suspicious activity.",
    riskyResponses: [
      "Clicking an unverified link.",
      "Submitting credentials or sensitive information.",
      "Ignoring a suspicious request without reporting it."
    ],
    scoring: {
      reported: -10,
      clickedLink: 12,
      ignored: 4,
      submittedCredentials: 24
    },
    reviewRequired: true,
    publishState: "draft_only",
    provider: "local-rules-v1"
  };
}
