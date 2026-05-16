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
