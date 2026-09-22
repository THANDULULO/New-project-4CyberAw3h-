# Detailed System Design Document

**System Name:** CyberAw3h — Multi-Tenant Cybersecurity Awareness Training SaaS Platform
**Version:** _[fill in your version number]_
**Group Number:** _[fill in]_
**Group Members:** _[Lastname, Initials, Student number — one per member]_

> Note on this draft: everything below is written from the actual implemented system (backend/frontend code, Prisma schema, deployed Azure infrastructure), not a planning-stage description. Fields marked _[fill in]_ are things only you and your group can supply (names, student numbers, version/date history). Section 3 (Hardware Design) has been deliberately reframed — this is a cloud-hosted SaaS product with no physical/embedded hardware component, so the template's sensor/peripheral/cabling language has been replaced with the equivalent cloud infrastructure concepts, and that substitution is called out explicitly rather than silently left blank.

---

## Revision History

| Revision Number | Date | Comment |
| --- | --- | --- |
| 1.0 | _[fill in]_ | Initial detailed system design document |

---

## Table of Contents

1. Document Overview
2. System Overview
3. Hardware Design (reframed as Cloud Infrastructure Design)
4. Software Design
5. Data and Database / Files
6. System Interfaces
7. System Performance
8. Glossary / Terminology
9. References

---

## 1. Document Overview

This is a technical blueprint for the CyberAw3h project.

This document has been developed by the project group for CyberAw3h, a multi-tenant cybersecurity awareness training SaaS platform, piloted with the University of Mpumalanga (UMP). This document was developed from the project's Software Requirements Specification (`docs/SRS.md`), the implemented Prisma database schema (`backend/prisma/schema.prisma`), the Express backend module structure, the React frontend structure, and the live deployed Azure infrastructure, and is intended to satisfy the customer's (UMP pilot tenant's) requirements for a measurable, role-aware, auditable awareness training system.

### Scope

This document covers the full CyberAw3h stack as implemented:

- **Frontend:** React 18 + TypeScript, built with Vite, packaged as a PWA (`vite-plugin-pwa`).
- **Backend:** Node.js + Express + TypeScript, exposing a tenant-aware REST API.
- **Database:** PostgreSQL, accessed through the Prisma ORM (schema-first, migration-versioned).
- **Cache / Rate Limiting:** Redis (Azure Managed Redis in production), backing session throttling and lockouts.
- **Email:** Brevo transactional email API (verification, password reset, admin announcements, phishing simulation delivery).
- **Deployment:** Azure Container Apps (separate frontend and backend container apps), Azure Container Registry, Azure Database for PostgreSQL Flexible Server, GitHub Actions CI/CD.
- **Game Client:** Phaser 3, embedded inside the React application, for gamified awareness missions.

### Audience

- **Lecturer / academic reviewers** — assessing design completeness and correctness against the SRS.
- **Developers / future maintainers** — need the module boundaries, data model, and interface contracts to extend the system safely.
- **Testers** — need to know what each module is responsible for and how modules interact, to scope test cases.
- **Deployment reviewers** — need the infrastructure topology and environment configuration to operate or redeploy the system.

Reading this document assumes familiarity with standard web application concepts (REST APIs, relational databases, JWT-based authentication) but not with CyberAw3h's internals specifically.

### Related Documentation

- `docs/SRS.md` — Software Requirements Specification (business need, use cases, functional/non-functional requirements, traceability matrix).
- `docs/system-design.md` and `docs/database-design.md` — earlier planning-stage design notes; superseded in places by this document, which reflects what was actually implemented and deployed.
- `docs/security-architecture.md` — permission matrix, audit model, and tenant isolation tiers.
- `docs/api-reference.md` — full REST endpoint reference.
- `docs/deployment-runbook.md` — release, rollback, and disaster-recovery procedures.
- `docs/known-limitations.md` — an honest register of what is not yet implemented or not yet validated.

### Document Conventions

No formal UML diagrams are used in this document. Instead:

- System and module relationships are described in structured tables and indented component lists.
- Database entities are described as a data dictionary (table name, key fields, relationships) rather than a graphical ERD, since the authoritative source of truth is the version-controlled Prisma schema (`backend/prisma/schema.prisma`), which is itself a precise, machine-readable entity-relationship definition.
- Requirement identifiers (e.g., `FR-AUTH-001`, `NFR-SEC-001`) referenced here are defined in full in `docs/SRS.md`.

---

## 2. System Overview

### Description

CyberAw3h is a multi-tenant Software-as-a-Service platform for adaptive cybersecurity awareness training. Organizations ("tenants") — universities, banks, enterprises, or other institutions — subscribe to the platform and each get an isolated workspace in which they manage their own users, departments, training content, phishing simulations, campaigns, analytics, and compliance reports.

Rather than treating awareness training as a static, one-off exercise, CyberAw3h ties together four sources of behavioral evidence — training completions, quiz results, phishing simulation responses, and gamified mission telemetry — into a single adaptive risk model per learner. That risk model drives personalized content recommendations for learners and defensible, exportable evidence for administrators and auditors.

The platform serves five distinct actor types, each routed to a role-appropriate experience:

| Actor | Primary purpose in the system |
| --- | --- |
| Platform Owner | Operates the SaaS platform itself: onboards tenants, curates the master content library ("CyberModStore"), monitors platform-wide audit activity. |
| Tenant Admin | Runs one organization's awareness program: manages users/departments, builds campaigns, reviews analytics and compliance reports. |
| Department Manager | A scoped-down Tenant Admin, limited to their own department. |
| Learner | Completes assigned training, quizzes, simulations, and game missions. |
| Auditor | Read-only access to audit trails and compliance evidence for governance/compliance review. |

### System Architecture

CyberAw3h is built as a **modular monolith**: a single deployable backend service internally organized into clearly bounded modules (auth, users, tenants, content, campaigns, training, phishing, game, notifications, audit, compliance, billing, support), rather than a from-day-one microservices split. This was a deliberate architectural choice — it is simpler to build, test, and deploy for a project of this scope, while the module boundaries are clean enough that any module could be extracted into its own service later if scale or team ownership required it.

#### Software Architecture

- **Frontend (React + TypeScript + Vite):** a single-page application split into four route groups by actor — public (`/`, `/login`), learner (`/app/*`), tenant admin (`/admin/*`), and platform owner (`/platform/*`). Navigation is generated from the authenticated user's permissions, so a learner never sees admin-only routes rendered, and the backend independently re-enforces every permission check regardless of what the frontend shows.
- **Backend (Express + TypeScript):** a REST API where each module owns its own routes, service logic, and Zod input-validation schemas. Authentication is JWT-based (short-lived access tokens plus a longer-lived refresh token stored server-side per session), with tenant context always derived from the verified, database-backed session — never from a client-supplied tenant header — closing the obvious tenant-spoofing attack surface.
- **Database access (Prisma ORM):** a single shared PostgreSQL schema for all tenants ("shared database, shared schema, tenant-scoped rows" model), with `tenantId` present on every tenant-owned table and enforced both in application-layer query filters and in database-level triggers that reject cross-tenant relationships at write time.
- **Background/best-effort work:** operations like sending a welcome email or auto-assigning onboarding campaigns to a newly created user are dispatched as best-effort, non-blocking operations — the primary action (e.g., account creation) succeeds and returns immediately, and the secondary effect is logged as a warning (not a hard failure) if it errors, so a flaky email provider can never block user provisioning.

#### Hardware / Infrastructure Architecture

CyberAw3h has no physical or embedded hardware component — see Section 3 for the full reframing of this concern into cloud infrastructure terms. In summary: two independently scalable Azure Container Apps (frontend, backend), one managed PostgreSQL Flexible Server, one managed Redis instance, and one Azure Container Registry, all provisioned in the same resource group and wired together through GitHub Actions CI/CD.

---

## 3. Hardware Design *(reframed as Cloud Infrastructure Design)*

The template's Hardware Design section is written for projects with a physical hardware component (sensors, embedded devices, custom enclosures, cabling). CyberAw3h has none of that — it is a cloud-native web SaaS product — so this section maps the template's subsections onto the equivalent cloud infrastructure decisions instead of leaving them blank.

### Hardware Components *(→ Cloud Compute & Managed Services)*

| Template subsection | CyberAw3h equivalent |
| --- | --- |
| Computer Systems | Two Azure Container Apps: `cyberaw3h-api` (backend, Node.js runtime) and `cyberaw3h-frontend` (Nginx serving the built React app plus reverse-proxying `/api/*` to the backend). Both scale automatically within Azure Container Apps' revision model (min/max replica bounds configured per app). |
| Peripherals | Not applicable — no physical peripheral devices are part of this system. |
| Networks | Azure Container Apps ingress terminates HTTPS/TLS at the platform edge for both apps. The frontend and backend cross-reference each other's current ingress hostname (`FRONTEND_URL` / `BACKEND_URL` env vars) so routing survives redeploys without hostname drift. CORS is restricted to the known frontend origin. |
| Project-specific hardware items | Not applicable. |

### Hardware Integration *(→ Infrastructure Topology)*

- **Logical design:** Client (browser) → Frontend Container App (Nginx, static assets + `/api` reverse proxy) → Backend Container App (Express API) → PostgreSQL Flexible Server / Redis. Outbound from the backend: Brevo (email), and optionally Microsoft Entra ID (SSO, partially implemented — see `docs/known-limitations.md`) and Stripe (billing, partially implemented).
- **Physical design:** Not applicable in the traditional cabling/connector sense. The equivalent is the Azure resource group wiring: both Container Apps run inside the same Container Apps Environment, and connect to the database/Redis over Azure's internal network rather than the public internet.
- **Recovery design:** PostgreSQL Flexible Server's automated backup capability is the recovery mechanism (point-in-time restore). Container image tags are retained in Azure Container Registry by git commit SHA, so rolling back a bad deploy is a redeploy of the previous known-good image tag, not a rebuild.

---

## 4. Software Design

### Software Packages

"Module" below is synonymous with a backend package under `backend/src/modules/` (each an independent set of routes, services, and validation schemas) or a frontend route-area under `frontend/src/pages/`.

#### Backend Modules

| Module | Purpose | Key data owned |
| --- | --- | --- |
| `auth` | Login, JWT issuing/refresh, logout, forgot/reset password, mandatory first-login password change, session revocation, Microsoft Entra SSO callback handling. | `User` (credentials), `UserSession`, `PasswordResetToken`, `SsoState` |
| `users` | User and department CRUD, role assignment, bulk CSV import, GDPR erasure/export, auto-assignment of active campaigns to newly created learners. | `User`, `Department`, `RoleAssignment`, `UserImport` |
| `tenants` | Tenant provisioning, branding, SSO configuration, threat-topic settings. | `Tenant`, `TenantBranding`, `TenantSsoConfig`, `TenantThreatSettings` |
| `content` | CyberModStore (platform content library) browsing/extraction, tenant content authoring, quiz question authoring, AI-assisted draft generation (review-gated). | `ContentModule`, `ContentQuizQuestion`, `ContentExtraction`, `AiDraft`, `ContentModuleRating` |
| `campaigns` | Campaign creation, audience targeting (department/role/institution-category), assignment fan-out, phishing-simulation push scheduling. | `Campaign`, `CampaignAssignment` |
| `training` | Learner-facing assignment listing, content-gated quiz delivery (content must be marked "viewed" before quiz questions are released), quiz grading and adaptive micro-lesson generation. | `CampaignAssignment.contentViewedAt`, `QuizAttempt` |
| `phishing` | Simulation template management, bait-email dispatch, click/report tracking, simulation run analytics. | `SimulationTemplate`, `SimulationAttempt`, `SimulationEvent`, `SimulationRun` |
| `game` | Phaser game session lifecycle, Cyber Chip economy (energy/life system), XP, stage telemetry. | `GameStage`, `GameSession`, `GameTelemetryEvent`, `CyberChipLedger` |
| `learning` | Cross-cutting adaptive risk signal computation, fed by content, quiz, simulation, and game events. | `LearningEvent`, `RiskScore`, `AssessmentResult` |
| `notifications` | In-app notification creation, email dispatch (Brevo), delivery logging. | `Notification`, `EmailDeliveryLog` |
| `audit` | Append-only, tamper-evident security event log (hash-chained), query/export API. | `AuditLog` (`audit.security_events` schema) |
| `compliance` | Evidence-pack and report generation (PDF/Excel/CSV export). | Derived/read-only over the above |
| `support` | FAQ entries, feedback tickets, content-feedback intake. | `FeedbackTicket` |
| `security` | Shared authorization primitives — role/permission checks, tenant/department scoping helpers used by every other module. | No owned tables |
| `billing` | Stripe subscription/plan management (partially implemented — see known limitations). | `Tenant.planTier`, `Tenant.subscriptionStatus` |

#### Frontend Route Areas

| Area | Purpose |
| --- | --- |
| Public (`/`, `/login`, `/reset-password`) | Landing page, tenant-aware login, self-service password reset. |
| Learner (`/app/*`) | Dashboard, training assignments, quiz-taking, phishing simulation inbox, gamified missions, profile, notifications, FAQ/feedback. |
| Tenant Admin (`/admin/*`) | People/department management, CyberModStore, campaign builder, phishing campaign management, analytics, reports, audit log, tenant settings, billing. |
| Platform Owner (`/platform/*`) | Tenant management, platform-wide audit view, master CyberModStore curation. |

### Software Integration

- **Frontend ↔ Backend:** same-origin `/api/*` requests (the frontend's Nginx layer reverse-proxies these to the backend Container App), avoiding CORS/PWA-caching pitfalls that a cross-origin API call would introduce.
- **Backend ↔ Database:** Prisma Client, generated from `backend/prisma/schema.prisma`, provides type-safe queries; `prisma migrate deploy` applies versioned SQL migrations.
- **Backend ↔ Redis:** used for auth throttling/lockout state (`AUTH_THROTTLE_STORE=redis` in production) so rate-limit state is shared correctly across multiple backend replicas, which an in-memory store could not do.
- **Backend ↔ Brevo (COTS):** outbound transactional email (welcome emails, password reset, phishing simulation bait emails, admin announcements) via Brevo's REST API, configured through `EMAIL_DELIVERY`, `BREVO_API_KEY`, and `EMAIL_FROM` environment variables.
- **Backend ↔ Microsoft Entra ID (COTS, partial):** OIDC discovery/redirect/callback/token-exchange code paths exist for institutional SSO but have not yet been validated against a real Azure App Registration (tracked honestly in `docs/known-limitations.md`).
- **Backend ↔ Stripe (COTS, partial):** subscription/plan fields exist on `Tenant`; full checkout/webhook billing flow is deferred scope.

---

## 5. Data and Database / Files

### Data Flow Diagrams

**Top-level / system context:**

```
Learner / Admin / Platform Owner (browser)
        │  HTTPS
        ▼
Frontend Container App (Nginx + React SPA)
        │  same-origin /api proxy
        ▼
Backend Container App (Express API)
        │                    │                  │
        ▼                    ▼                  ▼
PostgreSQL Flexible     Redis (throttle/    Brevo API
Server (Prisma ORM)     lockout state)      (transactional email)
```

**Module-level example — "Learner completes training" (traces to `training` module):**

1. Learner requests their assignment list → `training.service.ts` reads `CampaignAssignment` joined to `Campaign`/`ContentModule`.
2. Learner opens a quiz → backend checks `contentViewedAt`; if unset, returns content only (no questions) and logs a `CONTENT_STARTED` learning event.
3. Learner marks content as read → backend sets `contentViewedAt`, logs `QUIZ_OPENED`, releases quiz questions.
4. Learner submits answers → backend grades against `ContentQuizQuestion.correctOptionId`, writes a `QuizAttempt`, logs `QUIZ_SUBMITTED` (and `CONTENT_COMPLETED` if passed), and marks `CampaignAssignment.completedAt` on a pass.
5. The new `LearningEvent` feeds the adaptive risk engine, which updates `RiskScore` for that learner/topic, in turn changing what the admin analytics dashboard and the learner's own recommendations show.

### Database Design (ERD)

PostgreSQL, accessed exclusively through Prisma. The schema uses a **shared-database, shared-schema, tenant-scoped-rows** multi-tenancy model: every tenant-owned table carries a `tenantId` column, application code filters by it on every query, and database triggers additionally reject any attempt to create a cross-tenant relationship (e.g., assigning a campaign to a user from a different tenant) at write time — a defense-in-depth guarantee that does not rely solely on the application layer getting the filter right every time.

**Figure 1 — Entity Relationship Diagram.** Five bands trace how a training record becomes a risk signal: identity and tenancy, content, campaigns and training, simulation and game activity, converging into the adaptive risk engine. Grey arrows are structural ownership (1—N); amber arrows are the core mechanism — three independent activity streams each writing an immutable `LearningEvent`, which is the only path by which a `RiskScore` changes.

![CyberAw3h Entity Relationship Diagram](erd-diagram-print.png)

**Core entities and relationships:**

| Table | Key fields | Relationships |
| --- | --- | --- |
| `Tenant` | `slug` (unique), `planTier`, `subscriptionStatus`, `seatsTotal` | 1—1 `TenantBranding`, `TenantSsoConfig`, `TenantThreatSettings`; 1—N everything else tenant-owned |
| `User` | `email`, `passwordHash`, `authProvider`, `institutionCategory`, `mustChangePassword`, `xp`, `cyberChips` | N—1 `Tenant`, `Department`; 1—N `RoleAssignment`, `CampaignAssignment`, `QuizAttempt`, `RiskScore` |
| `Department` | `name` | N—1 `Tenant`; 1—N `User` |
| `RoleAssignment` | `role` (enum: `PLATFORM_OWNER`, `TENANT_ADMIN`, `DEPARTMENT_MANAGER`, `CONTENT_AUTHOR`, `LEARNER`, `AUDITOR`) | N—1 `User`, `Tenant` |
| `ContentModule` | `title`, `topic`, `summary`, `body`, `videoUrl`, `contentType`, `difficulty`, `status` (`DRAFT`/`REVIEW`/`PUBLISHED`/`ARCHIVED`), `isPlatform` | 1—N `ContentQuizQuestion`, `Campaign`, `GameStage`; self-referencing `sourceModule` for tenant extractions of platform content |
| `ContentQuizQuestion` | `prompt`, `options` (JSON), `correctOptionId`, `explanation`, `sortOrder` | N—1 `ContentModule` |
| `Campaign` | `name`, `status`, `startDate`, `dueDate`, `audienceDepartmentId`, `audienceRole`, `audienceCategory` | N—1 `Tenant`, `ContentModule`; 1—N `CampaignAssignment` |
| `CampaignAssignment` | `assignedAt`, `contentViewedAt`, `completedAt` | N—1 `Campaign`, `User`; 1—N `QuizAttempt`; unique on (`campaignId`, `userId`) |
| `QuizAttempt` | `score`, `passed`, `answers` (JSON), `weakTopics` | N—1 `User`, `CampaignAssignment` |
| `SimulationTemplate` | `scenario`, `senderProfile`, `riskTags`, `status` | 1—N `SimulationAttempt` |
| `SimulationAttempt` / `SimulationEvent` / `SimulationRun` | `status`, `clickToken`, `outcome`, `action` | N—1 `User`, `SimulationTemplate` |
| `GameStage` / `GameSession` / `GameTelemetryEvent` | `outcome`, `xpEarned`, `starsEarned`, `mistakes` | N—1 `User`; linked to `ContentModule` where a stage reinforces specific content |
| `CyberChipLedger` | `eventType` (`SPENT`/`REGENERATED`/`AWARDED`/`ADJUSTED`), `amount` | N—1 `User` |
| `LearningEvent` | `eventType` (`CONTENT_STARTED`, `CONTENT_COMPLETED`, `QUIZ_OPENED`, `QUIZ_SUBMITTED`, `SIMULATION_OPENED`, `SIMULATION_ACTION`, `GAME_STARTED`, `GAME_COMPLETED`, `AUDIO_BRIEFING_PLAYED`), `riskSignal`, `topic` | N—1 `User`, `Tenant`; append-only |
| `RiskScore` | `topic`, `score` | N—1 `User`; latest-value cache for fast dashboard reads, kept in sync from `LearningEvent` |
| `AuditLog` | `action`, `actorUserId`, `targetType`, `outcome`, `metadata` (JSON), tamper-evident hash chain | Stored in a separate `audit` Postgres schema; insert-only, update/delete blocked at the database layer |
| `Notification` / `EmailDeliveryLog` | `type`, `title`, `message`, delivery `status` | N—1 `User`, `Tenant` |
| `UserSession` / `PasswordResetToken` | `expiresAt`, `usedAt`/`revokedAt` | N—1 `User` |

**Query language:** SQL, generated and executed via Prisma's type-safe client (no raw SQL in application code except narrowly scoped, reviewed exceptions, e.g. an advisory-lock-guarded audit hash-chain write).

**Keys and indices:** every tenant-owned table is indexed on `(tenantId, ...)` composite keys matching its most common query shape (e.g., `campaignAssignment(tenantId, userId, completedAt)`), plus targeted indexes for high-traffic lookups (e.g., `contentModule(topic, status, isPlatform)`).

**Data management functions:** GDPR/POPIA "right to erasure" (anonymizes PII, deactivates, revokes sessions) and "right to access" (self-service JSON export of a learner's own data) are implemented as first-class API operations, not manual database interventions.

### Files

- `backend/prisma/schema.prisma` — the single source of truth for the data model.
- `backend/prisma/migrations/` — every schema change as a timestamped, version-controlled SQL migration.
- `backend/prisma/seed.ts` — seeds platform content (sourced from CISA/FTC/NIST/NCSC/SANS public awareness guidance), demo tenants, and test accounts for local/pilot use.
- `docs/api-reference.md` — full endpoint-by-endpoint reference generated against the actual mounted routes.

### System Parameters

Configuration is environment-variable driven and validated at startup (`backend/src/config/env.ts`); invalid production configuration causes the process to refuse to start rather than run in an unknown-safe state. Key parameters: `DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_TTL_SECONDS` (900s default), `REFRESH_TOKEN_TTL_DAYS` (30 default), `AUTH_THROTTLE_STORE`, `REDIS_URL`, `EMAIL_DELIVERY`/`BREVO_API_KEY`/`EMAIL_FROM`, `FIELD_ENCRYPTION_KEY` (for at-rest field-level encryption of specific sensitive columns), `TRUST_PROXY_HOPS`, `MICROSOFT_SSO_CLIENT_ID`/`SECRET`.

---

## 6. System Interfaces

CyberAw3h's REST API is the primary interface surface; full endpoint definitions are in `docs/api-reference.md`. This section summarizes interface categories.

### Internal Frontend ↔ Backend Interface

- Protocol: HTTPS, JSON request/response bodies, same-origin `/api/*`.
- Authentication: `Authorization: Bearer <JWT>` on every authenticated request; the access token embeds `tenantId`, `sub` (user id), and `roles`, but authorization decisions are re-validated server-side against the database on every request rather than trusted from the token alone for sensitive actions.
- Error format: consistent `{ message: string, issues?: [...] }` shape; Zod validation failures return HTTP 400 with a structured issue list.

### {Brevo Email Interface}

- Direction: outbound only, backend → Brevo REST API (`https://api.brevo.com/v3/smtp/email`).
- Triggering events: account creation (welcome email), forgot-password, password-changed confirmation, phishing simulation bait-email delivery, admin announcements/digests.
- Message protocol: HTTPS POST with an `api-key` header; response includes a Brevo message ID, logged to `EmailDeliveryLog`.
- Error handling: send failures are caught and logged as warnings — they never block the primary action (e.g., account creation still succeeds even if the welcome email fails to send).
- Security: the API key is stored as an Azure Container App secret, never as a plain environment variable value.

### {Microsoft Entra ID SSO Interface} — partially implemented

- Direction: bidirectional OIDC (authorization code flow) — redirect to Microsoft, callback with an authorization code, backend exchanges it for tokens.
- Status: code path exists (discovery, redirect, callback, token exchange) but has not yet been validated against a real Azure App Registration; institutional SSO-provisioned users cannot yet sign in through it end-to-end. Documented honestly in `docs/known-limitations.md` rather than presented as complete.

### {CSV Import Interface}

- Direction: inbound, admin-uploaded file → backend bulk-validation pipeline.
- Format: CSV with a defined column schema (email, display name, department, role, institution category).
- Processing: rows are validated and deduplicated in a single in-memory pass, then department names are resolved in a single batch query (not one query per row), and valid rows are inserted concurrently in bounded batches — a deliberate performance fix over a naive one-row-at-a-time import.
- Error handling: invalid rows are reported individually (row number, field, reason) alongside a count of successfully imported rows; the import never silently drops data.

---

## 7. System Performance

### Capacity and Sizing

- The system is designed for a pilot institution's scale (hundreds to low thousands of users per tenant) with headroom to add more tenants without redesign, since every tenant-owned table is already partitioned logically by `tenantId`.
- Azure Container Apps scale automatically within configured min/max replica bounds per app; PostgreSQL Flexible Server and Redis are managed services sized independently of the application containers.

### Response Time and Load-Bearing Fixes

A dedicated performance/architecture audit identified and fixed several issues that would otherwise have limited scale:

- **N+1 query elimination** in the analytics dashboard, weekly digest, and bulk simulation campaign launch paths.
- **CSV import batching**, described in Section 6, replacing per-row queries with batched department resolution and concurrent (bounded) row insertion.
- **People-list pagination fix** — a silent 100-user cap that caused real data loss for any tenant with more than 100 users was identified and removed.
- **Frontend bundle-size reduction** via route-level code-splitting — e.g., the admin route chunk was reduced from 183.7KB to 58.25KB gzipped, and the learner route chunk from 154.2KB to 5.25KB gzipped, directly improving first-load time.
- **Audit hash-chain concurrency** — the tamper-evident audit log's hash-chain write was a race condition under concurrent writers; fixed with a transaction-scoped Postgres advisory lock, verified with 19 consecutive concurrent events all linking correctly.

### Observed Live Metrics

The deployed system exposes `/api/health` and `/api/health/ready` endpoints (the latter checking both database and Redis connectivity), used both by the CI/CD pipeline's post-deploy smoke test and for ongoing operational monitoring. Observed production database round-trip latency in normal operation has been in the tens of milliseconds; Redis throttle-store checks have been consistently single-digit milliseconds.

### Rate Limiting

Login, password-reset, and refresh-token endpoints are protected by Redis-backed rate limiting and progressive lockouts, keyed by institution + account + source IP, so the throttle state is correctly shared across all backend replicas rather than reset whenever traffic happens to land on a different container instance.

---

## 8. Glossary / Terminology

| Term | Definition |
| --- | --- |
| Tenant | An organization (e.g., a university or company) with its own isolated CyberAw3h workspace. |
| Institution Category | A personalization dimension (student, lecturer, admin staff, IT staff, management, executive, external auditor) — separate from RBAC role, used to tailor content and dashboards, not to grant permissions. |
| Role | An RBAC permission grant (Platform Owner, Tenant Admin, Department Manager, Content Author, Learner, Auditor). |
| Campaign | An admin-defined assignment of a content module to a set of learners (by department, role, and/or institution category), with a due date. |
| Content Module | A unit of training material — title, topic, summary, (optionally) full article body/video, and an attached bank of quiz questions. |
| Learning Event | An immutable, append-only record of a specific learner action (content started/completed, quiz opened/submitted, simulation opened/action, game started/completed) that feeds the adaptive risk engine. |
| Risk Score | A per-learner, per-topic score derived from accumulated learning events, used to drive adaptive recommendations and admin analytics. |
| Cyber Chip | The in-game "life/energy" resource that gates how many gamified mission attempts a learner can make before waiting for regeneration. |
| CyberModStore | The platform-owned master content library that tenant admins browse and extract training modules from. |
| Simulation (Phishing) | A controlled, consented bait-email exercise sent to learners to measure real click/report behavior, feeding risk scoring without ever exposing real credentials to risk. |
| Audit Log / Hash Chain | The tamper-evident, insert-only security event log; each event's hash incorporates the previous event's hash, so any retroactive edit or deletion is detectable. |

---

## 9. References

[1] CyberAw3h Software Requirements Specification, `docs/SRS.md`.
[2] CyberAw3h System Design (planning-stage notes), `docs/system-design.md`.
[3] CyberAw3h Database Design (planning-stage notes), `docs/database-design.md`.
[4] CyberAw3h Security Architecture, `docs/security-architecture.md`.
[5] CyberAw3h API Reference, `docs/api-reference.md`.
[6] CyberAw3h Deployment Runbook, `docs/deployment-runbook.md`.
[7] CyberAw3h Known Limitations and Deferred Scope Register, `docs/known-limitations.md`.
[8] CISA, "Secure Our World" awareness guidance (recognizing/reporting phishing; MFA) — https://www.cisa.gov/secure-our-world
[9] OWASP Top 10 — referenced for backend input validation and secure coding practice.
[10] Prisma ORM documentation — https://www.prisma.io/docs
[11] Azure Container Apps documentation — https://learn.microsoft.com/azure/container-apps/
