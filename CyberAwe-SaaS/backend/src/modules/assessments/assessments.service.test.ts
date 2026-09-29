import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveBaselineQuestions } from "./assessments.service.js";

describe("resolveBaselineQuestions", () => {
  it("returns 10 questions regardless of audience", () => {
    for (const category of [undefined, null, "STUDENT", "LECTURER", "IT_STAFF", "MANAGEMENT"]) {
      const questions = resolveBaselineQuestions(category);
      assert.equal(questions.length, 10);
    }
  });

  it("serves the student-flavored wording for a STUDENT account", () => {
    const questions = resolveBaselineQuestions("STUDENT");
    const phishing1 = questions.find((q) => q.id === "phishing-1");
    assert.ok(phishing1);
    assert.match(phishing1!.prompt, /student portal/i);
  });

  it("serves the lecturer-flavored wording for a LECTURER account", () => {
    const questions = resolveBaselineQuestions("LECTURER");
    const phishing1 = questions.find((q) => q.id === "phishing-1");
    assert.ok(phishing1);
    assert.match(phishing1!.prompt, /grading system/i);
  });

  it("falls back to the generic wording for a category with no dedicated variant", () => {
    const questions = resolveBaselineQuestions("IT_STAFF");
    const phishing1 = questions.find((q) => q.id === "phishing-1");
    assert.ok(phishing1);
    assert.doesNotMatch(phishing1!.prompt, /student portal|grading system/i);
  });

  it("falls back to the generic wording for an unset/unknown category", () => {
    const withUndefined = resolveBaselineQuestions(undefined);
    const withNull = resolveBaselineQuestions(null);
    assert.deepEqual(withUndefined, withNull);
  });

  it("keeps the same correctOptionId across every audience for a given question — only wording should vary, never the answer key", () => {
    const generic = resolveBaselineQuestions(undefined);
    const student = resolveBaselineQuestions("STUDENT");
    const lecturer = resolveBaselineQuestions("LECTURER");

    for (let i = 0; i < generic.length; i++) {
      assert.equal(student[i].correctOptionId, generic[i].correctOptionId, `mismatch on ${generic[i].id} (student)`);
      assert.equal(lecturer[i].correctOptionId, generic[i].correctOptionId, `mismatch on ${generic[i].id} (lecturer)`);
    }
  });

  it("every question's correctOptionId actually exists in its own served options, for every audience", () => {
    for (const category of [undefined, "STUDENT", "LECTURER"]) {
      const questions = resolveBaselineQuestions(category);
      for (const question of questions) {
        const ids = question.options.map((option) => option.id);
        assert.ok(
          ids.includes(question.correctOptionId),
          `${question.id} (${category ?? "generic"}): correctOptionId "${question.correctOptionId}" not among options [${ids.join(", ")}]`
        );
      }
    }
  });

  it("every question has exactly 4 options for every audience", () => {
    for (const category of [undefined, "STUDENT", "LECTURER"]) {
      const questions = resolveBaselineQuestions(category);
      for (const question of questions) {
        assert.equal(question.options.length, 4, `${question.id} (${category ?? "generic"}) does not have 4 options`);
      }
    }
  });
});
