import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { incrementThrottleBucket, resetThrottleStoreForTests } from "./throttleStore.js";

describe("incrementThrottleBucket with forceMemory", () => {
  afterEach(() => {
    resetThrottleStoreForTests();
  });

  it("counts up per key regardless of the configured store, since forceMemory bypasses it", async () => {
    const now = Date.now();
    const first = await incrementThrottleBucket("test:forceMemory:key", 60_000, now, { forceMemory: true });
    const second = await incrementThrottleBucket("test:forceMemory:key", 60_000, now, { forceMemory: true });

    assert.equal(first.count, 1);
    assert.equal(second.count, 2);
  });

  it("keeps separate counters for different keys", async () => {
    const now = Date.now();
    const a = await incrementThrottleBucket("test:forceMemory:a", 60_000, now, { forceMemory: true });
    const b = await incrementThrottleBucket("test:forceMemory:b", 60_000, now, { forceMemory: true });

    assert.equal(a.count, 1);
    assert.equal(b.count, 1);
  });

  it("resets the count once the window has passed", async () => {
    const start = Date.now();
    const windowMs = 1_000;
    const first = await incrementThrottleBucket("test:forceMemory:window", windowMs, start, { forceMemory: true });
    assert.equal(first.count, 1);

    const afterWindow = await incrementThrottleBucket("test:forceMemory:window", windowMs, start + windowMs + 1, {
      forceMemory: true
    });
    assert.equal(afterWindow.count, 1, "a fresh window should restart the count, not keep accumulating");
  });
});
