# CyberAw3h Admin User Guide

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: tenant administrators (institution/organization admins)
Scope: how to operate a CyberAw3h tenant — users, departments, content, campaigns, reports, sessions, audit, and settings. Department managers have a scoped subset of this (their own department only); auditors have read/export-only access to reports and audit.
Prerequisites: a tenant admin account for your workspace (e.g. `admin@ump.ac.za` / workspace `ump` for the pilot tenant). Sign in at the workspace login screen with your workspace ID, then email/password or Microsoft sign-in where configured.

**Screenshot status:** this guide is written from the actual route map in the codebase (`frontend/src/pages/admin/AdminRoute.tsx`) and the validated workflow in `docs/production-validation-path.md` and `docs/pilot-production-workflow.md`. Screenshots are not yet embedded — they will be captured during the live deployment verification pass and added to each section below.

## Navigation Overview

After login you land on `/admin/analytics`. The admin sidebar exposes: Analytics, People, Departments, CyberModStore (content library, quiz drafts, AI drafts), Campaigns, Communications, Notifications, Reports, Audit, Sessions, Feedback, Settings, and Billing (where enabled). Only routes your role has permission for appear — a department manager, for example, sees a narrower set.

## 1. Analytics Dashboard (`/admin/analytics`)

Your landing page. Shows tenant-wide metrics: average risk, high-risk user count, readiness score, department risk breakdown, adaptive risk evidence, and recommended actions, plus a game-behavior intelligence panel (pass rate, average stars, telemetry events, risk deltas, department posture). Metric cards drill down for detail; the panel shows a last-updated timestamp.

**Known state:** on a freshly seeded/imported tenant with no learner activity yet, these panels are empty or zero — that's expected, not a bug. They populate as learners complete assessments, quizzes, simulations, and game missions (see the Learner Guide).

## 2. People (`/admin/users`)

Manage the tenant's user roster.

- **View/search users** — filter by department, role, status.
- **Create a user manually** — use this for a non-SSO test account (a password-backed account you control), since CSV-imported institutional users are Microsoft Entra-backed and have no password until Entra SSO is live-validated (see `docs/known-limitations.md`).
- **Import users via CSV** — upload a template like `docs/templates/ump-user-import-template.csv` or `docs/templates/aureon-user-import-template.csv`. The import screen reports total rows, imported rows, failed rows, and downloadable validation errors for duplicate users, invalid emails, invalid roles, or bad department mappings.
- **Bulk actions** — multi-select users to bulk-assign a department or bulk-deactivate.
- **Role assignment** — assign `TENANT_ADMIN`, `DEPARTMENT_MANAGER`, `CONTENT_AUTHOR`, `AUDITOR`, or `LEARNER`. You cannot assign `PLATFORM_OWNER` from this screen — that's blocked by design (see `docs/security-architecture.md` section 1).

**Walkthrough:** `docs/pilot-production-workflow.md` "Real pilot flow" — seed, import the CSV template, confirm departments/users landed correctly.

## 3. Departments (`/admin/departments`)

Create and manage departments (e.g. Finance, HR, IT, Operations, Customer Support for the Aureon pilot tenant). Departments are used for user grouping, department-manager scoping, campaign targeting, and department-level risk reporting.

## 4. CyberModStore — Content Library (`/admin/cybermodstore`, `/admin/cybermodstore/library`)

Browse platform-published training content, preview it, and **extract** it into your tenant's own library so you can assign it in a campaign. Extracted content preserves a link back to its platform source.

### Quiz Drafts (`/admin/cybermodstore/quiz`)

Create reviewable quiz drafts for content authors. Note: the *active* learner-facing quiz is still generated automatically from the assigned campaign module (title, topic, summary, risk tags), not from this draft tool, until the custom quiz-bank feature ships — see `docs/pilot-production-workflow.md` "Current quiz workflow".

### AI Drafts (`/admin/cybermodstore/ai`)

AI-assisted content/simulation drafts. These are always created in a draft/review state — an authorized human must review and publish before learners see them (see `docs/security-architecture.md` and the game/content review notes in `docs/implementation-checklist.md`).

## 5. Campaigns (`/admin/campaigns`)

Create a campaign from tenant content: pick the module, set the audience (department, role, category, or selected users depending on what's supported for that campaign type), and a due date. Each campaign row shows a per-campaign progress bar. Click into a campaign for the detail view.

**Walkthrough:** `docs/production-validation-path.md` "Institution Admin" steps 4-5.

## 6. Communications (`/admin/communications`)

Tenant-level messaging/announcement tools for pushing content or notices to your audience.

## 7. Notifications (`/admin/notifications`)

Tenant notification configuration — what triggers a notification (due dates, pushed content, simulations) and delivery behavior.

## 8. Reports (`/admin/reports`)

Sortable department coverage table with progress bars, plus exportable report packs (PDF/Excel/CSV where applicable) covering completion, risk, and compliance evidence. Every export writes an audit event.

**Walkthrough:** `docs/production-validation-path.md` "Evidence Check" — export the human risk register after a learner has generated real evidence.

## 9. Audit (`/admin/audit`)

Tenant-scoped view of `audit.security_events` — logins, permission denials, imports, role changes, content actions, learning-evidence submission, report exports, and more. Supports filtering by action, target type, actor, outcome, and date range. Backed by `GET /api/audit` and `GET /api/audit/export`. Events are append-only and hash-chained (tamper-evident) — see `docs/security-architecture.md` section 3.

## 10. Sessions (`/admin/sessions`)

View and revoke active user sessions for your tenant. Useful for forcing sign-out after an access change. This UI exists but is flagged as needing enterprise QA in `docs/product-viability-readiness-checklist.md`.

## 11. Feedback (`/admin/feedback`)

Review learner-submitted feedback.

## 12. Settings (`/admin/settings`)

Tenant branding (name, logo, colors) and configuration, including Microsoft Entra SSO configuration metadata where permitted.

## 13. Billing (`/admin/billing`)

Present in the route map but billing/subscription management itself is explicitly deferred scope (P2) per `docs/product-viability-readiness-checklist.md` — treat this as not-yet-functional for a live demo.

## Common Tasks — Quick Reference

| I want to... | Go to |
| --- | --- |
| Import a list of employees/students | People → Import CSV |
| Give one department manager visibility only into their team | People → assign `DEPARTMENT_MANAGER` role + department |
| Push a training module to everyone in Finance | CyberModStore → extract module → Campaigns → new campaign, audience = Finance department |
| Prove training reduced risk for compliance | Reports → export risk register, cross-check Audit for the underlying events |
| Force a compromised user's session to end | Sessions → find user → revoke |
| See why a request was denied | Audit → filter outcome = DENIED |

## Known Limitations Relevant to Admins

See `docs/known-limitations.md` for the full register. Most relevant here: CSV-imported users cannot password-login until Entra SSO is validated; several admin analytics/reporting enhancements (saved filters, benchmarks, executive summaries) are not built yet; empty/loading/error states have not been systematically reviewed across every admin screen.
