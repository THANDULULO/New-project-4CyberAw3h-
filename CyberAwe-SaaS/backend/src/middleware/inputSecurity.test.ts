import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeInputValue, UnsafeInputError } from "./inputSecurity.js";

describe("sanitizeInputValue", () => {
  it("removes unsafe control characters without changing normal text", () => {
    const sanitized = sanitizeInputValue({
      subject: "Report\u0000 this\nmessage",
      password: "  keep exact spacing  "
    }) as { subject: string; password: string };

    assert.equal(sanitized.subject, "Report this\nmessage");
    assert.equal(sanitized.password, "  keep exact spacing  ");
  });

  it("rejects prototype-pollution object keys", () => {
    assert.throws(
      () => sanitizeInputValue(JSON.parse('{"profile":{"__proto__":{"admin":true}}}')),
      UnsafeInputError
    );
  });

  it("rejects excessively large arrays", () => {
    assert.throws(() => sanitizeInputValue(Array.from({ length: 501 }, (_, index) => index)), UnsafeInputError);
  });
});
