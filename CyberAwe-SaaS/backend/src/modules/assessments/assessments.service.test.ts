import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveBaselineQuestions } from "./assessments.service.js";

describe("resolveBaselineQuestions", () => {
  it("returns 10 questions regardless of audience", () => {
    for (const category of [undefined, null, "STUDENT", "LECTURER", "IT_STAFF", "MANAGEMENT"]) {
      const questions = resolveBaselineQuestions("user-1", category);
      assert.equal(questions.length, 10);
    }
  });

  it("draws exactly 2 questions per topic", () => {
    const questions = resolveBaselineQuestions("user-1", "STUDENT");
    const perTopic = new Map<string, number>();
    for (const question of questions) {
      perTopic.set(question.topic, (perTopic.get(question.topic) ?? 0) + 1);
    }
    assert.equal(perTopic.size, 5, "expected exactly 5 distinct topics");
    for (const count of perTopic.values()) assert.equal(count, 2);
  });

  it("is stable — the same userId and category always draws the exact same question set", () => {
    const first = resolveBaselineQuestions("user-42", "LECTURER");
    const second = resolveBaselineQuestions("user-42", "LECTURER");
    assert.deepEqual(first, second);
  });

  it("varies the drawn question set across different users, not just the wording", () => {
    // With a 4-question pool per topic drawing 2, there are C(4,2) = 6
    // possible combinations per topic — enough that a decent sample of
    // distinct userIds should not all land on the identical draw.
    const draws = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const questions = resolveBaselineQuestions(`user-${i}`, "STUDENT");
      draws.add(questions.map((q) => q.id).join(","));
    }
    assert.ok(draws.size > 1, "expected different users to draw different question sets at least some of the time");
  });

  it("serves the student-flavored wording for a STUDENT account when that question is drawn", () => {
    // phishing-1 isn't guaranteed to be drawn for every seed, so search a
    // spread of userIds for one where it is, rather than assuming a fixed id.
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`student-${i}`, "STUDENT");
      const phishing1 = questions.find((q) => q.id === "phishing-1");
      if (!phishing1) continue;
      assert.match(phishing1.prompt, /student portal/i);
      return;
    }
    assert.fail("phishing-1 was never drawn across 50 sample userIds for STUDENT — seeding may be broken");
  });

  it("serves the lecturer-flavored wording for a LECTURER account when that question is drawn", () => {
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`lecturer-${i}`, "LECTURER");
      const phishing1 = questions.find((q) => q.id === "phishing-1");
      if (!phishing1) continue;
      assert.match(phishing1.prompt, /grading system/i);
      return;
    }
    assert.fail("phishing-1 was never drawn across 50 sample userIds for LECTURER — seeding may be broken");
  });

  it("falls back to the generic wording for a category with no dedicated variant", () => {
    // All 7 real InstitutionCategory values now have dedicated wording, so
    // to exercise the fallback path we use a string that isn't one of them.
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`unknownrole-${i}`, "SOME_UNRECOGNISED_CATEGORY");
      const phishing1 = questions.find((q) => q.id === "phishing-1");
      if (!phishing1) continue;
      assert.doesNotMatch(phishing1.prompt, /student portal|grading system/i);
      return;
    }
    assert.fail("phishing-1 was never drawn across 50 sample userIds — seeding may be broken");
  });

  it("serves the IT_STAFF-flavored wording for an IT_STAFF account when that question is drawn", () => {
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`itstaff-${i}`, "IT_STAFF");
      const phishing1 = questions.find((q) => q.id === "phishing-1");
      if (!phishing1) continue;
      assert.match(phishing1.prompt, /privileged admin credentials/i);
      return;
    }
    assert.fail("phishing-1 was never drawn across 50 sample userIds for IT_STAFF — seeding may be broken");
  });

  it("serves the EXECUTIVE-flavored wording for an EXECUTIVE account when that question is drawn", () => {
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`executive-${i}`, "EXECUTIVE");
      const phishing4 = questions.find((q) => q.id === "phishing-4");
      if (!phishing4) continue;
      assert.match(phishing4.prompt, /board member|wire transfer/i);
      return;
    }
    assert.fail("phishing-4 was never drawn across 50 sample userIds for EXECUTIVE — seeding may be broken");
  });

  it("serves the EXTERNAL_AUDITOR-flavored wording for an EXTERNAL_AUDITOR account when that question is drawn", () => {
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`auditor-${i}`, "EXTERNAL_AUDITOR");
      const data2 = questions.find((q) => q.id === "data-2");
      if (!data2) continue;
      assert.match(data2.prompt, /working papers|engagement/i);
      return;
    }
    assert.fail("data-2 was never drawn across 50 sample userIds for EXTERNAL_AUDITOR — seeding may be broken");
  });

  it("serves the ADMIN_STAFF-flavored wording for an ADMIN_STAFF account when that question is drawn", () => {
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`adminstaff-${i}`, "ADMIN_STAFF");
      const dataQ = questions.find((q) => q.id === "data-1");
      if (!dataQ) continue;
      assert.match(dataQ.prompt, /enrollment|student records/i);
      return;
    }
    assert.fail("data-1 was never drawn across 50 sample userIds for ADMIN_STAFF — seeding may be broken");
  });

  it("serves the MANAGEMENT-flavored wording for a MANAGEMENT account when that question is drawn", () => {
    for (let i = 0; i < 50; i++) {
      const questions = resolveBaselineQuestions(`management-${i}`, "MANAGEMENT");
      const passwords1 = questions.find((q) => q.id === "passwords-1");
      if (!passwords1) continue;
      assert.match(passwords1.prompt, /management accounts|budget/i);
      return;
    }
    assert.fail("passwords-1 was never drawn across 50 sample userIds for MANAGEMENT — seeding may be broken");
  });

  it("falls back to the generic wording for an unset/unknown category", () => {
    const withUndefined = resolveBaselineQuestions("same-user", undefined);
    const withNull = resolveBaselineQuestions("same-user", null);
    assert.deepEqual(withUndefined, withNull);
  });

  it("keeps the same correctOptionId across every audience for a given question — only wording should vary, never the answer key", () => {
    // Search across a spread of users so every question id is eventually
    // drawn under all three audiences, then compare answer keys directly.
    const audienceKeys = ["generic", "STUDENT", "LECTURER", "ADMIN_STAFF", "IT_STAFF", "MANAGEMENT", "EXECUTIVE", "EXTERNAL_AUDITOR"] as const;
    const byAudience: Record<string, Map<string, string>> = {};
    for (const key of audienceKeys) byAudience[key] = new Map();

    for (let i = 0; i < 60; i++) {
      for (const key of audienceKeys) {
        const category = key === "generic" ? undefined : key;
        for (const question of resolveBaselineQuestions(`sweep-${key}-${i}`, category)) {
          byAudience[key].set(question.id, question.correctOptionId);
        }
      }
    }

    for (const [id, genericAnswer] of byAudience.generic) {
      for (const key of audienceKeys) {
        if (key === "generic") continue;
        if (byAudience[key].has(id)) {
          assert.equal(byAudience[key].get(id), genericAnswer, `mismatch on ${id} (${key} vs generic)`);
        }
      }
    }
  });

  it("every question's correctOptionId actually exists in its own served options, for every audience", () => {
    for (const category of [undefined, "STUDENT", "LECTURER", "ADMIN_STAFF", "IT_STAFF", "MANAGEMENT", "EXECUTIVE", "EXTERNAL_AUDITOR"]) {
      for (let i = 0; i < 15; i++) {
        const questions = resolveBaselineQuestions(`integrity-${i}`, category);
        for (const question of questions) {
          const ids = question.options.map((option) => option.id);
          assert.ok(
            ids.includes(question.correctOptionId),
            `${question.id} (${category ?? "generic"}): correctOptionId "${question.correctOptionId}" not among options [${ids.join(", ")}]`
          );
        }
      }
    }
  });

  it("every question has exactly 4 options for every audience", () => {
    for (const category of [undefined, "STUDENT", "LECTURER", "ADMIN_STAFF", "IT_STAFF", "MANAGEMENT", "EXECUTIVE", "EXTERNAL_AUDITOR"]) {
      const questions = resolveBaselineQuestions("options-check", category);
      for (const question of questions) {
        assert.equal(question.options.length, 4, `${question.id} (${category ?? "generic"}) does not have 4 options`);
      }
    }
  });
});
