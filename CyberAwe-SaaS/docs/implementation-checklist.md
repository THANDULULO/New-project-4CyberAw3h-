# CyberAw3h Living Implementation Checklist

This document is the project memory for agreed implementation work. Whenever we agree that something should become part of CyberAw3h, it should be added here so final release review can check what is done, what is partial, and what is still missing.

Status key:

- `[x]` Implemented and verified
- `[~]` Partially implemented or needs hardening
- `[ ]` Agreed but not implemented yet

## Operating Rule

- Keep this checklist updated as product and engineering decisions are made.
- Keep CyberAw3h sector-agnostic: the current university tenant is the pilot/client used to validate the topic, not the product boundary. The platform must also fit companies, banks, public-sector organizations, and other tenant types.
- Balance every major feature across engagement, analytics, compliance, and measurable behavior change. Large organizations buy evidence, reporting, and risk reduction, not only fun training.
- Before final release, review every item in this file against the running system.
- If an item is not implemented, decide whether to build it, defer it explicitly, or remove it from scope.
- Do not rely on conversation history as the source of truth for agreed work.

## Authentication, Identity, and Access

- `[x]` Keep login simple for users without exposing "tenant admin", "platform admin", or internal role architecture wording.
- `[x]` Route users to the correct experience after login based on verified account role and permissions.
- `[~]` Support tenant-aware email/password login for local development, seeded demos, and non-SSO fallback.
- `[ ]` Implement Microsoft Entra ID / Azure AD SSO using OpenID Connect for production institution users.
- `[x]` Provision users through CSV import using real institution email formats such as `230155323@ump.ac.za`.
- `[~]` Map Microsoft identities to CyberAw3h users using stable Microsoft object IDs plus email/domain checks.
- `[~]` Do not store Microsoft, Outlook, Teams, or institutional email passwords in CyberAw3h.
- `[ ]` Use Microsoft Entra ID to handle password verification, MFA, password expiry, account lockout, and conditional access.
- `[ ]` When Microsoft requires re-authentication after a password reset, revoked session, disabled account, or MFA change, CyberAw3h must sign the user out and require Microsoft sign-in again.
- `[ ]` Use short-lived CyberAw3h access tokens and refresh/validation checks tied to Microsoft identity status.
- `[ ]` Provide invitation or one-time password setup only for non-SSO users, never for normal Microsoft-backed institution accounts.

## User Import and Institution Data

- `[x]` Create realistic CSV test files for learners, staff, departments, roles, and institution categories.
- `[~]` Test CSV import with UMP-style student/staff emails and department mappings.
- `[~]` Validate duplicate users, invalid emails, department mappings, invalid roles, and partial import failures.
- `[~]` Provide clear import results: total rows, imported rows, failed rows, and downloadable validation errors.
- `[x]` Ensure imported users are created as invited/provisioned accounts, not shared-password accounts.

## Adaptive Risk Engine

- `[x]` Combine baseline assessment, quiz attempts, simulations, stored risk scores, and game evidence into adaptive risk.
- `[x]` Expose learner adaptive feed and recommendations.
- `[x]` Expose admin adaptive risk visibility and risk evidence counts.
- `[x]` Add tests around scoring rules and evidence weighting.
- `[~]` Continue tuning scoring weights with realistic test personas and imported data.
- `[ ]` Add final executive-level explainability review for risk score movement.

## Training, Content, and Notifications

- `[x]` Allow tenant admins to push content to users by audience rules such as department, role, or category.
- `[x]` Add notifications for quiz due dates, training due dates, pushed content, simulations, and platform content availability.
- `[x]` Add user notification settings for in-app/email preferences.
- `[ ]` Upgrade CyberModStore with visual content covers, featured content, faceted filters, content-type badges, recommendations, and previewable module detail pages inspired by mature awareness platforms.
- `[~]` Harden AI-generated quiz and simulation drafts behind admin review before publishing.
- `[ ]` Add production email delivery integration for notification emails.

## Simulation System

- `[x]` Persist simulation templates, attempts, and behavior events.
- `[x]` Feed simulation results into adaptive risk.
- `[x]` Add learner simulation reminders and admin simulation visibility.
- `[~]` Expand simulation campaign builder UX and reporting.

## Game Learning System

- `[x]` Define CyberAw3h game as a cyber awareness mission system, not only a match-3 game.
- `[x]` Add game learning contract with behavior areas and telemetry events.
- `[x]` Persist normalized game telemetry rows for queryable evidence.
- `[x]` Connect game risk signals into adaptive risk scoring and admin analytics.
- `[x]` Isolate Phaser into a lazy game runtime chunk with explicit bundle budgets.
- `[x]` Add quiz-linked assist mode: stages compute `relatedQuizPassed` against the learner's passed quiz attempts and baseline results by topic, and missions run with extra time, an extra life, and a free hint until the related topic is passed. The game stays fully open (no hard gate); the mission briefing shows a non-blocking nudge toward the baseline check and related training quiz instead.
- `[ ]` Known limitation: topic matching for assist mode is exact-string only. Of 84 distinct game stage topics in current seed data, only ~15 have any matching quiz/baseline content, so the other ~69 (mostly advanced/niche topics) can never satisfy `relatedQuizPassed` and always run in Easier Mode. Not addressed yet.
- `[~]` Build scalable worlds/stages/objectives/difficulty/rewards/unlock rules.
- `[~]` Improve mobile gameplay layout, touch controls, HUD sizing, orientation behavior, and weaker-phone performance.
- `[ ]` Add CyberAw3h leaderboards for organization-wide, department, cohort, and friend/peer comparison while protecting privacy and avoiding shame-based ranking.
- `[ ]` Add anti-cheat/session integrity controls: impossible score checks, replay prevention, XP farming controls, completion rate limits, and suspicious gameplay audit signals.
- `[ ]` Polish game visuals, animations, sounds, stage intros, completion screens, failure recovery, rewards, and "why this matters" learning explanations.
- `[ ]` Add a visual-clue terminology puzzle mode inspired by the 4 Pics 1 Word learning pattern, where users infer cybersecurity terms from scenario images, icons, or clues without copying the original game.
- `[ ]` Expand game modes beyond current missions after the learning contract remains stable.

## Admin and Platform UX

- `[x]` Redesign navigation into a calmer enterprise sidebar pattern.
- `[x]` Move theme switching into settings instead of random dashboard/header controls.
- `[x]` Improve admin analytics with adaptive risk, department risk, reports, sessions, notifications, and game intelligence.
- `[x]` Give admin and platform areas the same real 404 page as the app area instead of a generic "not available" placeholder for unknown routes.
- `[x]` Fix dashboard layout bugs: single-panel `content-grid` sections (e.g. Personalized Insights) were only filling one of two grid columns, leaving half the row blank; centered and clamped insight-card text so uneven title wraps no longer misalign the row.
- `[~]` Continue polishing People, Reports, Campaign Builder, Notifications Center, and Simulation Campaign Builder.
- `[ ]` Add richer admin analytics patterns: saved filters, executive summary reports, benchmark comparison, risk trends, top-clicked templates, failure-type radar charts, and campaign coverage views.
- `[ ]` Review every admin workflow for empty states, loading states, error states, responsive behavior, and dead buttons before final release.

## Public Website and Login UX

- `[x]` Reduce demo language and position CyberAw3h as a real SaaS product.
- `[x]` Add enterprise-style landing navigation and footer patterns inspired by mature cybersecurity SaaS products while preserving CyberAw3h identity.
- `[x]` Keep login user-facing and role-neutral.
- `[~]` Continue improving landing page content depth, navigation panels, conversion paths, and mobile presentation.

## Production Readiness

- `[x]` Add pagination for heavier admin/audit/session/notification-style endpoints.
- `[x]` Add scale-focused database indexes.
- `[x]` Add production health/readiness checks.
- `[x]` Harden Vite/esbuild audit warning with a safe Vite upgrade.
- `[x]` Remove or reduce "demo" language across the product.
- `[x]` Add a JSON `notFound` middleware ahead of the API error handler so unmatched `/api/*` routes return a controlled 404 payload instead of Express's default HTML 404 page.
- `[~]` Redis-backed rate limits and lockouts exist but need production deployment validation.
- `[~]` Session revocation UI exists and needs enterprise QA.
- `[ ]` Add Azure deployment architecture and environment setup.
- `[ ]` Configure production secrets, HTTPS, domains, database backups, monitoring, logging, and alerting.
- `[ ]` Add audit export sink and long-term retention strategy.
- `[ ]` Run large-load/performance testing after game flows and import flows are stable.

## Deployment Direction

- `[x]` Primary target: Azure-based deployment, aligned with available student credits during development. Live on Azure Container Apps as of the 2026-07-07 deploy fixes (Nginx proxy repair, PWA no longer intercepting `/api`).
- `[x]` Decide final Azure services for frontend hosting, backend API hosting, PostgreSQL, Redis, storage, monitoring, and secrets — documented in `docs/production-deployment-checklist.md` section 3 (Container Apps, PostgreSQL Flexible Server, Managed Redis, ACR, Key Vault, Azure Monitor/Log Analytics/App Insights). Monitoring/alerting wiring itself is not yet confirmed live — see `docs/known-limitations.md`.
- `[x]` Add deployment runbook with rollback and environment promotion steps: `docs/deployment-runbook.md`.

## Final Release Review

- `[ ]` Review every checklist item above.
- `[ ]` Run full local and staging validation gates.
- `[ ]` Test learner, tenant admin, and platform owner journeys end to end.
- `[ ]` Test CSV import with realistic institution data.
- `[ ]` Test Microsoft Entra ID SSO and password-reset re-authentication behavior.
- `[ ]` Test mobile learner flows on a real phone.
- `[ ]` Confirm no dead buttons, broken pages, shallow empty states, or exposed internal role terminology remain.
