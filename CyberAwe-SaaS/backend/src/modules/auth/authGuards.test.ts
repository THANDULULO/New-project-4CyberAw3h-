import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  clearLoginFailures,
  getLoginLockout,
  recordLoginFailure,
  resetAuthGuardsForTests
} from "./authGuards.js";

const loginAttempt = {
  institutionId: "ump",
  email: "admin@ump.example.edu",
  sourceIp: "203.0.113.10"
};

describe("authGuards", () => {
  beforeEach(() => {
    resetAuthGuardsForTests();
  });

  it("locks an account after repeated failed login attempts", () => {
    for (let index = 0; index < 4; index += 1) {
      assert.equal(recordLoginFailure(loginAttempt), null);
    }

    const lockout = recordLoginFailure(loginAttempt);

    assert.equal(lockout?.scope, "account");
    assert.ok(lockout.retryAfterSeconds > 0);
    assert.equal(getLoginLockout(loginAttempt)?.scope, "account");
  });

  it("clears failed login tracking after a successful login", () => {
    recordLoginFailure(loginAttempt);
    recordLoginFailure(loginAttempt);

    clearLoginFailures(loginAttempt);

    assert.equal(getLoginLockout(loginAttempt), null);
  });
});
