import type { CoreTopicKey } from "../learning/coreTopics.js";

// Simulation scenarios other than the phishing inbox are answered by picking one of a
// few choices. The scenario's screen and its choices live in SimulationTemplate.content.

export type SimulationChoice = {
  id: string;
  label: string;
  // True when this is a response a careful person would give.
  safe: boolean;
  // Added to the learner's risk score for the topic (negative lowers it).
  riskDelta: number;
  // Shown after answering: why this response is safe or not.
  explain: string;
};

export type SimulationScenarioContent = {
  // What the learner is looking at, as a short heading ("Approve sign-in?").
  headline: string;
  // The mock screen: a few short lines (who, where, what).
  context: string[];
  choices: SimulationChoice[];
  // One line to take away once they have answered.
  takeaway: string;
};

export type SimulationFormat = "EMAIL" | "PROMPT" | "FILE_SHARE" | "REPORT" | "DEVICE";

export function parseScenarioContent(value: unknown): SimulationScenarioContent | null {
  if (!value || typeof value !== "object") return null;
  const content = value as Partial<SimulationScenarioContent>;
  if (typeof content.headline !== "string" || !Array.isArray(content.context) || !Array.isArray(content.choices)) {
    return null;
  }
  const choices = content.choices.filter(
    (choice): choice is SimulationChoice =>
      Boolean(choice) &&
      typeof choice.id === "string" &&
      typeof choice.label === "string" &&
      typeof choice.safe === "boolean" &&
      typeof choice.riskDelta === "number" &&
      typeof choice.explain === "string"
  );
  if (choices.length < 2) return null;
  return {
    headline: content.headline,
    context: content.context.filter((line): line is string => typeof line === "string"),
    choices,
    takeaway: typeof content.takeaway === "string" ? content.takeaway : ""
  };
}

// What a learner sees before answering: the choices without the answers.
export function toLearnerView(content: SimulationScenarioContent) {
  return {
    headline: content.headline,
    context: content.context,
    choices: content.choices.map((choice) => ({ id: choice.id, label: choice.label }))
  };
}

export function evaluateChoice(content: SimulationScenarioContent, choiceId: string) {
  const choice = content.choices.find((candidate) => candidate.id === choiceId);
  if (!choice) return null;
  return {
    choice,
    // Reveal every option's verdict once the learner has answered.
    reveal: content.choices.map((candidate) => ({
      id: candidate.id,
      label: candidate.label,
      safe: candidate.safe,
      explain: candidate.explain
    })),
    takeaway: content.takeaway
  };
}

export type CoreScenarioDefinition = {
  id: string;
  topicKey: CoreTopicKey;
  format: SimulationFormat;
  title: string;
  topic: string;
  difficulty: "FOUNDATIONAL";
  scenario: string;
  reason: string;
  riskTags: string[];
  content: SimulationScenarioContent | null;
};
