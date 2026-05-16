import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildThreatFeed } from "./analytics.routes.js";

describe("buildThreatFeed", () => {
  it("prioritizes the user's highest-risk topic", () => {
    const feed = buildThreatFeed("Phishing Awareness");

    assert.equal(feed[0].topic, "Phishing Awareness");
    assert.equal(feed.length, 3);
  });

  it("keeps a stable feed when there is no primary topic", () => {
    const feed = buildThreatFeed();

    assert.deepEqual(
      feed.map((item) => item.id),
      ["credential-theft", "invoice-phishing", "data-sharing"]
    );
  });
});
