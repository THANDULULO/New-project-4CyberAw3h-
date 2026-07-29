# CyberAw3h Product Viability Readiness Checklist

Last updated: 2026-06-11

Purpose: this is the release-control checklist for turning CyberAw3h from a strong build into a viable product presentation and pilot candidate. It separates must-ship work from work that can be deferred, and it defines the documentation standard expected from an enterprise-grade software project.

## Status Key

- `[x]` Done and locally verified
- `[~]` Partially done or needs live validation
- `[ ]` Not done
- `[D]` Defer until after product viability review

## Current Readiness Snapshot

CyberAw3h is close to a viable pilot product, but it should not be described as fully production-ready until the remaining validation, deployment, identity, and documentation gates are closed.

Verified locally on 2026-06-11:

- `[x]` `npm run typecheck`
- `[x]` `npm run lint`
- `[x]` `npm run test` - 55 backend tests passing
- `[x]` `npm run build`
- `[x]` `npm run config:check` - development configuration valid
- `[x]` Main frontend entry bundle is below the 500 KiB budget after route-level code splitting

Still requiring live or environment-backed validation:

- `[ ]` `npm run smoke:production` against a running seeded API
- `[ ]` `npm run smoke:security` against a running seeded API
- `[ ]` Full browser walkthrough of learner, tenant admin, and platform owner journeys
- `[ ]` Microsoft Entra ID sign-in against a real Azure App Registration
- `[x]` Brevo email delivery against a real provider — validated in dev (real API key, real message ID, delivered to a real inbox). Production/pilot tenant still needs its own Brevo account.
- `[ ]` Azure staging deployment, backup, monitoring, and rollback proof

## P0 Must Ship Before Lecturer Review

These are the non-negotiable items for a credible viable product.

### 1. Stabilization and Release Gates

- `[x]` Keep typecheck, lint, tests, build, and config validation passing.
- `[ ]` Run CI on the final branch and archive the passing run link or screenshot.
- `[ ]` Run production and security smoke tests against a seeded local or staging API.
- `[ ]` Record the exact commit hash used for the final review/demo.
- `[ ]` Confirm no generated build artifacts, secrets, or local environment files are committed.

Acceptance evidence:

- Command transcript or screenshot for each gate.
- CI workflow result.
- Short release note showing commit, date, tester, and environment.

### 2. End-to-End Product Journey

- `[ ]` Platform owner can sign in and manage/view tenants, platform content, and platform audit. Not yet exercised live in this round — only the Aureon tenant-admin and learner journeys were driven.
- `[~]` Tenant admin can sign in and manage branding, users, departments, content, campaigns, reports, sessions, audit, and settings. Live-verified 2026-07-21 for sign-in, CSV import, People/departments, content extraction, campaign creation, and audit (`docs/test-evidence-report.md` section 4). Branding, reports export, and sessions screens not yet clicked through live.
- `[~]` Learner can sign in and complete dashboard, training, quiz, simulation, game, threat pulse, profile, notifications, FAQ, and settings flows. Live-verified 2026-07-21 for sign-in, training + quiz completion, and simulation action. Game, threat pulse, profile, notifications, FAQ, and settings not yet clicked through live; baseline assessment was reached but not completed (learner was routed to it, script proceeded straight to Training instead).
- `[ ]` Role routing prevents normal learners from opening `/admin` or `/platform`.
- `[ ]` Unknown or unauthorized routes show controlled error/placeholder states.
- `[ ]` All visible buttons, filters, exports, forms, tabs, and navigation links either work or are intentionally removed.
- `[ ]` Empty, loading, error, and success states are present on major pages.

Acceptance evidence:

- Browser screenshots for platform owner, tenant admin, and learner flows.
- Short test table with expected route, account, action, and result.

### 3. Identity, Access, and Provisioning

- `[~]` Microsoft Entra ID/OIDC code path exists, including SSO check, Microsoft callback, token exchange, tenant SSO config, and login completion.
- `[ ]` Create or obtain the real Azure App Registration values: tenant ID, client ID, client secret, and redirect URI.
- `[ ]` Validate Microsoft Entra ID sign-in with at least one real provisioned account.
- `[ ]` Validate password fallback for local/manual accounts.
- `[ ]` Validate password reset flow and email delivery.
- `[ ]` Validate session timeout, refresh, logout, and admin session revocation.
- `[~]` Validate CSV import for valid rows, duplicate rows, invalid emails, invalid roles, missing departments, and partial failure reporting. Valid-row path live-verified 2026-07-21 (20/20 imported, 0 failed, correct department mapping — `docs/test-evidence-report.md` section 4). Duplicate/invalid/partial-failure paths remain unit-tested only (`users.service.test.ts`), not yet driven live.

Acceptance evidence:

- SSO configuration screenshot or redacted config table.
- Import results screenshot with success and failure examples.
- Audit entries for login, failed login, import, role changes, and session revocation.

### 4. Learning, Risk, and Evidence

- `[ ]` Complete a learner baseline assessment and confirm risk scores update. Learner was routed to `/app/baseline` on first login (correct behavior) but the assessment itself was not completed in this pass — go straight to Training instead, so this is a real gap, not just an oversight.
- `[x]` Assign training through a campaign and complete the learner quiz. Live-verified 2026-07-21 — campaign assigned to 21 users, test learner completed the quiz (3/3 answered, submitted, scored 33%).
- `[x]` Record at least one simulation action and confirm it affects learner/admin evidence. Live-verified 2026-07-21 — simulation action recorded and visible in both admin analytics and audit.
- `[ ]` Complete at least one game mission and confirm telemetry, XP, stars, and risk signals are stored. Not exercised in this pass.
- `[~]` Confirm the learner adaptive feed changes after assessment, quiz, simulation, and game evidence. Confirmed on the admin side (evidence counts, risk score, department activity all populated from zero). Not separately confirmed on the learner's own dashboard/adaptive feed view.
- `[x]` Confirm admin analytics can explain risk movement with visible evidence counts and topic weaknesses. Live-verified 2026-07-21 — Org Risk 69/100, 3 evidence signals, 9 behavior events, department-level breakdown all populated from real learner activity, not seed data.
- `[ ]` Confirm compliance, risk, audit, and report exports work in PDF, Excel, and CSV where applicable. Reports page was not exercised for actual export in this pass (only reached, not clicked through).

Acceptance evidence:

- Before/after screenshots of learner risk and admin analytics.
- Exported sample report files.
- Audit log entry screenshots for assessment, quiz, simulation, game, and report export.

### 5. Security and Production Controls

- `[~]` Security baseline is implemented in code: JWT sessions, refresh-token hashing, permission middleware, audit logging, rate limits, input sanitization, tenant query scoping, and database tenant guardrails.
- `[ ]` Run security route permission smoke test.
- `[x]` Confirm Redis-backed rate limiting and lockout behavior outside local memory. Live-verified 2026-07-21 — `/api/health/ready` on the deployed Azure environment reports `throttleStore: { status: "ok", mode: "redis" }`.
- `[ ]` Confirm `TRUST_PROXY_HOPS` matches the deployment ingress chain.
- `[ ]` Configure HTTPS, CORS origin, secrets, JWT secret, database URL, Redis URL, and frontend URL for staging.
- `[ ]` Confirm secrets are stored in deployment secrets/Key Vault, not source control.
- `[ ]` Confirm backups, point-in-time restore, log retention, and alerting are configured.
- `[ ]` Document known security limitations honestly, including RLS/schema-per-tenant/SIEM work that is deferred.

Acceptance evidence:

- Production config check output.
- Smoke-test output.
- Redacted environment variable table.
- Backup and monitoring screenshots or deployment notes.

### 6. UX, Responsiveness, and Presentation Quality

- `[ ]` Test learner dashboard, training, quiz, simulations, game, and settings on mobile.
- `[ ]` Test admin analytics, people/import, campaigns, reports, audit, sessions, and settings on laptop/desktop.
- `[ ]` Confirm text does not overlap, truncate badly, or break layout on key breakpoints.
- `[ ]` Confirm the game is playable on a normal laptop and a phone-sized viewport.
- `[ ]` Confirm product language is consistent: CyberAw3h, organization/workspace/tenant, learner/admin/platform owner.
- `[ ]` Remove weak wording such as "demo", "mock", or "placeholder" from user-facing production paths unless it is part of a controlled validation note.

Acceptance evidence:

- Screenshot set across desktop and mobile.
- List of issues found and fixed or explicitly deferred.

## P1 Should Ship If Time Allows

These improve the product story but can be deferred if P0 is at risk.

- `[ ]` Add Playwright or browser E2E tests for login, admin campaign creation, learner training, report export, and access denial.
- `[ ]` Add frontend unit/component tests for key route guards and critical forms.
- `[ ]` Add richer CyberModStore cards, covers, content previews, recommendations, and faceted filters.
- `[ ]` Add richer admin analytics: saved filters, benchmark comparisons, top-clicked templates, risk trend drilldowns, and executive summaries.
- `[ ]` Expand simulation builder reporting and campaign detail workflows.
- `[ ]` Add game anti-cheat/session integrity checks beyond current impossible-session validation.
- `[ ]` Add polished game audio, stage intros, completion screens, rewards, and learning explanations.
- `[ ]` Run load/performance testing for imports, reports, analytics, notifications, and game telemetry.
- `[ ]` Add audit export sink or SIEM integration.

## P2 Defer Until After Review

These are valuable enterprise features, but they should not distract from the current deadline.

- `[D]` Billing/subscription management.
- `[D]` SCIM provisioning.
- `[D]` Dedicated database or schema-per-tenant automation.
- `[D]` Full external AI provider integration beyond reviewable local-rule draft generation.
- `[D]` Advanced game modes beyond the current learning contract.
- `[D]` WAF/front-door hardening beyond documented deployment recommendation.
- `[D]` Formal disaster recovery drill beyond documented backup/restore setup.

## Enterprise Documentation Pack

The documentation must read like a maintained product, not a student afterthought. Every important claim should connect to a requirement, design decision, code path, test, screenshot, or known limitation.

### Required Documents

- `[x]` README quickstart and project overview.
- `[x]` Software Requirements Specification: `docs/SRS.md`.
- `[x]` System design: `docs/system-design.md`.
- `[x]` Database design: `docs/database-design.md`.
- `[x]` Security architecture: `docs/security-architecture.md`.
- `[x]` Production deployment checklist: `docs/production-deployment-checklist.md`.
- `[x]` Production validation path: `docs/production-validation-path.md`.
- `[x]` Living implementation checklist: `docs/implementation-checklist.md`.
- `[x]` API reference with route, method, auth permission, request, response, error, and audit event: `docs/api-reference.md`.
- `[~]` Admin user guide for users, departments, imports, campaigns, reports, sessions, audit, and settings: `docs/guide-admin.md`. Text/route-accurate; screenshots not yet embedded, pending live deployment verification pass.
- `[~]` Learner user guide for dashboard, training, quiz, simulations, game, profile, and settings: `docs/guide-learner.md`. Same screenshot gap as above.
- `[~]` Platform owner guide for tenant management, platform content, and platform audit: `docs/guide-platform-owner.md`. Same screenshot gap as above.
- `[x]` Deployment runbook with Azure setup, environment variables, migrations, smoke tests, rollback, and backup restore: `docs/deployment-runbook.md`. Backup/restore procedure is documented but not yet rehearsed live — flagged honestly in the doc itself.
- `[~]` Test evidence report with command outputs, CI result, browser walkthrough, screenshots, known failures, and sign-off: `docs/test-evidence-report.md`. Local command evidence captured 2026-07-15; CI run link, browser walkthrough, and screenshots still pending live verification pass.
- `[x]` Traceability matrix mapping SRS requirements to implementation files, tests, docs, and demo evidence: `docs/traceability-matrix.md`. 88 requirement IDs traced; every file path and test name verified against the repo. ~30/88 have automated test coverage, ~35/88 have a mapped live-demo step — gaps folded into `docs/known-limitations.md`.
- `[x]` Data protection note covering tenant isolation, passwords, Microsoft identity, audit logs, backups, retention, and sensitive exports: `docs/data-protection-note.md`.
- `[x]` Known limitations and deferred scope register: `docs/known-limitations.md`.
- `[x]` Final demo script with exact accounts, paths, data setup, expected proof points, and fallback plan: `docs/demo-script.md`.

### Documentation Quality Standard

Each final document should include:

- Owner or maintainer.
- Last updated date.
- Intended audience.
- Scope and non-goals.
- Prerequisites.
- Step-by-step procedures where applicable.
- Screenshots or diagrams for user-facing and architecture material.
- Security and data-handling notes where applicable.
- Troubleshooting or failure modes.
- Links to related documents.
- Known limitations.

Quality checks:

- `[ ]` No contradiction between SRS, system design, pilot workflow, implementation checklist, and production checklist.
- `[ ]` No claims of live production readiness unless deployment, SSO, Brevo, monitoring, backups, and smoke tests have evidence.
- `[ ]` Every required environment variable is documented once and referenced consistently.
- `[ ]` Every role name and route name is consistent across docs and UI.
- `[ ]` Screenshots match the current UI.
- `[ ]` Commands are copy-pasteable on Windows PowerShell and, where useful, Bash.
- `[ ]` Tables use clear status labels and evidence links.
- `[ ]` Known limitations are explicit instead of hidden.
- `[ ]` Important diagrams are readable without needing the codebase open.

## Compressed Delivery Plan

Use this as the sprint board while time is tight.

### Day 1: Stabilize and Verify

- `[x]` Fix current local type/build blockers.
- `[ ]` Run full local seeded API path.
- `[ ]` Run production and security smoke tests.
- `[ ]` Capture test/build/config evidence.
- `[ ]` Fix or defer any broken visible buttons.

### Day 2: Product Journey Proof

- `[ ]` Validate platform owner journey.
- `[ ]` Validate tenant admin journey from import to campaign to reports.
- `[ ]` Validate learner journey from dashboard to training, quiz, simulation, game, and threat pulse.
- `[ ]` Capture desktop and mobile screenshots.
- `[ ]` Update known limitations register.

### Day 3: Deployment and Integrations

- `[ ]` Validate Microsoft Entra ID with real Azure App Registration, or document it as unvalidated with exact setup steps.
- `[x]` Validate Brevo email delivery — done in dev against a real Brevo account; document the production/pilot tenant's own account as the remaining setup step.
- `[ ]` Stand up Azure staging or document a deployment-ready runbook with missing external dependencies.
- `[ ]` Verify backups, monitoring, logs, and rollback plan.

### Day 4: Documentation Finish

- `[ ]` Complete API reference.
- `[ ]` Complete admin, learner, and platform owner guides.
- `[ ]` Complete traceability matrix.
- `[ ]` Complete test evidence report.
- `[ ]` Complete final demo script.
- `[ ]` Final consistency pass across all docs.

## Final Go/No-Go Rule

CyberAw3h can be presented as a viable product when:

- All P0 checklist items are complete or explicitly documented as external-dependency limitations.
- Local quality gates and CI pass.
- A complete platform owner, tenant admin, and learner journey can be demonstrated without manual database edits.
- Reports, audit evidence, and risk explanations are exportable or visibly defensible.
- Documentation clearly shows what is built, how it works, how to run it, how to deploy it, how it is secured, and what remains out of scope.
