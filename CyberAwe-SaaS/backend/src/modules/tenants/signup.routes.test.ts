import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RESERVED_WORKSPACE_IDS, signupSchema } from "./signup.routes.js";

const valid = {
  organizationName: "Acme University",
  workspaceId: "Acme-Uni",
  adminName: "Thandi Nkosi",
  adminEmail: "  Thandi@Acme.ac.za ",
  confirmedAuthority: true
};

describe("signupSchema", () => {
  it("normalises the workspace ID and email", () => {
    const parsed = signupSchema.parse(valid);
    assert.equal(parsed.workspaceId, "acme-uni");
    assert.equal(parsed.adminEmail, "thandi@acme.ac.za");
  });

  it("rejects workspace IDs with spaces, symbols or edge hyphens", () => {
    for (const workspaceId of ["acme uni", "acme_uni", "-acme", "acme-", "acme--uni", "ab"]) {
      assert.equal(signupSchema.safeParse({ ...valid, workspaceId }).success, false, workspaceId);
    }
  });

  it("requires the authority confirmation", () => {
    assert.equal(signupSchema.safeParse({ ...valid, confirmedAuthority: false }).success, false);
    assert.equal(signupSchema.safeParse({ ...valid, confirmedAuthority: undefined }).success, false);
  });

  it("rejects an invalid email", () => {
    assert.equal(signupSchema.safeParse({ ...valid, adminEmail: "not-an-email" }).success, false);
  });

  it("reserves IDs that would collide with routes or the operations workspace", () => {
    for (const id of ["admin", "api", "login", "platform", "cyberaw3h"]) {
      assert.ok(RESERVED_WORKSPACE_IDS.has(id), id);
    }
  });
});
