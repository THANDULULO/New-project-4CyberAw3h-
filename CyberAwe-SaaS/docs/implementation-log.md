# CyberAw3h Implementation Log

This log records major implementation decisions and build steps so the project can be defended clearly during review.

## 2026-07-03 - Consistent 404 Handling, Game Assist Mode, and Dashboard Layout Fixes

- Gave admin and platform workspaces the same real `ErrorPage` 404 view that the app workspace already used for unknown routes, replacing a generic "not available" placeholder so unauthorized or mistyped routes behave consistently everywhere.
- Added a JSON `notFound` middleware in the backend, mounted right before the shared error handler, so unmatched `/api/*` routes return a controlled `{ message }` 404 payload instead of Express's default HTML 404 page.
- Restructured the game's relationship to quiz content after reviewing that the game assumed vocabulary/recognition knowledge a first-time learner would not yet have. Rather than a hard prerequisite, the game stays fully open:
  - The backend now computes `relatedQuizPassed` per stage by matching the stage `topic` against the learner's passed `QuizAttempt` records (via `assignment -> campaign -> contentModule.topic`), with no schema migration required.
  - When the related quiz has not been passed, `CyberGameEngine` runs the mission in an eased "assist" configuration: ~25% more time, one extra life/mistake of tolerance, and the hint/reveal mechanic unlocked early (normally gated behind 10 cleared stages).
  - The mission briefing shows a non-blocking nudge ("Take the quiz first") linking straight to Training, plus a Difficulty row showing "Easier Mode" vs "Standard", instead of blocking play.
  - Deliberately did not auto-generate game levels from quiz content, and did not surface the literal in-game answer token inside the nudging quiz — both would have let a "pass" be gamed and corrupted the risk-score evidence the game's telemetry contract depends on (see `docs/game-learning-contract.md`).
- Fixed a real dashboard layout bug: the Personalized Insights panel is the sole child of a two-column `.content-grid`, and with nothing telling it to span both columns it was only ever filling the first one, leaving the second column blank. Added `.content-grid > :only-child { grid-column: 1 / -1; }` so any single-panel content-grid section now spans the full row.
- Centered insight-card text, clamped insight-card and compact-mission-card titles to 2 lines, and de-emphasized the bottom tag line's styling so uneven title wraps no longer misalign the row.
- Fixed several dark-navy-fill backgrounds (`.department-path-banner`, `.admin-user-editor`, `.account-action-strip label`) that had no light-theme override and rendered as washed-out gray boxes in light mode.

## 2026-05-20 - Security Edge Hardening

- Added baseline public API and health endpoint rate limiting so unauthenticated routes have abuse controls before business logic runs.
- Added shared request input sanitization for reserved object keys, unsafe control characters, deep nesting, and oversized arrays before route schemas parse user input.
- Added global validation/body-parser error handling so invalid JSON, oversized payloads, and Zod validation failures return controlled `400`/`413` responses.
- Switched client IP extraction to Express trusted-proxy handling instead of trusting raw forwarded headers directly.
- Extended production config checks for request body limits, trusted proxy hops, and external AI/API provider key handling.

## 2026-05-20 - SSO-Ready User Provisioning

- Added Microsoft Entra-ready identity fields to users: auth provider, external identity ID, invite timestamp, last login timestamp, and email verification timestamp.
- Reworked CSV user import so institution imports default to Microsoft Entra provisioning and reject password columns instead of creating shared-password accounts.
- Added UMP-style CSV validation for real institution email domains, role/category aliases, duplicate rows, external identity conflicts, and partial import errors.
- Added an admin import history endpoint and upgraded the People page import console with SSO preview metrics, password-column warnings, a UMP template, and recent provisioning runs.
- Added `docs/templates/ump-user-import-template.csv` as the first realistic import template for learner/staff provisioning tests.

## 2026-05-20 - Living Implementation Checklist

- Added `docs/implementation-checklist.md` as the source of truth for agreed implementation work, open production tasks, SSO decisions, game roadmap items, import testing, and final release review.
- Captured the Microsoft Entra ID / Azure AD SSO decision: CyberAw3h should not store Microsoft passwords, and SSO-backed users must be forced to re-authenticate when Microsoft invalidates their session after password reset or access changes.
- Linked the checklist from the README so future work can be checked before final release.

## 2026-05-20 - Normalized Game Learning Telemetry

- Added `GameTelemetryEvent` as a queryable, indexed evidence table for gameplay behavior instead of relying only on session-level JSON summaries.
- Extended the game learning contract with mission-style events such as `TILE_MATCHED`, `RISK_TILE_CLICKED`, `LEVEL_RETRIED`, `SECURE_CHOICE_SELECTED`, and `RISKY_CHOICE_SELECTED`.
- Persisted per-event risk delta and reason text so admin analytics, exports, and adaptive explanations can defend exactly why game behavior moved a learner's risk.
- Tightened game completion validation limits and capped client score influence so rewards remain server-owned.
- Seeded adaptive test personas with realistic normalized game telemetry rows for repeatable testing.
- Split the Phaser runtime into a dedicated lazy game vendor chunk and added explicit Vite bundle budgets so the normal SaaS app remains lightweight while the game runtime is intentionally isolated.

## 2026-05-19 - Contributor Integration, Container Wiring, and Adaptive Briefings

- Integrated contributor commits for Docker image scaffolding, learner adaptive learning plans, browser-read audio briefings, and admin predictive behavioural forecasting.
- Wired backend and frontend services into Docker Compose under an explicit `app` profile so normal local setup still starts only PostgreSQL and Redis.
- Changed container database seeding to be opt-in instead of automatic on every backend container start.
- Clarified learner audio copy so it accurately describes browser-read adaptive briefings rather than overstating a full AI voice generation system.
- Updated setup documentation with current seeded login details and full-stack Docker instructions.

## 2026-05-19 - Game Behavior Analytics for Admin Risk Intelligence

- Added admin-facing game analytics to the tenant analytics payload so completed missions are summarized by behavior area, topic, department, and learner.
- Connected persisted game telemetry and game risk signals into management dashboards instead of leaving game behavior visible only inside learner gameplay.
- Added an enterprise dashboard panel for game-derived behavioral risk, including pass rate, average stars, telemetry events, risk deltas, learner follow-up signals, and department posture.
- Kept the game mechanics unchanged while establishing the operational reporting surface needed before deeper game balancing work.

## 2026-05-18 - Adaptive Simulation Persistence and Enterprise Landing Polish

- Added persistent simulation templates, attempts, and events so learner simulation behavior is auditable and can feed the adaptive risk engine directly.
- Added migration `20260518201500_simulation_adaptive_events` and seeded realistic adaptive test personas for controlled scoring validation.
- Connected simulation events into learner adaptive feed and management analytics instead of relying only on the latest `RiskScore` reason string.
- Added AI simulation draft generation and explicit admin review actions before generated simulation content can reach learners.
- Reduced repeated UMP branding in the learner shell and dashboard greeting so the institution appears as workspace context, not as every identity label.
- Upgraded the public landing navigation with enterprise-style mega panels and a stronger footer pattern inspired by mature security SaaS sites while preserving CyberAw3h identity.

## 2026-05-10 - Architecture Foundation

- Confirmed CyberAw3h as a multi-tenant cybersecurity awareness SaaS, not a single-institution prototype.
- Confirmed users are provisioned by tenant institutions and authenticate through institutional credentials.
- Separated system roles from institutional categories.
- Added the route model for public, user, tenant admin, and platform-owner areas.
- Added data model direction for CyberModStore, AI drafts, Cyber Chips, game sessions, FAQ, feedback, and settings.

## 2026-05-11 - Database and Routing Foundation

- Added Prisma models and enums for institutional categories, preferences, user imports, content extraction, AI drafts, game sessions, Cyber Chips ledger, FAQ, and feedback.
- Created and applied the `20260510220536_cyberawe_foundation_models` migration.
- Updated seed data so the UMP pilot admin is categorized as `MANAGEMENT`.
- Updated login responses with `institutionCategory` and `defaultRoute`.
- Added frontend route groups for `/`, `/login`, `/app`, `/admin`, and `/platform`.
- Verified with Prisma generation, seed, typechecks, and full build.

## 2026-05-11 - Phase 1 Page Build Scope

Phase 1 focuses on the professional first user experience before deep admin workflows:

- Public CyberAw3h entry point.
- Institutional login.
- Role-aware user shell.
- User dashboard.
- Assigned training.
- CyberAw3h game launcher surface.
- Simulations.
- Profile.
- FAQ and feedback.
- Personal settings.

Tenant admin and platform-owner areas remain protected and routed, but their full pages are planned for the next build phases.

## 2026-05-11 - Phase 1 User Experience Build

- Reworked the public entry point into a professional CyberAw3h overview focused on institutional authentication, adaptive awareness, CyberModStore, gamified learning, and analytics.
- Kept `/login` as institutional sign-in rather than public self-registration.
- Replaced `/app` placeholders with first-pass user pages:
  - personal dashboard
  - assigned training
  - CyberAw3h game launcher
  - simulations
  - profile
  - FAQ and feedback
  - personal settings
- Preserved role-aware separation so normal users stay in `/app`, tenant admins use `/admin`, and platform owners use `/platform`.
- Verified backend and frontend typechecks.
- Verified the full production build.
- Started local backend and frontend dev servers for review.

## 2026-05-11 - Frontend Structure Refactor

- Split page content out of the original single `App.tsx` file.
- Kept `App.tsx` focused on session state, route-area selection, protected route enforcement, and shared data loading.
- Added separate route folders for public, user app, tenant admin, platform owner, and shared UI components.
- Added `frontend-structure.md` to document ownership rules for future page work.
- Verified frontend typecheck and full project build after the refactor.

## 2026-05-11 - Brand and Workflow Alignment

- Renamed the visible product brand from CyberAwe to CyberAw3h.
- Kept internal package, workspace, database, and migration identifiers stable where changing them would create avoidable project churn.
- Updated tenant branding defaults, seed data, pilot login password, manifest, frontend copy, backend messages, and product documentation.
- Added a Prisma migration for the CyberAw3h branding default.
- Reseeded the UMP pilot tenant with CyberAw3h branding and credentials.
- Documented the page-by-page development workflow.
- Documented CyberModStore ownership: CyberAw3h platform admins manage the master store, while tenant admins extract and tailor tenant-owned copies.

## 2026-05-11 - Platform CyberModStore Management

- Added protected platform-owner API endpoints for master CyberModStore modules:
  - `GET /api/content/platform/modules`
  - `POST /api/content/platform/modules`
- Added a content service with validation for title, topic, summary, type, difficulty, audience categories, risk tags, source name, source URL, and review status.
- Built `/platform/content-store` as the first functional platform-owner page.
- The page supports adding reviewed source modules and listing master store inventory.
- Added source-aware UI for reviewed sources such as OWASP, CISA, NIST, Microsoft Security, Google Security, vendor threat reports, and institution policy.
- Added a seeded platform-owner account for testing platform routes.
- Verified backend/frontend typechecks and full build.

## 2026-05-11 - Tenant CyberModStore Extraction

- Added tenant-facing CyberModStore endpoints for browsing published master modules and extracting them into the tenant library.
- Added tenant module listing through `GET /api/content/modules`.
- Added extraction logic that creates tenant-owned draft copies while preserving the source module relationship.
- Built `/admin/cybermodstore` for tenant admins to search, filter, and extract approved platform content.
- Seeded published master modules from OWASP, CISA, and NIST reference areas for pilot use.
- Verified seed, backend/frontend typechecks, and full build.

## 2026-05-14 - Enterprise Security Hardening Pass

- Added database-backed request authentication so protected routes reload active user status, tenant, department, and role assignments instead of trusting stale JWT role claims.
- Added explicit permission checks for platform, tenant, user, campaign, content, compliance, audit, and analytics actions.
- Blocked `PLATFORM_OWNER` assignment through tenant-scoped user provisioning and bulk import.
- Scoped department managers to their assigned department for people, analytics, and campaigns.
- Added tenant ownership validation before user department assignment and campaign audience assignment.
- Added `audit.security_events` as a separate append-only audit schema with source IP, user agent, request ID, outcome, reason, redacted metadata, previous hash, and event hash.
- Added database triggers that reject audit event update/delete attempts.
- Added database triggers that reject cross-tenant relationships across users, roles, campaigns, assignments, learner signals, content extraction, AI drafts, feedback, and quiz attempts.
- Added `/api/audit` and `/api/audit/export` for tenant-scoped audit review and export.
- Added `/admin/audit` and enhanced `/platform/audit` to show outcome, actor, source IP, and event hash evidence.
- Added permission-aware navigation so users only see admin/platform tools backed by their effective permissions.
- Documented access control, audit logging, and tenant isolation tiers in `docs/security-architecture.md`.

## 2026-05-12 - Tenant Content Tailoring and AI Draft Requests

- Added tenant-owned module update endpoints so extracted CyberModStore modules can be tailored after extraction.
- Added AI-tailoring draft request endpoints that store prompt, tenant requirements, draft type, review status, and placeholder generated output for later provider integration.
- Extended `/admin/cybermodstore` with a tenant tailoring panel for editing extracted drafts.
- Added AI draft request UI and review list for tenant admins/content authors.
- Verified backend/frontend typechecks and full build.

## 2026-05-12 - Campaign Assignment Workflow

- Extended the campaign data model so campaigns can reference tenant-owned content and store audience filters.
- Added campaign creation and workspace endpoints for tenant admins, department managers, platform owners, and content authors.
- Campaign creation materializes user assignments based on department, CyberAw3h role, and institutional category filters.
- Built `/admin/campaigns` with campaign creation, content selection, audience targeting, due date selection, and campaign history.
- Added and applied the `20260512011258_campaign_assignment_workflow` migration.
- Verified database seed, backend/frontend typechecks, and full build.

## 2026-05-12 - Learner Training Completion Loop

- Added learner training endpoints:
  - `GET /api/training/me`
  - `POST /api/training/assignments/:assignmentId/complete`
- User training assignments now come from campaign assignments instead of static cards.
- `/app/training` shows assigned campaigns, completion state, due date, content topic, and progress metrics.
- Users can mark assigned training complete.
- Verified backend/frontend typechecks and full build.

## 2026-05-12 - Assignment Quiz Flow

- Added a `QuizAttempt` data model tied to campaign assignments and users.
- Added learner quiz endpoints:
  - `GET /api/training/assignments/:assignmentId/quiz`
  - `POST /api/training/assignments/:assignmentId/quiz-attempts`
- Quizzes are generated from the assigned content module topic, summary, and risk tags.
- Quiz submissions calculate score, pass/fail state, weak topic signals, and answer feedback.
- Passing a quiz automatically completes the training assignment.
- `/app/training/:assignmentId/quiz` now gives users a scenario-based quiz experience with feedback after submission.
- This is adaptive-ready: attempts store the evidence the later risk scoring and adaptive recommendation engine will consume.

## 2026-05-12 - Cyber Chips and Game Session Foundation

- Added protected game endpoints:
  - `GET /api/game/profile`
  - `GET /api/game/chips`
  - `GET /api/game/stages`
  - `POST /api/game/session/start`
  - `POST /api/game/session/complete`
- Implemented lazy Cyber Chip regeneration using tenant `maxCyberChips` and `cyberChipRegenMinutes`.
- Starting a game session reserves/spends a Cyber Chip and writes an append-only ledger event.
- Completing a session stores outcome, score, stars, XP earned, mistakes, boosters, and risk signal metadata.
- Seeded initial platform stages for Password Fortress, Phishing Bay, Malware Mines, and Data Breach Zone.
- Replaced the static `/app/game` placeholder with a backend-connected stage catalog, chip HUD, session control, and simulated pass/fail completion buttons.
- This is the game backend vertical slice. Phaser gameplay will plug into these APIs next instead of owning chips, XP, or scoring locally.

## 2026-05-12 - Phaser 3 Playable Match-3 Slice

- Added Phaser 3 to the frontend workspace.
- Added a CyberAw3h match-3 Phaser scene for the first playable game slice.
- The scene renders a responsive board, clickable adjacent swaps, match detection, cascades, objective progress, move limits, mistake tracking, and pass/fail completion.
- `/app/game` now mounts the Phaser engine after a backend session is started.
- Gameplay results are submitted to `POST /api/game/session/complete`, so chips, XP, score, stars, and risk metadata remain server-owned.
- Phaser is lazy-loaded into a separate frontend chunk so the normal CyberAw3h dashboard/admin pages do not load the game engine upfront.
- This is not the final full game yet. It is the first playable vertical slice for Password Fortress-style match-3 gameplay.

## 2026-05-12 - Public Entry and Access Flow Cleanup

- Reworked the public landing page toward the original product direction: polished top navigation, brighter CyberAw3h product feel, hero visual, module showcase, and clearer call-to-action buttons.
- Replaced vague "institutional sign in" behavior with a clear access selector:
  - User Access
  - Institution Admin
  - CyberAw3h Admin
- Added a seeded learner account for testing the normal user side:
  - `student@ump.example.edu`
  - `CyberAw3hStudent!2026`
- Changed visible wording from raw "tenant admin" language to more professional institution-facing labels where users see it.
- Moved the light/dark appearance control into user settings instead of exposing it on the public landing/login/sidebar.
- Verified seed, backend/frontend typechecks, and full build.

## 2026-05-16 - Adaptive Risk Engine

- Added a backend adaptive risk engine that combines baseline assessment results, quiz attempts, game sessions, and simulation/persisted risk-score evidence.
- The engine produces ranked topic risk, overall risk, model version, evidence counts, and confidence so adaptive behavior can be defended through tests instead of UI wording alone.
- Wired learner risk profile, learner adaptive feed, admin analytics dashboard, compliance report summary, and risk-register CSV export to the shared engine.
- Added focused backend tests for multi-source scoring, risk reduction from strong behavior, and weak-topic ranking.

## 2026-05-16 - Delivery Hardening and AI Quiz Drafts

- Added `docs/production-validation-path.md` as the canonical platform-owner, institution-admin, learner, evidence, and phone-validation runbook.
- Added `npm run smoke:golden` to verify the seeded golden-path API surfaces and learner RBAC denial against a running local/staging API.
- Added Redis-backed throttle storage support for auth rate limits and login lockouts through `AUTH_THROTTLE_STORE=redis` and `REDIS_URL`, while keeping memory mode as the local default.
- Added Redis to local Docker Compose for production-style auth throttling tests.
- Added draft-only adaptive quiz generation for extracted tenant modules. Quiz drafts are stored as `AiDraftType.ADAPTIVE_QUIZ`, remain in `DRAFT`, and include review-required metadata.

## 2026-05-16 - Tenant Admin Explainability and Audience Targeting

- Added a tenant admin Adaptive Engine panel that exposes model version, confidence, total evidence signals, and assessment/quiz/game/simulation evidence counts.
- Added institution-level top risk topics from the shared adaptive risk engine to the admin analytics payload.
- Improved campaign assignment UX so admins can preview recipients before pushing content by department, role, and institutional category.
- Added campaign audience users to the campaign workspace API, scoped to the actor's department when department manager permissions apply.

## 2026-05-16 - Sessions and Notifications

- Added tenant admin session visibility and revocation through `/api/sessions` plus the `/admin/sessions` workspace.
- Added a notification model, migration, and `/api/notifications/me` endpoints for read/dismissable in-app reminders.
- Campaign pushes now queue content-assigned and quiz-due reminders for matching users while respecting each user's in-app notification preference.
- Published platform CyberModStore content now notifies tenant admins and content authors that new platform content is available.
- Added a shared notification bell and personal notification toggles in learner and admin settings.

## 2026-05-17 - Tenant Branding Home Feel

- Applied the local notification Prisma migration so the notification table is ready for testing.
- Added the UMP logo asset to the frontend public bundle and seeded the UMP tenant branding with `logoUrl`.
- Updated institution resolution, login, admin settings, and the shared app/admin shell to render tenant branding when available.
- Updated the UMP seed tenant name and domain to `University of Mpumalanga` and `ump.ac.za` for a stronger pilot identity.

## 2026-05-17 - Production Readiness Wave 1

- Replaced remaining prototype-facing runbook language with production validation and pilot-account terminology.
- Renamed the validation runbook to `docs/production-validation-path.md` and added `npm run smoke:production`.
- Added pagination metadata and bounded page sizes to users, audit events, sessions, and in-app notifications.
- Added production readiness checks at `/health/ready` and `/api/health/ready` for database and throttle-store health.
- Added scale indexes for tenant users, sessions, notifications, campaign assignments, and audit-event filters.

## 2026-05-19 - Admin Operations Frontend Elevation

- Upgraded the admin People workspace with executive metrics, search, department/risk filters, visible user-count context, and stronger empty states.
- Upgraded Reports with a report-readiness cockpit and adaptive evidence counters backed by assessment, quiz, game, simulation, and stored-risk signals.
- Expanded Campaign Builder with recipient previews, stronger assignment metrics, and simulation campaign assignment against approved simulation templates.
- Added persistent simulation campaign creation that writes assigned attempts, queues user notifications, and records audit events.
- Added a dedicated learner/admin Notification Center with filters, refresh, mark-all-read, dismiss actions, priority triage, loading states, and muted-state guidance.

## 2026-05-19 - Game Learning Contract

- Added `docs/game-learning-contract.md` to define the CyberAw3h game as a behavior-learning layer rather than a standalone toy.
- Added server-validated game telemetry events, behavior areas, severity levels, and bounded risk-signal generation through `game-learning-contract-v1`.
- Persisted game telemetry summaries on `GameSession` so session outcomes, mistakes, hints, risky choices, ignored warnings, and secure actions can be defended later.
- Updated the Phaser match-3, triage, and sequence game modes to submit behavior telemetry with completion payloads.
- Updated adaptive risk scoring to consider persisted game risk signals while keeping game-derived risk bounded.
