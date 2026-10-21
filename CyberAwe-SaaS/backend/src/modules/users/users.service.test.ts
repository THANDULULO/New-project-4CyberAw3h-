import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AuthProvider, InstitutionCategory, Role, UserStatus } from "@prisma/client";
import { buildErasedEmail, computeAverageRisk, isErasedEmail, normalizeImportUserRow } from "./users.service.js";

describe("normalizeImportUserRow", () => {
  it("defaults institution imports to Microsoft Entra provisioning without passwords", () => {
    const result = normalizeImportUserRow(
      {
        email: "230155323@ump.ac.za",
        displayName: "Test Learner",
        departmentName: "Student Support",
        institutionCategory: "student",
        role: "member"
      },
      1,
      "ump.ac.za"
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.row.email, "230155323@ump.ac.za");
    assert.equal(result.row.authProvider, AuthProvider.MICROSOFT_ENTRA);
    assert.equal(result.row.institutionCategory, InstitutionCategory.STUDENT);
    assert.deepEqual(result.row.roles, [Role.LEARNER]);
    assert.equal(result.row.status, UserStatus.ACTIVE);
  });

  it("maps enterprise-friendly role and category aliases", () => {
    const result = normalizeImportUserRow(
      {
        email: "manager@ump.ac.za",
        displayName: "Department Lead",
        institutionCategory: "administrative staff",
        roles: "member; workspace manager",
        authProvider: "azure ad",
        externalId: "entra-object-123"
      },
      2,
      "ump.ac.za"
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.row.authProvider, AuthProvider.MICROSOFT_ENTRA);
    assert.equal(result.row.externalId, "entra-object-123");
    assert.equal(result.row.institutionCategory, InstitutionCategory.ADMIN_STAFF);
    assert.deepEqual(result.row.roles, [Role.LEARNER, Role.TENANT_ADMIN]);
  });

  it("rejects password columns in bulk imports", () => {
    const result = normalizeImportUserRow(
      {
        email: "staff@ump.ac.za",
        displayName: "Staff Member",
        password: "SharedPassword!2026"
      },
      3,
      "ump.ac.za"
    );

    assert.equal(result.ok, false);
    if (result.ok) return;

    assert.equal(result.errors.some((error) => error.field === "password"), true);
  });

  it("rejects emails outside the tenant domain", () => {
    const result = normalizeImportUserRow(
      {
        email: "person@example.com",
        displayName: "External Person"
      },
      4,
      "ump.ac.za"
    );

    assert.equal(result.ok, false);
    if (result.ok) return;

    assert.equal(result.errors.some((error) => error.field === "email"), true);
  });

  it("allows active password-backed imports, since a temporary password is auto-generated per row", () => {
    const result = normalizeImportUserRow(
      {
        email: "local@ump.ac.za",
        displayName: "Local User",
        authProvider: "password",
        status: "active"
      },
      5,
      "ump.ac.za"
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.row.authProvider, AuthProvider.PASSWORD);
    assert.equal(result.row.status, UserStatus.ACTIVE);
  });
});

// Shared by the Reports/Users pages AND certificates.service.ts certificate
// eligibility - one wrong rounding here would mean a learner's dashboard and
// their certificate eligibility check could disagree.
describe("computeAverageRisk", () => {
  it("returns null for a user with no risk scores yet", () => {
    assert.equal(computeAverageRisk([]), null);
  });

  it("averages and rounds to the nearest whole percent", () => {
    assert.equal(computeAverageRisk([{ score: 10 }, { score: 15 }]), 13);
  });
});

// GDPR/POPIA erasure (see eraseUser) relies on this pair of functions to know
// whether an account has already been erased, so double-erasure is correctly
// rejected instead of re-anonymizing an already-anonymized row. Live-verified
// end-to-end separately (docs/test-evidence-report.md); these guard the pure
// predicate/builder logic against a silent regression.
describe("buildErasedEmail / isErasedEmail", () => {
  it("builds an email that isErasedEmail recognizes", () => {
    const email = buildErasedEmail("user-123");
    assert.equal(isErasedEmail(email), true);
  });

  it("embeds the user id, so two different users get two different erased emails", () => {
    assert.notEqual(buildErasedEmail("user-1"), buildErasedEmail("user-2"));
  });

  it("does not misclassify a normal email as already erased", () => {
    assert.equal(isErasedEmail("student@ump.ac.za"), false);
    assert.equal(isErasedEmail("erased-lookalike@gmail.com"), false);
  });
});
