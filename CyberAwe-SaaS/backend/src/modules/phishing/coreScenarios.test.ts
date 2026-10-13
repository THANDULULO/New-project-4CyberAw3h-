import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CORE_TOPIC_KEYS } from "../learning/coreTopics.js";
import { CORE_SCENARIOS, topicKeyForTemplateTopic } from "./coreScenarios.js";
import { evaluateChoice, parseScenarioContent, toLearnerView } from "./simulationChoices.js";

describe("core simulation scenarios", () => {
  it("has exactly one scenario for each of the five core topics", () => {
    assert.deepEqual(
      CORE_SCENARIOS.map((scenario) => scenario.topicKey).sort(),
      [...CORE_TOPIC_KEYS].sort()
    );
    assert.equal(new Set(CORE_SCENARIOS.map((scenario) => scenario.id)).size, CORE_SCENARIOS.length);
  });

  it("keeps phishing as the email inbox and gives every other topic its own format", () => {
    const formats = Object.fromEntries(CORE_SCENARIOS.map((scenario) => [scenario.topicKey, scenario.format]));
    assert.equal(formats.phishing, "EMAIL");
    assert.deepEqual(
      [formats.passwords, formats.data, formats.reporting, formats.devices].sort(),
      ["DEVICE", "FILE_SHARE", "PROMPT", "REPORT"]
    );
  });

  it("gives every choice-based scenario well-formed, answerable content", () => {
    for (const scenario of CORE_SCENARIOS.filter((candidate) => candidate.format !== "EMAIL")) {
      const content = parseScenarioContent(scenario.content);
      assert.ok(content, `${scenario.id} has parseable content`);
      assert.ok(content.context.length >= 2, `${scenario.id} sets the scene`);
      assert.ok(content.takeaway.length > 0, `${scenario.id} has a takeaway`);

      const ids = content.choices.map((choice) => choice.id);
      assert.equal(new Set(ids).size, ids.length, `${scenario.id} choice ids are unique`);
      assert.ok(content.choices.some((choice) => choice.safe), `${scenario.id} has a safe choice`);
      assert.ok(content.choices.some((choice) => !choice.safe), `${scenario.id} has a risky choice`);

      for (const choice of content.choices) {
        assert.ok(choice.explain.length > 0, `${scenario.id}/${choice.id} explains itself`);
        if (choice.safe) assert.ok(choice.riskDelta < 0, `${scenario.id}/${choice.id} lowers risk`);
        else assert.ok(choice.riskDelta > 0, `${scenario.id}/${choice.id} raises risk`);
      }
    }
  });
});

describe("scenario choices", () => {
  const mfa = CORE_SCENARIOS.find((scenario) => scenario.id === "unexpected-mfa-prompt")!;
  const content = parseScenarioContent(mfa.content)!;

  it("hides which option is safe from the learner until they answer", () => {
    const view = toLearnerView(content);
    for (const choice of view.choices) {
      assert.deepEqual(Object.keys(choice).sort(), ["id", "label"]);
    }
  });

  it("returns the chosen option, and every option's verdict, once answered", () => {
    const result = evaluateChoice(content, "approve");
    assert.ok(result);
    assert.equal(result.choice.safe, false);
    assert.equal(result.reveal.length, content.choices.length);
    assert.ok(result.reveal.find((option) => option.id === "deny-report")?.safe);
  });

  it("rejects an unknown choice and unusable content", () => {
    assert.equal(evaluateChoice(content, "nope"), null);
    assert.equal(parseScenarioContent(null), null);
    assert.equal(parseScenarioContent({ headline: "x", context: [], choices: [{ id: "a" }] }), null);
  });
});

describe("topicKeyForTemplateTopic", () => {
  it("maps the free-text topics of existing scenarios onto the five core topics", () => {
    assert.equal(topicKeyForTemplateTopic("Phishing Awareness"), "phishing");
    assert.equal(topicKeyForTemplateTopic("Social Engineering"), "phishing");
    assert.equal(topicKeyForTemplateTopic("Passwords and MFA"), "passwords");
    assert.equal(topicKeyForTemplateTopic("Account Security"), "passwords");
    assert.equal(topicKeyForTemplateTopic("Privacy"), "data");
    assert.equal(topicKeyForTemplateTopic("Incident Response"), "reporting");
    assert.equal(topicKeyForTemplateTopic("Safe Browsing"), "devices");
    assert.equal(topicKeyForTemplateTopic("Cooking"), null);
  });
});
