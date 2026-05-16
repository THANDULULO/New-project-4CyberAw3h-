import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { userPreferenceSchema } from "./settings.service.js";

describe("userPreferenceSchema", () => {
  it("accepts supported personal preference updates", () => {
    const parsed = userPreferenceSchema.parse({
      theme: "dark",
      notificationsEmail: false,
      notificationsInApp: true,
      soundEnabled: false,
      musicEnabled: true,
      reducedMotion: true,
      language: "en"
    });

    assert.equal(parsed.theme, "dark");
    assert.equal(parsed.reducedMotion, true);
  });

  it("rejects unsupported theme values", () => {
    assert.throws(() => userPreferenceSchema.parse({ theme: "midnight" }));
  });
});
