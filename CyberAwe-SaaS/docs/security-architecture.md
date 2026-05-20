# CyberAw3h Security Architecture

Last updated: 2026-05-20

This document is the current enterprise security baseline for access control, audit logging, and tenant isolation.

## 1. Access Control

CyberAw3h uses authenticated actor context plus explicit permissions.

Request flow:

1. The API verifies the JWT signature.
2. The API verifies the token's server-side session ID is active, not revoked, and not expired.
3. The API re-loads the active user, tenant, department, and role assignments from PostgreSQL on every protected request.
4. Route handlers check explicit permissions such as `users.create`, `campaigns.create`, `audit.read`, or `platform.content.write`.
5. Services apply data scope, especially tenant and department scope.
6. Denied permission checks write `ACCESS_DENIED` audit events.

This avoids relying only on stale JWT role claims. If a user is deactivated or their role is removed, the next API request is rejected or reduced to the newly loaded role set.

Access tokens are short-lived and include a `sid` claim. Refresh tokens are stored only as SHA-256 hashes in PostgreSQL, delivered to browsers in an httpOnly cookie, rotated on every refresh, and revoked on logout. Reuse of a consumed refresh token revokes the full session and writes a `TOKEN_REUSE_DETECTED` audit event.

### Request Edge Hardening

CyberAw3h applies baseline public API controls before route handlers:

- Public `/api` traffic is rate limited by client IP.
- Auth endpoints have stricter per-route throttles and login lockouts.
- Health endpoints are rate limited separately without writing database audit rows.
- JSON request bodies are size-limited through `REQUEST_BODY_LIMIT`.
- Request bodies, query strings, and route params are sanitized for reserved object keys, excessive nesting, oversized arrays, and unsafe control characters before validation.
- Validation errors return controlled `400` responses instead of falling through to generic server errors.
- Client IP resolution uses Express trusted-proxy settings instead of trusting raw forwarded headers directly.
- External AI/API provider keys must remain server-side and are required only when `AI_PROVIDER=external`.

### Role Model

Roles are stored in `RoleAssignment` and scoped to a tenant unless intentionally global.

Current roles:

- `PLATFORM_OWNER`: SaaS operator with platform permissions.
- `TENANT_ADMIN`: tenant-wide administrator.
- `DEPARTMENT_MANAGER`: manager scoped to their assigned department for users, analytics, and campaigns.
- `CONTENT_AUTHOR`: content and campaign operator without tenant-wide user administration.
- `AUDITOR`: read/export compliance and audit evidence.
- `LEARNER`: normal learner experience.

Institutional categories such as student, lecturer, IT staff, or external auditor are identity/profile attributes. They do not grant permissions.

### Permission Matrix

| Permission area | Platform owner | Tenant admin | Department manager | Content author | Auditor | Learner |
| --- | --- | --- | --- | --- | --- | --- |
| Platform tenant management | Yes | No | No | No | No | No |
| Platform content management | Yes | No | No | No | No | No |
| Tenant settings | Yes | Yes | No | No | No | No |
| User read | Yes | Yes | Department only | No | No | No |
| User create/import | Yes | Yes | No | No | No | No |
| Department create | Yes | Yes | No | No | No | No |
| Analytics | Yes | Yes | Department only | No | Yes | No |
| Campaigns | Yes | Yes | Department only | Yes | No | No |
| Tenant content and AI drafts | Yes | Yes | Read only | Yes | No | No |
| CyberModStore extraction | Yes | Yes | No | Yes | No | No |
| Compliance reports | Yes | Yes | No | No | Yes | No |
| Audit log read/export | Yes | Yes | No | No | Yes | No |

### Role Assignment Controls

Tenant user provisioning blocks `PLATFORM_OWNER` assignment entirely. Platform owner is not assignable through tenant-scoped user APIs.

Tenant admins may assign tenant-scoped roles only:

- `TENANT_ADMIN`
- `DEPARTMENT_MANAGER`
- `CONTENT_AUTHOR`
- `AUDITOR`
- `LEARNER`

Department managers cannot create users or assign roles.

## 2. Tenant Isolation

Current production baseline: shared PostgreSQL database, shared application schema, tenant-scoped rows.

This is the MVP-friendly model, but it is now reinforced at several layers:

- Every tenant-owned model has `tenantId`.
- API auth context comes from the authenticated tenant, not request headers.
- Service queries filter by `tenantId`.
- Department-manager queries add `departmentId` scope.
- Database triggers reject cross-tenant relationships at write time.
- Audit events are stored separately in the `audit` schema.

### Database Guardrails

The `20260514113000_enterprise_security_controls` migration adds write-time tenant guards for high-risk relationships:

- user-to-department
- role assignment-to-user
- campaign-to-content/department
- campaign assignment-to-campaign/user
- assessment/risk/game/ledger/feedback-to-user
- quiz attempt-to-assignment/user
- content extraction-to-platform source and tenant copy
- AI draft-to-tenant module

These triggers prevent accidental cross-tenant links even if a future code path forgets to validate ownership.

### Enterprise Isolation Tiers

CyberAw3h should offer isolation tiers as customer needs mature:

| Tier | Isolation | Target customer |
| --- | --- | --- |
| Standard | Shared DB, shared schema, tenant-scoped rows, DB tenant triggers | SMB and pilot tenants |
| Enterprise | Shared DB, per-tenant schema, same app deployment | Procurement-sensitive enterprise customers |
| Regulated Enterprise | Dedicated database or instance, dedicated encryption boundary, optional private networking | Customers requiring strongest isolation |

The important architecture decision is that tenant ownership stays explicit in the domain model. That keeps a migration path open from shared-schema rows to schema-per-tenant or database-per-tenant.

## 3. Audit Logging

Security events are stored in `audit.security_events`, not in normal app-owned product tables.

Each event records:

- tenant ID
- actor user ID and email
- actor roles at time of action
- action
- target type and target ID
- outcome: `SUCCESS`, `FAILURE`, or `DENIED`
- source IP
- user agent
- request ID
- reason
- redacted metadata
- previous event hash
- current event hash
- creation timestamp

The table is append-only. Database triggers block update and delete attempts. The hash chain makes tampering detectable because each new event includes the previous event hash.

### Event Sources

Current audited events include:

- session creation
- login failure and lockout
- refresh-token rotation
- token reuse detection
- session revocation/logout
- auth endpoint rate limiting
- permission denial
- tenant creation
- tenant admin creation
- tenant settings changes
- user creation
- department creation
- user import
- campaign creation
- content creation/update/extraction
- AI tailoring draft creation
- baseline assessment submission
- training completion
- quiz submission
- game session start/complete
- phishing simulation action
- feedback submission
- compliance report export

### Audit Log UI and Querying

Tenant audit view:

- Route: `/admin/audit`
- API: `GET /api/audit`
- Export: `GET /api/audit/export`
- Scope: current tenant unless the actor is a platform owner.

Platform audit view:

- Route: `/platform/audit`
- API: `GET /api/tenants/platform/audit-log`
- Scope: platform-wide.

Query filters supported by the API:

- tenant ID, platform owner only
- action
- target type
- actor user ID
- outcome
- from/to timestamps
- limit

## 4. Current Known Gaps

These are not hidden. They are the next hardening steps before a serious enterprise production launch:

- Configure `AUTH_THROTTLE_STORE=redis` and `REDIS_URL` in staging/production so auth rate limiting and lockout buckets use the Redis-backed shared store instead of local memory.
- Configure `TRUST_PROXY_HOPS` to match the production ingress/proxy chain.
- Add WAF or edge gateway rules for volumetric denial-of-service protection before traffic reaches the app containers.
- Add admin-facing device/session management UI for viewing and revoking active sessions.
- Add SSO/OIDC/SAML and SCIM for enterprise identity lifecycle.
- Add Postgres row-level security or complete schema/database-per-tenant provisioning.
- Add centralized SIEM/export sink for audit events.
- Add encryption-at-rest/KMS policy documentation for tenant data and backups.
- Add automated security tests for every new permissioned route.
