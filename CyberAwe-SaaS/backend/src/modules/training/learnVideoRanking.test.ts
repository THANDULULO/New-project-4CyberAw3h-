import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RECOMMENDED_RISK_THRESHOLD, groupLearnVideos, rankLearnVideos } from "./learnVideoRanking.js";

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

describe("groupLearnVideos", () => {
  const folders = [
    { id: "f-phish", name: "Phishing", description: null },
    { id: "f-pass", name: "Password Security", description: "Keep accounts safe" },
    { id: "f-empty", name: "Empty folder", description: null }
  ];
  const v = (id: string, learnFolderId: string | null, recommended = false, riskScore: number | null = null) => ({
    id,
    learnFolderId,
    recommended,
    riskScore
  });

  it("groups videos by folder and puts unfiled ones in ungrouped", () => {
    const result = groupLearnVideos([v("1", "f-phish"), v("2", "f-pass"), v("3", null), v("4", "f-phish")], folders);

    assert.deepEqual(
      result.folders.map((folder) => [folder.name, folder.videos.map((video) => video.id)]),
      [
        ["Password Security", ["2"]],
        ["Phishing", ["1", "4"]]
      ]
    );
    assert.deepEqual(result.ungrouped.map((video) => video.id), ["3"]);
  });

  it("omits folders that have no videos", () => {
    const result = groupLearnVideos([v("1", "f-phish")], folders);
    assert.ok(!result.folders.some((folder) => folder.id === "f-empty"));
  });

  it("lists folders with a recommended video first, highest risk first", () => {
    const result = groupLearnVideos(
      [v("1", "f-phish", true, 55), v("2", "f-pass", true, 80), v("3", null)],
      folders
    );

    assert.deepEqual(result.folders.map((folder) => folder.name), ["Password Security", "Phishing"]);
    assert.equal(result.folders[0].recommended, true);
  });

  it("keeps a folder that has only documents or links and no videos", () => {
    const withResources = [
      ...folders,
      { id: "f-docs", name: "Reading list", description: null, resources: [{ id: "r1" }] }
    ];
    const result = groupLearnVideos([v("1", "f-phish")], withResources);

    assert.ok(result.folders.some((folder) => folder.id === "f-docs"));
    assert.equal(result.folders.find((folder) => folder.id === "f-docs")?.videos.length, 0);
    assert.ok(!result.folders.some((folder) => folder.id === "f-empty"));
  });

  it("treats a video pointing at an unknown folder as ungrouped instead of dropping it", () => {
    const result = groupLearnVideos([v("1", "deleted-folder")], folders);
    assert.equal(result.folders.length, 0);
    assert.deepEqual(result.ungrouped.map((video) => video.id), ["1"]);
  });
});
