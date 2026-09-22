# CyberAw3h Known Limitations and Deferred Scope Register

Last updated: 2026-07-21
Owner: CyberAw3h project team
Audience: lecturer/reviewers, prospective tenants, future maintainers
Scope: a single, honest, consolidated list of what CyberAw3h does not yet do, pulled together from `docs/implementation-checklist.md`, `docs/product-viability-readiness-checklist.md`, `docs/security-architecture.md`, and `docs/data-protection-note.md` so a reviewer does not have to cross-reference four documents to get the full picture. This register is a summary — the source documents remain authoritative for status tracking; update them first, then reflect the change here.

Status key: `NOT IMPLEMENTED` (agreed scope, not built), `PARTIAL` (built but needs hardening/validation), `DEFERRED` (explicitly out of scope for this release), `EXTERNAL DEPENDENCY` (blocked on something outside the codebase, e.g. an Azure resource).

## Identity and Access

| Limitation | Status | Detail |
| --- | --- | --- |
| Microsoft Entra ID / OIDC sign-in | EXTERNAL DEPENDENCY | Code path exists (discovery, redirect, callback, token exchange) but has not been validated against a real Azure App Registration. Imported Entra-backed users cannot sign in until this is validated — see `docs/pilot-production-workflow.md`. |
| Re-authentication on Microsoft-side session invalidation | NOT IMPLEMENTED | Password reset, revocation, or MFA change on the Microsoft side should force CyberAw3h sign-out; not built yet. |
| Short-lived tokens tied to live Microsoft identity status | NOT IMPLEMENTED | Depends on the above. |
| Invitation/one-time-password setup for non-SSO users | NOT IMPLEMENTED | |
| SCIM provisioning | DEFERRED | P2, explicitly deferred past this review. |
| Postgres row-level security / schema-per-tenant | NOT IMPLEMENTED | Isolation currently relies on application-layer `tenantId` scoping plus database write-time triggers, not native RLS. See `docs/data-protection-note.md` section 2. |

## Data Protection / Legal Compliance (GDPR/POPIA)

| Limitation | Status | Detail |
| --- | --- | --- |
| Privacy notice | NOT IMPLEMENTED (legal, not engineering) | A factually-accurate draft exists at `docs/privacy-policy-draft.md` with explicit `[LEGAL DECISION NEEDED]` markers, but it has not been reviewed or approved by legal counsel and must not be published or represented as a real policy until it is. |
| Documented lawful basis for processing | NOT IMPLEMENTED (legal) | No consent-capture mechanism exists, and no lawful basis (contract/legitimate interest/consent) has been formally chosen and documented. |
| Controller/processor relationship with tenants | NOT IMPLEMENTED (legal) | Assumed tenant-as-controller, CyberAw3h-as-processor in the draft policy, but no Data Processing Agreement exists per tenant yet. |
| Right to erasure | CLOSED 2026-07-21 | `POST /api/users/:userId/erase` — anonymizes name/email/external identity, deactivates, revokes sessions. Live-verified end-to-end through the actual admin UI, not just the API. See `docs/data-protection-note.md` section 5. |
| Right of access / data portability | CLOSED 2026-07-21 | `GET /api/users/me/export` — self-service JSON export of profile, risk, learning, and notification data. Live-verified through the actual Profile page UI. |
| Data retention schedule | NOT IMPLEMENTED | Erasure is now a working manual action, but there's still no automated *scheduled* purge job and no legally-decided retention period to enforce. |
| Sub-processor list / cross-border transfer assessment | NOT IMPLEMENTED (legal) | Azure is the only known sub-processor; no formal list or transfer-mechanism assessment exists. |

## Game Learning System

| Limitation | Status | Detail |
| --- | --- | --- |
| Topic matching for quiz-assist mode is exact-string only | NOT IMPLEMENTED | Of 84 distinct game stage topics in seed data, only ~15 have matching quiz/baseline content; the other ~69 always run in "Easier Mode" and can never satisfy `relatedQuizPassed`. Documented in `docs/implementation-checklist.md` Game Learning System section. |
| Scalable worlds/stages/objectives/difficulty/rewards | PARTIAL | |
| Mobile gameplay layout, touch controls, weaker-phone performance | PARTIAL | Not yet validated on a real phone (see Product Journey below). |
| Leaderboards (org/department/cohort/peer) | NOT IMPLEMENTED | Deliberately deferred with an explicit note to avoid shame-based ranking design. |
| Anti-cheat / session integrity beyond current impossible-session checks | NOT IMPLEMENTED | XP farming, replay prevention, completion rate limits not built. |
| Game visual/audio polish, stage intros, completion screens | NOT IMPLEMENTED | |
| Visual-clue terminology puzzle mode | NOT IMPLEMENTED | Future mode, not started. |

## Training, Content, and Notifications

| Limitation | Status | Detail |
| --- | --- | --- |
| CyberModStore visual upgrade (covers, featured content, faceted filters, previews) | NOT IMPLEMENTED | |
| Production email delivery (Brevo) | PARTIAL | Validated against a real Brevo account in the dev environment (live API key, real message ID, delivered to a real inbox). The production/pilot tenant's own Brevo account and verified sender domain still need to be provisioned and swapped in. |
| Notification SSE streaming | PARTIAL | |

## Admin and Platform UX

| Limitation | Status | Detail |
| --- | --- | --- |
| Richer admin analytics (saved filters, executive summaries, benchmarks, trend drilldowns) | NOT IMPLEMENTED | |
| Full empty/loading/error-state review across every admin workflow | NOT IMPLEMENTED | Not yet systematically reviewed page-by-page. |
| CyberModStore, People, Reports, Campaign Builder, Simulation Builder polish | PARTIAL | Functional, ongoing refinement. |

## Production Readiness and Deployment

| Limitation | Status | Detail |
| --- | --- | --- |
| Redis-backed rate limiting/lockout in production | CLOSED 2026-07-21 | Confirmed live: `GET /api/health/ready` against the deployed Azure environment returns `throttleStore: { status: "ok", mode: "redis" }`. See `docs/test-evidence-report.md` section 5. |
| `TRUST_PROXY_HOPS` matching real ingress chain | NOT VALIDATED | Needs confirmation against the actual Container Apps ingress hop count. |
| Backup/point-in-time restore drill | NOT VALIDATED | Azure-provided capability exists; no rehearsed restore recorded yet. See `docs/deployment-runbook.md` section 5. |
| Monitoring/alerting (Azure Monitor, Log Analytics, App Insights) | NOT VALIDATED | Named as target architecture, not confirmed wired up. |
| Blue/green or traffic-split releases | DEFERRED | Current releases replace the active revision directly; traffic splitting is "Enterprise production" phase per `docs/production-deployment-checklist.md`. |
| Automated post-deploy smoke test in CI | PARTIAL | CI checks `/api/health*` only; `npm run smoke:production` / `smoke:security` are documented but run manually, not wired into the deploy job. |
| Centralized audit export sink / SIEM integration | NOT IMPLEMENTED | |
| Data retention/deletion policy | NOT IMPLEMENTED | No automated retention or purge for tenant/behavioral/audit data. See `docs/data-protection-note.md` section 5. |
| Encryption-at-rest/KMS policy documentation | PARTIAL | Relies on Azure platform-level encryption; application-level field encryption exists for at least one sensitive field but full inventory is undocumented. |
| WAF / front-door hardening | DEFERRED | P2, past this review. |
| Formal disaster recovery drill | DEFERRED | P2, past this review; documented backup/restore procedure exists (Section above), drill does not. |
| Load/performance testing (imports, reports, analytics, game telemetry) | NOT IMPLEMENTED | |

## Product Journey Validation (not yet executed, not a code gap)

These are checklist items that require a live walkthrough rather than a code change — tracked here because "not yet validated" is a real limitation to disclose even though the underlying feature is built:

- Full browser walkthrough of platform owner, tenant admin, and learner journeys end-to-end.
- Mobile learner flow on a real phone.
- CSV import tested with realistic institution data end-to-end (valid rows, duplicates, invalid emails/roles, partial failure reporting).
- Production and security smoke tests run against a live seeded API.

## Deferred to After This Review (P2, by explicit decision)

- Billing/subscription management.
- SCIM provisioning (listed twice deliberately — also an identity gap above).
- Dedicated database or schema-per-tenant automation.
- Full external AI provider integration beyond reviewable local-rule draft generation.
- Advanced game modes beyond the current learning contract.

## Findings From the 2026-07-21 Performance/Architecture Audit and Mobile Pass

A full performance and architecture audit (backend + frontend) was run, and every finding was fixed and live-verified — not left as a report. See `docs/test-evidence-report.md` for the full before/after evidence, including bundle-size proof (AdminRoute chunk 183.7KB→58.25KB gzip, UserRoute 154.2KB→5.25KB gzip) and a direct two-completion test proving the game risk-score raw-SQL upsert works correctly on both its insert and update branches. Fixed: the audit hash-chain race condition (now serialized via a transaction-scoped advisory lock, verified with 19/19 consecutive events linking correctly), several N+1/O(n²) query patterns (analytics dashboard, weekly digest, bulk simulation campaign launch, CSV import), duplicated compliance query logic (extracted to `compliance.service.ts`), the People-list silent 100-user cap (was real data loss for any tenant over 100 users, not just a perf issue), and unmemoized per-render filters in the admin People/Departments views.

| Finding | Status | Detail |
| --- | --- | --- |
| Minor horizontal overflow on `/app/notifications` at 375px viewport width | UNRESOLVED, LOW PRIORITY | A 34-page mobile/tablet pass (phone 375×667, tablet 768×1024) across every learner and admin route found exactly one anomaly: `document.documentElement.scrollWidth` measures 384px vs a 375px viewport on the notifications page only, elsewhere clean. Investigated across four different diagnostic approaches; the shared `.mobile-bottom-nav` component was conclusively ruled out (identical markup/CSS on the clean dashboard page). Root cause not isolated to a specific element. Practical impact appears negligible — no visible scrollbar or clipped content in the actual screenshot, and 9px is below typical touch-scroll perception. Flagged honestly rather than claimed fixed; revisit if a real device report ever surfaces it as user-visible. |

## Findings From the 2026-07-21 Live Verification Pass

| Finding | Status | Detail |
| --- | --- | --- |
| `GET /api/campaigns/simulation-pushes` was permanently unreachable | CLOSED 2026-07-21 | Found live: this endpoint 404'd on every load of `/admin/campaigns` and `/admin/cybermodstore`, both locally and on the live Azure deployment (same code, not environment-specific). Root cause: `backend/src/modules/campaigns/campaigns.routes.ts` registered `GET /:campaignId` before `GET /simulation-pushes`, so Express's route matching swallowed every request to the static path as a lookup for a campaign literally named "simulation-pushes", which correctly-but-misleadingly returned its own 404. This broke the "Push history & click analytics" panel and Simulation Campaign Builder data for every tenant. Fixed by reordering the route registrations, committed, and deployed. **Confirmed live 2026-07-21**: an authenticated `GET /api/campaigns/simulation-pushes` against the production URL now returns `200 {"pushes":[]}` instead of `404`. Note: the deploy required pushing to the `archive` remote (`CyberAw3h-archive`) specifically — the documented `npm run push:safe` script only pushes to `backup`/`contributors`, neither of which triggers the live Azure deployment. See `docs/test-evidence-report.md` section 5 for full detail. |

## Findings From the 2026-07-15 Documentation Pass

Writing `docs/api-reference.md` required reading every route file against its mount point in `app.ts`, which surfaced two real issues not previously tracked anywhere:

| Finding | Status | Detail |
| --- | --- | --- |
| Communications module is unreachable dead code | NOT IMPLEMENTED (accidental) | `backend/src/modules/communications/communications.routes.ts` defines 3 endpoints (`/deliveries`, `/announce`, `/digest`) but `communicationsRouter` is never imported or `app.use()`'d in `app.ts`/`server.ts`. Functionally overlapping, reachable equivalents exist in `notifications.routes.ts`. Decide: wire it up, or delete the dead module. |
| Billing endpoints write no audit events | NOT IMPLEMENTED | No `writeAuditLog` calls anywhere in `billing.routes.ts`/`billing.service.ts`, so subscription/checkout/webhook actions aren't in `audit.security_events`, inconsistent with the audit coverage documented for other sensitive actions in `docs/security-architecture.md` section 3. Low priority while billing itself is deferred (P2), but should be fixed before billing ships for real. |
| Audit export doesn't audit itself | NOT IMPLEMENTED | `GET /api/audit/export` doesn't write an audit event for its own export action, while the analogous `GET /api/compliance/reports/:id/export` does (`COMPLIANCE_REPORT_EXPORTED`). Worth closing since "who exported the audit log" is itself a security-relevant fact. |
| `audit.service.ts` has zero unit-test coverage | NOT IMPLEMENTED | Surfaced building `docs/traceability-matrix.md`. NFR-AUD-001/002 (audit trail integrity, tamper-evident hash chain) are central platform claims with no automated regression test protecting them — a future refactor could silently break the hash chain. |
| No automated test proves cross-tenant data isolation | NOT IMPLEMENTED | FR-TEN-002 / NFR-PRI-001. Enforcement exists (database triggers + `requireAuth` tenant scoping) but is verified only by manual/live checks, not a regression test that actively tries to fetch another tenant's rows and expects a rejection. |
| CSV user import has no live validation-path step | CLOSED 2026-07-21 | FR-USR-003/004/005 are well unit-tested (6 tests in `users.service.test.ts`) and were now also verified live end-to-end (import → provision → assign → complete → evidence, all PASS) — see `docs/test-evidence-report.md` section 4. `docs/production-validation-path.md` should still be updated to add this as a named step so the next reviewer doesn't have to dig through the test evidence report to find it. |
| `npm run db:migrate` is interactive and hangs with no TTY | NOT IMPLEMENTED (process gap) | The documented local command runs `prisma migrate dev`, which prompts on schema drift and has no non-interactive fallback — it hung 10+ minutes with near-zero CPU when run from an automated context during the 2026-07-21 verification pass. Found and worked around by using `npx prisma migrate deploy` instead (already the documented production command). Worth switching the script or documenting the gotcha in the README. |

## How to Use This Register

- Before telling a prospective tenant or reviewer that a capability exists, check this table first.
- When a limitation is closed, remove its row here and update the source checklist (`docs/implementation-checklist.md` or `docs/product-viability-readiness-checklist.md`) in the same change — do not let this file drift from the source of truth.
- This register intentionally does not repeat implementation detail already covered in `docs/security-architecture.md` and `docs/data-protection-note.md` beyond what's needed to locate the gap; follow the cross-references for depth.
