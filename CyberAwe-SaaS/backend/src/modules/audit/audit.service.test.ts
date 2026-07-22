import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditEventsToCsv, auditEventsToRows, sanitizeMetadata, stableStringify, type AuditEvent } from "./audit.service.js";

// audit.service.ts had zero test coverage before this file, despite backing
// NFR-AUD-001/002 (tamper-evident audit trail). The DB-dependent parts
// (writeAuditLog's transaction + advisory lock, listAuditEvents' raw SQL) need
// a real database and are covered instead by docs/test-evidence-report.md's
// live verification (19/19 consecutive events linked with zero forks) and by
// scripts/security-route-permissions-smoke.mjs. What's tested here is the
// pure logic: metadata redaction and the hash input's determinism, both of
// which are exactly the kind of thing a silent regression could break without
// any test ever noticing.

describe("sanitizeMetadata", () => {
  it("redacts keys that look like credentials, case-insensitively", () => {
    const result = sanitizeMetadata({
      password: "hunter2",
      Password: "hunter2",
      apiToken: "abc123",
      clientSecret: "shh",
      Authorization: "Bearer xyz",
      email: "user@example.com"
    });

    assert.deepEqual(result, {
      password: "[REDACTED]",
      Password: "[REDACTED]",
      apiToken: "[REDACTED]",
      clientSecret: "[REDACTED]",
      Authorization: "[REDACTED]",
      email: "user@example.com"
    });
  });

  it("redacts credential-shaped keys inside nested objects and arrays", () => {
    const result = sanitizeMetadata({
      user: { id: "u1", passwordHash: "abc" },
      attempts: [{ token: "t1" }, { token: "t2", ok: true }]
    });

    assert.deepEqual(result, {
      user: { id: "u1", passwordHash: "[REDACTED]" },
      attempts: [{ token: "[REDACTED]" }, { token: "[REDACTED]", ok: true }]
    });
  });

  it("leaves non-credential values untouched, including primitives and null", () => {
    assert.equal(sanitizeMetadata("plain string"), "plain string");
    assert.equal(sanitizeMetadata(42), 42);
    assert.equal(sanitizeMetadata(null), null);
    assert.deepEqual(sanitizeMetadata({ count: 3, tags: ["a", "b"] }), { count: 3, tags: ["a", "b"] });
  });
});

describe("stableStringify", () => {
  it("produces identical output regardless of key insertion order", () => {
    const a = stableStringify({ b: 2, a: 1, c: 3 });
    const b = stableStringify({ c: 3, a: 1, b: 2 });

    assert.equal(a, b);
    assert.equal(a, '{"a":1,"b":2,"c":3}');
  });

  it("orders keys consistently at every nesting depth", () => {
    const result = stableStringify({ z: { y: 2, x: 1 }, a: 1 });
    assert.equal(result, '{"a":1,"z":{"x":1,"y":2}}');
  });

  it("preserves array element order (only object keys are sorted)", () => {
    const result = stableStringify({ items: [3, 1, 2] });
    assert.equal(result, '{"items":[3,1,2]}');
  });

  it("is sensitive to actual value changes, which is the whole point for hash inputs", () => {
    const before = stableStringify({ action: "LOGIN", outcome: "SUCCESS" });
    const after = stableStringify({ action: "LOGIN", outcome: "FAILURE" });
    assert.notEqual(before, after);
  });
});

function buildEvent(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: "evt-1",
    tenantId: "tenant-1",
    actorUserId: "user-1",
    actorEmail: "admin@aureon.co.za",
    actorRoles: ["TENANT_ADMIN"],
    action: "USER_DEACTIVATED",
    targetType: "User",
    targetId: "user-2",
    outcome: "SUCCESS",
    sourceIp: "127.0.0.1",
    userAgent: "test-agent",
    requestId: "req-1",
    reason: null,
    metadata: {},
    previousHash: "prev-hash",
    eventHash: "event-hash",
    schemaVersion: 1,
    createdAt: new Date("2026-07-21T10:00:00.000Z"),
    ...overrides
  };
}

describe("auditEventsToRows / auditEventsToCsv", () => {
  it("includes the expected header row", () => {
    const [header] = auditEventsToRows([]);
    assert.deepEqual(header, [
      "Event ID",
      "Created At",
      "Tenant ID",
      "Actor User ID",
      "Actor Email",
      "Actor Roles",
      "Action",
      "Target Type",
      "Target ID",
      "Outcome",
      "Source IP",
      "User Agent",
      "Request ID",
      "Reason",
      "Event Hash",
      "Previous Hash",
      "Metadata"
    ]);
  });

  it("joins multiple actor roles with a semicolon and serializes metadata as JSON", () => {
    const [, row] = auditEventsToRows([
      buildEvent({ actorRoles: ["TENANT_ADMIN", "AUDITOR"], metadata: { fileName: "export.csv" } })
    ]);

    assert.ok(row.includes("TENANT_ADMIN;AUDITOR"));
    assert.ok(row.includes('{"fileName":"export.csv"}'));
  });

  it("escapes values containing commas, quotes, or newlines per CSV rules", () => {
    const csv = auditEventsToCsv([buildEvent({ reason: 'Contains, a comma and a "quote"\nand a newline' })]);
    const lines = csv.split("\n");

    // The escaped field's embedded newline means the CSV row itself spans
    // multiple physical lines - reassemble and check the quoting is correct
    // rather than assuming one event = one line.
    const dataStartIndex = lines.findIndex((line) => line.startsWith("evt-1"));
    assert.ok(dataStartIndex >= 0, "expected to find the start of the event's data row");
    const reassembled = lines.slice(dataStartIndex).join("\n");
    assert.ok(reassembled.includes('"Contains, a comma and a ""quote""'));
  });

  it("renders empty/null optional fields as empty strings, not the literal word null", () => {
    const [, row] = auditEventsToRows([buildEvent({ reason: null, targetId: null, sourceIp: null, userAgent: null, requestId: null })]);

    assert.equal(row[8], ""); // Target ID
    assert.equal(row[10], ""); // Source IP
    assert.equal(row[11], ""); // User Agent
    assert.equal(row[12], ""); // Request ID
    assert.equal(row[13], ""); // Reason
  });
});
