import { createHash } from "node:crypto";
import { Prisma, Role } from "@prisma/client";
import type { Request } from "express";
import { prisma } from "../../config/prisma.js";
import { buildPaginationMeta, type PaginationInput } from "../shared/pagination.js";

export type AuditOutcome = "SUCCESS" | "FAILURE" | "DENIED";

export type AuditEvent = {
  id: string;
  tenantId: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRoles: string[];
  action: string;
  targetType: string;
  targetId: string | null;
  outcome: AuditOutcome;
  sourceIp: string | null;
  userAgent: string | null;
  requestId: string | null;
  reason: string | null;
  metadata: unknown;
  previousHash: string | null;
  eventHash: string;
  schemaVersion: number;
  createdAt: Date;
};

type AuditEventRow = {
  id: string;
  tenant_id: string | null;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_roles: string[];
  action: string;
  target_type: string;
  target_id: string | null;
  outcome: AuditOutcome;
  source_ip: string | null;
  user_agent: string | null;
  request_id: string | null;
  reason: string | null;
  metadata: unknown;
  previous_hash: string | null;
  event_hash: string;
  schema_version: number;
  created_at: Date;
};

export async function writeAuditLog(input: {
  request?: Request;
  tenantId?: string | null;
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRoles?: Array<Role | string>;
  action: string;
  targetType: string;
  targetId?: string | null;
  outcome?: AuditOutcome;
  sourceIp?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
  reason?: string | null;
  metadata?: unknown;
}) {
  const request = input.request;
  const actorRoles = (input.actorRoles ?? []).map((role) => role.toString()).sort();
  const sourceIp = input.sourceIp ?? (request ? getClientIp(request) : null);
  const userAgent = input.userAgent ?? request?.header("user-agent") ?? null;
  const requestId = input.requestId ?? request?.requestId ?? null;
  const metadata = sanitizeMetadata(input.metadata ?? {});
  const createdAt = new Date();

  // The chain requires "read the previous hash, then insert a row that references
  // it" to happen atomically. Without serializing that sequence, two concurrent
  // writers can read the same previous hash and both insert successfully (their
  // payloads differ, so the hashes differ too, and the UNIQUE constraint on
  // event_hash doesn't catch it) - forking the tamper-evident chain instead of
  // extending it. pg_advisory_xact_lock is transaction-scoped: it queues concurrent
  // writers here and releases automatically on commit/rollback, so the rest of the
  // app never has to know this section is now strictly serialized.
  const eventHash = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('cyberaw3h.audit_chain')::bigint)`;

      const previousHash = await getLatestAuditHash(tx);
      const payloadForHash = {
        tenantId: input.tenantId ?? null,
        actorUserId: input.actorUserId ?? null,
        actorEmail: input.actorEmail ?? null,
        actorRoles,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        outcome: input.outcome ?? "SUCCESS",
        sourceIp,
        userAgent,
        requestId,
        reason: input.reason ?? null,
        metadata,
        previousHash,
        schemaVersion: 1,
        createdAt: createdAt.toISOString()
      };
      const computedHash = createHash("sha256").update(stableStringify(payloadForHash)).digest("hex");

      await tx.$executeRaw`
        INSERT INTO audit.security_events (
          tenant_id,
          actor_user_id,
          actor_email,
          actor_roles,
          action,
          target_type,
          target_id,
          outcome,
          source_ip,
          user_agent,
          request_id,
          reason,
          metadata,
          previous_hash,
          event_hash,
          schema_version,
          created_at
        )
        VALUES (
          ${input.tenantId ?? null},
          ${input.actorUserId ?? null},
          ${input.actorEmail ?? null},
          ${actorRoles},
          ${input.action},
          ${input.targetType},
          ${input.targetId ?? null},
          ${input.outcome ?? "SUCCESS"},
          ${sourceIp},
          ${userAgent},
          ${requestId},
          ${input.reason ?? null},
          ${JSON.stringify(metadata)}::jsonb,
          ${previousHash},
          ${computedHash},
          1,
          ${createdAt}
        )
      `;

      return computedHash;
    },
    // Concurrent audit writes queue on the advisory lock above rather than failing;
    // a generous timeout keeps bursts (e.g. many logins at once) from spuriously
    // erroring out while still failing fast on a genuinely stuck transaction.
    { maxWait: 5000, timeout: 10000 }
  );

  return { eventHash };
}

export async function listAuditEvents(input: {
  tenantId?: string | null;
  action?: string;
  targetType?: string;
  actorUserId?: string;
  outcome?: AuditOutcome;
  from?: Date;
  to?: Date;
  limit?: number;
  page?: number;
  pageSize?: number;
}) {
  const where = buildAuditWhere(input);
  const paginationInput: PaginationInput = {
    page: input.page ?? 1,
    pageSize: input.pageSize ?? input.limit ?? 50
  };
  const limit = Math.min(Math.max(paginationInput.pageSize, 1), 500);
  const offset = (paginationInput.page - 1) * limit;
  const rows = await prisma.$queryRaw<AuditEventRow[]>`
    SELECT
      id::text,
      tenant_id,
      actor_user_id,
      actor_email,
      actor_roles,
      action,
      target_type,
      target_id,
      outcome,
      source_ip,
      user_agent,
      request_id,
      reason,
      metadata,
      previous_hash,
      event_hash,
      schema_version,
      created_at
    FROM audit.security_events
    ${where}
    ORDER BY created_at DESC, id DESC
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  return rows.map(mapAuditEvent);
}

export async function listAuditEventsPage(input: {
  tenantId?: string | null;
  action?: string;
  targetType?: string;
  actorUserId?: string;
  outcome?: AuditOutcome;
  from?: Date;
  to?: Date;
  page: number;
  pageSize: number;
}) {
  const [events, total] = await Promise.all([
    listAuditEvents(input),
    countAuditEventsFiltered(input)
  ]);

  return {
    events,
    pagination: buildPaginationMeta(total, input)
  };
}

export async function countAuditEventsFiltered(input: {
  tenantId?: string | null;
  action?: string;
  targetType?: string;
  actorUserId?: string;
  outcome?: AuditOutcome;
  from?: Date;
  to?: Date;
}) {
  const where = buildAuditWhere(input);
  const rows = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count
    FROM audit.security_events
    ${where}
  `;

  return Number(rows[0]?.count ?? 0);
}

export async function countAuditEvents(tenantId?: string | null) {
  const rows = await prisma.$queryRaw<Array<{ count: bigint }>>`
    SELECT COUNT(*)::bigint AS count
    FROM audit.security_events
    ${tenantId ? Prisma.sql`WHERE tenant_id = ${tenantId}` : Prisma.empty}
  `;

  return Number(rows[0]?.count ?? 0);
}

export async function countAuditEventsByTenant(tenantIds: string[]) {
  if (tenantIds.length === 0) return new Map<string, number>();

  const rows = await prisma.$queryRaw<Array<{ tenant_id: string; count: bigint }>>`
    SELECT tenant_id, COUNT(*)::bigint AS count
    FROM audit.security_events
    WHERE tenant_id IN (${Prisma.join(tenantIds)})
    GROUP BY tenant_id
  `;

  return new Map(rows.map((row) => [row.tenant_id, Number(row.count)]));
}

export function auditEventsToCsv(events: AuditEvent[]) {
  return rowsToCsv(auditEventsToRows(events));
}

export function auditEventsToRows(events: AuditEvent[]) {
  return [
    [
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
    ],
    ...events.map((event) => [
      event.id,
      event.createdAt.toISOString(),
      event.tenantId ?? "",
      event.actorUserId ?? "",
      event.actorEmail ?? "",
      event.actorRoles.join(";"),
      event.action,
      event.targetType,
      event.targetId ?? "",
      event.outcome,
      event.sourceIp ?? "",
      event.userAgent ?? "",
      event.requestId ?? "",
      event.reason ?? "",
      event.eventHash,
      event.previousHash ?? "",
      JSON.stringify(event.metadata ?? {})
    ])
  ];
}

function rowsToCsv(rows: string[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const escaped = value.replace(/"/g, '""');
          return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(",")
    )
    .join("\n");
}

function buildAuditWhere(input: {
  tenantId?: string | null;
  action?: string;
  targetType?: string;
  actorUserId?: string;
  outcome?: AuditOutcome;
  from?: Date;
  to?: Date;
}) {
  const filters: Prisma.Sql[] = [];

  if (input.tenantId !== undefined) filters.push(Prisma.sql`tenant_id = ${input.tenantId}`);
  if (input.action) filters.push(Prisma.sql`action = ${input.action}`);
  if (input.targetType) filters.push(Prisma.sql`target_type = ${input.targetType}`);
  if (input.actorUserId) filters.push(Prisma.sql`actor_user_id = ${input.actorUserId}`);
  if (input.outcome) filters.push(Prisma.sql`outcome = ${input.outcome}`);
  if (input.from) filters.push(Prisma.sql`created_at >= ${input.from}`);
  if (input.to) filters.push(Prisma.sql`created_at <= ${input.to}`);

  return filters.length ? Prisma.sql`WHERE ${Prisma.join(filters, " AND ")}` : Prisma.empty;
}

async function getLatestAuditHash(client: Prisma.TransactionClient) {
  const rows = await client.$queryRaw<Array<{ event_hash: string }>>`
    SELECT event_hash
    FROM audit.security_events
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `;

  return rows[0]?.event_hash ?? null;
}

function mapAuditEvent(row: AuditEventRow): AuditEvent {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    actorUserId: row.actor_user_id,
    actorEmail: row.actor_email,
    actorRoles: row.actor_roles ?? [],
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    outcome: row.outcome,
    sourceIp: row.source_ip,
    userAgent: row.user_agent,
    requestId: row.request_id,
    reason: row.reason,
    metadata: row.metadata,
    previousHash: row.previous_hash,
    eventHash: row.event_hash,
    schemaVersion: row.schema_version,
    createdAt: row.created_at
  };
}

function getClientIp(request: Request) {
  const forwardedFor = request.header("x-forwarded-for")?.split(",")[0]?.trim();
  return forwardedFor || request.ip || request.socket.remoteAddress || null;
}

export function sanitizeMetadata(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(sanitizeMetadata);

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, child]) => {
      if (/password|token|secret|authorization/i.test(key)) return [key, "[REDACTED]"];
      return [key, sanitizeMetadata(child)];
    })
  );
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;

  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`;
}
