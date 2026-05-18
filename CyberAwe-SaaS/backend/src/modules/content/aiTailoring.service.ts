import type { ContentModule } from "@prisma/client";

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
