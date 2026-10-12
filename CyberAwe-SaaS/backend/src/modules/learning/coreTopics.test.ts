import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CORE_TOPICS, getCoreTopic, isCoreTopicKey, resolveCoreTopicKey, resolveCoreTopicKeys } from "./coreTopics.js";

describe("core topics", () => {
  it("defines the five journey topics with unique keys", () => {
    assert.deepEqual(
      CORE_TOPICS.map((topic) => topic.key),
      ["phishing", "passwords", "data", "reporting", "devices"]
    );
    assert.equal(new Set(CORE_TOPICS.map((topic) => topic.label)).size, 5);
  });

  it("looks topics up by key", () => {
    assert.equal(getCoreTopic("phishing")?.label, "Phishing Awareness");
    assert.equal(getCoreTopic("nope"), null);
    assert.equal(isCoreTopicKey("devices"), true);
    assert.equal(isCoreTopicKey("Device Security"), false);
  });
});

describe("resolveCoreTopicKey", () => {
  it("accepts a key or the exact baseline label, in any case", () => {
    assert.equal(resolveCoreTopicKey("passwords"), "passwords");
    assert.equal(resolveCoreTopicKey("Password Security"), "passwords");
    assert.equal(resolveCoreTopicKey("  data handling "), "data");
  });

  it("maps specific free-text topics onto a core topic", () => {
    assert.equal(resolveCoreTopicKey("SMS Phishing"), "phishing");
    assert.equal(resolveCoreTopicKey("Password Spray and Credential Attack"), "passwords");
    assert.equal(resolveCoreTopicKey("Backup and Recovery Security"), "data");
    assert.equal(resolveCoreTopicKey("Ransomware Response"), "reporting");
    assert.equal(resolveCoreTopicKey("IoT and Smart Device Security"), "devices");
  });

  it("returns null for empty or unmatched topics", () => {
    assert.equal(resolveCoreTopicKey(""), null);
    assert.equal(resolveCoreTopicKey(null), null);
    assert.equal(resolveCoreTopicKey(undefined), null);
    assert.equal(resolveCoreTopicKey("Cyber Mastery Certification"), null);
  });

  it("picks the first core topic when several match, and resolveCoreTopicKeys returns all", () => {
    const keys = resolveCoreTopicKeys("Student Identity Fraud");
    assert.ok(keys.length >= 2);
    assert.equal(resolveCoreTopicKey("Student Identity Fraud"), keys[0]);
    assert.deepEqual(resolveCoreTopicKeys("Cyber Mastery Certification"), []);
  });
});
