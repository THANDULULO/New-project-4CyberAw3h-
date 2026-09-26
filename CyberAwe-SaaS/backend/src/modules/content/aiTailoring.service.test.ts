import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ContentStatus, ContentType, type ContentModule } from "@prisma/client";
import { createAdaptiveQuizDraftOutput } from "./aiTailoring.service.js";

const module = {
  id: "module-1",
  tenantId: "tenant-1",
  sourceModuleId: null,
  title: "Phishing Defense Basics",
  topic: "Phishing Awareness",
  summary: "Spot suspicious messages and report them through approved channels.",
  body: null,
  videoUrl: null,
  learnFolderId: null,
  contentType: ContentType.MODULE,
  difficulty: "FOUNDATIONAL",
  estimatedMinutes: 10,
  targetCategories: [],
  riskTags: ["phishing", "reporting"],
  status: ContentStatus.DRAFT,
  isPlatform: false,
  createdById: null,
  createdAt: new Date("2026-05-16T12:00:00.000Z"),
  updatedAt: new Date("2026-05-16T12:00:00.000Z")
} satisfies ContentModule;

describe("createAdaptiveQuizDraftOutput", () => {
  it("creates draft-only reviewable quiz questions from module context", async () => {
    const draft = await createAdaptiveQuizDraftOutput({
      module,
      prompt: "Focus on reporting and credential theft.",
      weakTopics: ["reporting", "credentials"],
      questionCount: 4
    });

    assert.equal(draft.publishState, "draft_only");
    assert.equal(draft.reviewRequired, true);
    assert.equal(draft.questions.length, 4);
    assert.equal(draft.questions[0]?.topic, "Phishing Awareness");
    assert.deepEqual(draft.weakTopics, ["reporting", "credentials"]);
    assert.ok(draft.questions.every((question: { correctOptionId: string }) => question.correctOptionId === "a"));
  });
});
