# CyberAw3h Data Protection Note

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: security reviewers, compliance/procurement reviewers, tenant administrators evaluating the platform, future maintainers
Scope: what tenant and user data CyberAw3h stores, how it is isolated, protected, retained, and exported. This note summarizes and cross-references `docs/security-architecture.md`; read that document for full technical detail. This note does not cover physical/cloud-provider compliance certifications (Azure's own compliance posture is Microsoft's, not documented here).

## 1. What Data Is Collected

| Category | Examples | Where it lives |
| --- | --- | --- |
| Identity | Name, email, tenant/department/role assignment, Microsoft Entra external ID (when SSO-provisioned) | `User`, `RoleAssignment` tables, tenant-scoped |
| Credentials | Password hash (password-backed accounts only), hashed refresh tokens | `User.passwordHash`, refresh-token table — never plaintext |
| Behavioral evidence | Baseline assessment answers, quiz attempts, simulation actions, game telemetry events, training completions | Tenant-scoped tables, feed the adaptive risk engine |
| Risk output | Computed risk scores, topic weaknesses, recommendations | `RiskScore` and related tables |
| Audit/security events | Login, logout, permission denials, token reuse, imports, role changes, content actions, report exports | Append-only `audit.security_events` schema, separate from product tables |
| Content | Platform/tenant training modules, AI-generated drafts, simulation templates | Tenant- or platform-scoped content tables |

CyberAw3h does not store Microsoft/Outlook/Teams passwords for Entra-backed users — see Section 3.

## 2. Tenant Isolation

Current baseline (see `docs/security-architecture.md` section 2): shared PostgreSQL database, shared application schema, tenant-scoped rows via `tenantId` on every tenant-owned model, enforced at three layers:

1. **API layer** — auth context (tenant, roles) comes from the authenticated session, never from request headers, so a request cannot claim a different tenant.
2. **Service layer** — every query filters by `tenantId`; department-manager queries add a further `departmentId` scope.
3. **Database layer** — the `20260514113000_enterprise_security_controls` migration adds write-time triggers that reject cross-tenant relationships (user-to-department, role-to-user, campaign-to-content, assessment/risk/game-to-user, and more), so a code path that forgets to scope a write is blocked at the database, not just at the application.

A tiered isolation model (standard shared-schema → per-tenant schema → dedicated database) is documented as the growth path in `docs/security-architecture.md` section 2 but only the "Standard" tier is currently implemented. Do not represent schema-per-tenant or database-per-tenant isolation as available today.

## 3. Password and Identity Handling

- **Password-backed accounts** (local/manual, used for pilot/demo logins and non-SSO fallback): passwords are hashed before storage; plaintext is never persisted. Refresh tokens are stored only as SHA-256 hashes, delivered via an httpOnly cookie, rotated on every refresh, and revoked on logout. Reuse of a consumed refresh token revokes the entire session and writes a `TOKEN_REUSE_DETECTED` audit event.
- **Microsoft Entra-backed accounts** (used for CSV-imported institutional users): CyberAw3h does not store a password for these accounts at all. Identity is matched by stable Microsoft object ID plus email/domain checks. Password verification, MFA, password expiry, account lockout, and conditional access are Microsoft's responsibility, not CyberAw3h's, by design.
- **Current validation gap**: the Entra OIDC code path exists (discovery, redirect, callback, token exchange, session creation) but has not yet been validated against a real Azure App Registration. Until that validation is complete, imported Entra-backed users cannot sign in through CyberAw3h at all (there is no password fallback for them by design — see `docs/pilot-production-workflow.md`). This is an availability gap, not a data-protection gap: no Entra password or token is mishandled because none is ever collected.

## 4. Access Control and Audit

Every protected API request re-loads the actor's user, tenant, department, and role assignments from PostgreSQL rather than trusting a JWT role claim, so a deactivated user or revoked role takes effect on the very next request. Permission checks are explicit (e.g. `users.create`, `audit.read`) and denials write an `ACCESS_DENIED` audit event. See the full permission matrix in `docs/security-architecture.md` section 1.

All security-relevant actions are recorded in `audit.security_events`, a schema separate from normal product tables, append-only (database triggers block `UPDATE`/`DELETE`), and hash-chained (each event stores the previous event's hash, so tampering with a past row breaks the chain and is detectable). Recorded event types include authentication events, permission denials, tenant/user/department lifecycle actions, content and campaign actions, learning evidence submission, and report exports — full list in `docs/security-architecture.md` section 3.

## 5. Retention and Erasure

There is currently **no automated retention schedule** for tenant data, learner behavioral evidence, or audit events — data persists indefinitely until an admin acts on it. Before onboarding a tenant with a contractual or regulatory retention requirement (e.g. "delete learner data N days after offboarding"), an actual retention *period* needs to be decided (a policy/legal decision) and a scheduled job built to enforce it automatically (an engineering follow-up) — neither exists yet.

What **does** exist now, as of 2026-07-21: a manual erasure and self-service export path satisfying GDPR/POPIA-style rights of access, portability, and erasure —

- **Erasure**: `POST /api/users/:userId/erase` (tenant admin/platform owner only, gated by a dedicated `users.erase` permission separate from ordinary user management). Anonymizes the target's `displayName`/`email`/`externalId`, clears their password hash, deactivates the account, and revokes all active sessions — in one transaction. The row itself is not hard-deleted, because `RiskScore`, `QuizAttempt`, `GameSession`, `CampaignAssignment`, and other evidence tables reference it by id and a tenant's aggregate compliance reporting needs those joins to keep resolving. Wired into the admin People UI as an "Erase Data" action with its own confirmation dialog, separate from and more consequential than "Deactivate."
- **Self-service export**: `GET /api/users/me/export` (any authenticated user, their own data only). Returns a JSON download of profile, risk scores, assessment/quiz/simulation/game history, notifications, and cyber-chip ledger. Wired into the learner Profile page as "Download my data."
- **Known, disclosed exception**: neither erasure nor export reaches `audit.security_events` — that table is append-only by design (see Section 4) and historical entries retain the actor's email as it was at the time of the logged action. New audit entries created after an erasure correctly show the anonymized identity; past ones don't retroactively change. This is a standard, defensible exception for security audit trails, not an oversight — see `docs/privacy-policy-draft.md` for how this is disclosed to end users.

Audit events are append-only by design (Section 4), which is good for tamper-evidence but means audit log growth and any legally-required audit purge schedule are still not addressed — only the user-identity side of erasure is solved so far.

## 6. Backups

Backup and point-in-time restore is provided by Azure Database for PostgreSQL Flexible Server at the infrastructure level (see `docs/deployment-runbook.md` section 5 for the operational commands). As of this writing, a restore has not yet been rehearsed end-to-end against this project's production resources — treat backup/restore as configured-by-platform-default, not as drilled-and-verified, until a restore drill is recorded in `docs/implementation-log.md`.

## 7. Exports and Sensitive Data Leaving the System

Tenant admins and auditors can export compliance/risk reports (PDF, Excel, CSV per `docs/implementation-checklist.md` Production Readiness section) and audit logs (`GET /api/audit/export`, tenant-scoped unless the actor is a platform owner). Every export action itself is written as an audit event, so "who exported what, when" is defensible after the fact.

There is currently no centralized audit export sink or SIEM integration (tracked as deferred in `docs/security-architecture.md` section 4 "Current Known Gaps") — exports are pulled on demand by an authorized actor, not streamed continuously to an external system.

## 8. Encryption

- **In transit**: production configuration requires HTTPS for `FRONTEND_URL` (the backend refuses to boot otherwise), and Azure Container Apps ingress terminates TLS.
- **At rest**: relies on Azure Database for PostgreSQL's platform-level encryption at rest. Application-level field encryption exists for at least one sensitive field (`FIELD_ENCRYPTION_KEY` is a required production secret — see `docs/deployment-runbook.md` section 6), but a full inventory of which fields are application-encrypted versus relying solely on platform-at-rest encryption has not been documented here yet. Formal encryption-at-rest/KMS policy documentation is listed as an open item in `docs/security-architecture.md` section 4.

## 9. Known Data-Protection Limitations (Honest Register)

Carried forward from `docs/security-architecture.md` section 4 and restated here because they are directly data-protection-relevant:

- No Postgres row-level security or completed schema/database-per-tenant provisioning yet — isolation relies on application + trigger enforcement (Section 2), not database-native tenant boundaries.
- No centralized SIEM/export sink for audit events (Section 7).
- No formal encryption-at-rest/KMS policy document (Section 8).
- No automated *scheduled* retention/purge job, and no legally-decided retention period, though manual erasure/export now work (Section 5).
- No rehearsed backup/restore drill (Section 6).
- Privacy notice is a draft with explicit `[LEGAL DECISION NEEDED]` markers, not a reviewed/published policy — see `docs/privacy-policy-draft.md`. Controller/processor relationship with tenants, lawful basis, sub-processor list, cross-border transfer assessment, and a named privacy contact are all still open legal decisions, not engineering gaps.

Closed since the last update: Redis-backed rate limiting/lockout is confirmed live in production (`/api/health/ready` reports `throttleStore: { mode: "redis" }`). Erasure and self-service data export are real and live-verified, not just designed (Section 5).

Do not describe CyberAw3h to a prospective enterprise or regulated tenant as having row-level tenant isolation, a validated restore drill, or a legally-reviewed privacy policy until these are closed and this section is updated.
