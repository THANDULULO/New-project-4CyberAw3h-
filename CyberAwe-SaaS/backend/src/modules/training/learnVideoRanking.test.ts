import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RECOMMENDED_RISK_THRESHOLD, rankLearnVideos } from "./learnVideoRanking.js";

const videos = [
  { id: "a", title: "Passwords 101", topic: "Credential Hygiene" },
  { id: "b", title: "Spot a Phish", topic: "Phishing" },
  { id: "c", title: "Ransomware Basics", topic: "Malware" },
  { id: "d", title: "Reporting Incidents", topic: "Incident Reporting" }
];

describe("rankLearnVideos", () => {
  it("puts videos for high-risk topics first, highest risk first", () => {
    const ranked = rankLearnVideos(videos, [
      { topic: "Malware", score: 60 },
      { topic: "Phishing", score: 80 }
    ]);

    assert.deepEqual(
      ranked.map((video) => video.id),
      ["b", "c", "a", "d"]
    );
    assert.equal(ranked[0].recommended, true);
    assert.equal(ranked[1].recommended, true);
    assert.equal(ranked[2].recommended, false);
  });

  it("uses the same threshold as the baseline recommendedTopics rule", () => {
    assert.equal(RECOMMENDED_RISK_THRESHOLD, 45);

    const ranked = rankLearnVideos(videos, [
      { topic: "Phishing", score: 44 },
      { topic: "Malware", score: 45 }
    ]);

    assert.equal(ranked.find((video) => video.id === "b")?.recommended, false);
    assert.equal(ranked.find((video) => video.id === "c")?.recommended, true);
  });

  it("matches topics case-insensitively and by containment", () => {
    const ranked = rankLearnVideos(videos, [{ topic: "  spear PHISHING ", score: 70 }]);
    assert.equal(ranked[0].id, "b");
    assert.equal(ranked[0].recommended, true);
  });

  it("does not let a very short topic match everything", () => {
    const ranked = rankLearnVideos(videos, [{ topic: "ai", score: 90 }]);
    assert.ok(ranked.every((video) => video.recommended === false));
  });

  it("orders non-recommended videos alphabetically by topic and returns them all when there is no risk data", () => {
    const ranked = rankLearnVideos(videos, []);
    assert.equal(ranked.length, 4);
    assert.deepEqual(
      ranked.map((video) => video.topic),
      ["Credential Hygiene", "Incident Reporting", "Malware", "Phishing"]
    );
    assert.ok(ranked.every((video) => video.riskScore === null));
  });
});
