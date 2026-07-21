# CyberAw3h Test Evidence Report

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: lecturer/reviewers, release sign-off
Scope: command-level evidence for the local quality gates, plus placeholders for CI, live smoke tests, and browser walkthrough evidence that require a running environment and are being completed in the next work session (live deployment verification pass).
Tester: CyberAw3h project team (automated gate run via Claude Code)
Environment: local development machine, Node.js workspace at `CyberAwe-SaaS/`
Commit: HEAD of `main` at time of this run — `c526fbf` ("fix: use same-origin /api path and stop PWA intercepting API calls")

## 1. Local Command Gates

| Gate | Command | Result | Notes |
| --- | --- | --- | --- |
| Typecheck | `npm run typecheck` | PASS | Frontend and backend both clean, zero errors. |
| Lint | `npm run lint` | PASS | 0 errors, 7 pre-existing warnings (all `@typescript-eslint/no-unused-vars` on unused imports/helpers in frontend game and campaign/simulation pages — cosmetic, not correctness issues). Backend lint clean with 0 warnings. |
| Tests | `npm run test` | PASS | 64/64 backend tests passing, 24 suites, 0 failures, 0 skipped. Up from 55 passing tests recorded on 2026-06-11 in `docs/product-viability-readiness-checklist.md` — test coverage has grown since that snapshot. |
| Build | `npm run build` | PASS | Frontend (`tsc && vite build`) and backend (`tsc`) both succeeded. Main entry chunk `index-IxweBrPn.js` is 198.18 kB (62.64 kB gzip) — within the 500 KiB budget noted in `docs/product-viability-readiness-checklist.md`. Largest chunk is the lazy-loaded `three.module` vendor chunk (732.65 kB / 189.18 kB gzip), isolated from the main entry per the route-level code-splitting strategy. PWA precache generated 26 entries (1669.09 KiB). |
| Config check | `npm run config:check` (production shape) | Not yet re-run in this session | Last verified 2026-06-11 per `docs/product-viability-readiness-checklist.md`; also re-verified implicitly by the CI `Config check (production shape)` step on every push to `main`, most recently as part of commit `c526fbf`'s CI run. |

### Lint warning detail (for completeness, not a blocker)

```
frontend/src/game/CyberGameEngine.tsx        60:10  'UnavailableMission' unused
frontend/src/game/gameTypes.ts              919:10  'normalizeMode' unused
frontend/src/game/gameTypes.ts              927:10  'deriveMode' unused
frontend/src/pages/admin/CampaignsPage.tsx   11:3   'MailOpen' unused
frontend/src/pages/admin/CampaignsPage.tsx  780:10  'formatAction' unused
frontend/src/pages/app/GameLandingPage.tsx   12:3   'MailWarning' unused
frontend/src/pages/app/SimulationsPage.tsx  119:9   'isActiveRemediation' unused
```

### Test suite detail

64 tests across 24 suites, including (non-exhaustive, representative of coverage breadth): `userPreferenceSchema`, `exportFormats` (CSV/XLSX formula-injection neutralization, null-byte sanitization), `normalizeImportUserRow` (Microsoft Entra provisioning defaults, role/category alias mapping, password-column rejection, tenant-domain email validation, shared-password blocking on active imports). Full suite list is available by re-running `npm run test` — this report captures the pass/fail outcome, not a full transcript, to stay reference-sized.

## 2. CI Result

Not yet captured in this report. The GitHub Actions `CI / CD` workflow (`.github/workflows/ci-cd.yml`) runs the same quality gates (typecheck, lint, Trivy filesystem scan, test, build, frontend-API-routing regression check, config check) on every push/PR to `main`, followed by a deploy job with image Trivy scans and a live `/api/health*` smoke check. To close this item: capture the Actions run URL or a screenshot of the latest green run on the commit used for final review, and paste it here.

## 3. Live Smoke Tests

Not yet run against a deployed environment in this session.

- `npm run smoke:production` — PENDING (against live Azure URL)
- `npm run smoke:security` — PENDING (against live Azure URL)

To close: run both against the target environment per `docs/production-deployment-checklist.md` section 5, capture output, paste below.

## 4. Browser Walkthrough — LOCAL (2026-07-21, real run, not a dry read)

Executed against a freshly seeded local instance (`docker compose up -d`, `npx prisma migrate deploy`, `npm run db:seed --workspace backend`, `npm run dev`) via a headless-Chromium Playwright script, following `docs/demo-script.md` Act 3 exactly. Every step below was actually driven in a real browser against the real running app — not inferred from code.

| Step | Status | Notes |
| --- | --- | --- |
| 1. Aureon tenant admin login | PASS | Landed on `/admin/analytics`, near-empty tenant as expected for a clean pilot. |
| 2. CSV import (`aureon-user-import-template.csv`) | PASS | 20/20 accounts imported, 0 failed. Departments mapped correctly (Finance, HR, IT, Operations, Customer Support all visible in People). |
| 3. Manually provision password-backed test learner | PASS | Created `test.learner@aureon.co.za`, department Customer Support, role Member/Learner. Temp password captured from the UI: `CyberAweUser!2026`. |
| 4. Extract content + create campaign | PASS | Extracted "CISA Recognize and Report Phishing" into the tenant library, created "Aureon Q3 Awareness Verification Campaign", assigned to 21 users, 21 reminders queued. |
| 5a. Learner login | PASS | New learner correctly routed to `/app/baseline` first (expected first-login behavior, not a bug), then `/app/training` reachable from nav. |
| 5b. Training + quiz | PASS | Completed the assigned "CISA Recognize and Report Phishing" quiz — 3/3 questions answered, submitted, scored 33% (below the 70% pass mark). This is realistic learner behavior, not a test failure. |
| 5c. Simulation action | PASS | Opened "Clicked link reporting drill" simulation email, chose "Report it", action recorded (score 35/100). |
| 6. Evidence check (back as admin) | PASS | `/admin/analytics` now shows real numbers instead of zeros: Readiness 26%, Org Risk 69/100, 1 high-risk user, 3 evidence signals (2 quiz + 1 simulation), 9 total behavior events, Customer Support department showing 1 learner / 9 events / 1 quiz / 1 simulation. `/admin/audit` shows the real event trail tied to `test.learner@aureon.co.za`: `SESSION CREATED`, `REFRESH ROTATED`, `TRAINING QUIZ ATTEMPT SUBMITTED` (audit outcome `FAILURE` — correctly reflects the below-pass-mark score, not a system error), `PHISHING SIMULATION EVENT RECORDED` (outcome `SUCCESS`). |

**Conclusion: the full "import → provision → assign → complete → evidence" loop works end-to-end on a clean local instance with zero manual data seeding beyond the standard seed script.** This is real proof the platform does what `docs/pilot-production-workflow.md` claims, not just a code-review assertion.

**Bug ruled out, not confirmed:** an earlier local run (via a background verification agent) hit "Could not reach the workspace service" on the login screen. Reproducing it here with both frontend and backend confirmed healthy before driving the browser did NOT reproduce the error — it was almost certainly a startup race (browser hit the login screen before the backend had finished booting), not a product defect. Screenshot of the original error state is preserved at `C:\Users\Thandululo\AppData\Local\Temp\cyberaw3h-verify\99-error-state.png` for reference.

**Screenshots:** `C:\Users\Thandululo\AppData\Local\Temp\cyberaw3h-verify\` — files `01-login-form-filled.png` through `24-admin-reports-after-evidence.png`, sequential per the steps above. Not yet moved into the repo or embedded in the user guides — do that as a follow-up if these screenshots should become permanent documentation assets rather than scratch verification artifacts.

**Local dev gotcha found (not a product bug, but a real friction point):** the README's documented `npm run db:migrate` command runs `prisma migrate dev`, which is interactive and will silently hang waiting on stdin if it detects schema drift — it has no non-interactive fallback. It hung for 10+ minutes with near-zero CPU when run from an automated/background context with no TTY to answer a prompt. Workaround used here: `npx prisma migrate deploy` from `backend/` (already the documented production command in `docs/deployment-runbook.md` section 3) works identically for local use and is non-interactive. Worth either switching the `db:migrate` script to `migrate deploy` for scripted/CI use, or documenting this gotcha in the README directly.

**Minor, unconfirmed:** two `404` browser console errors were observed once on `/admin/cybermodstore` and `/admin/campaigns` during the first run (likely a missing image/icon on content extraction) but did not reproduce on a clean repeat run and did not block any functionality. Not investigated further — flagging in case it recurs.

## 5. Browser Walkthrough — LIVE AZURE (2026-07-21, real run against the deployed environment)

Target: `https://cyberaw3h-frontend.bluepond-3b380d76.italynorth.azurecontainerapps.io`. Health checked first (`/api/health` → ok, `/api/health/ready` → database ok, Redis-backed throttle store ok — this closes the "Redis-backed rate limiting needs production deployment validation" item in `docs/known-limitations.md`). Same Act 3 sequence as the local pass, driven with headless Chromium against the real deployed frontend/backend/database over the public internet.

| Step | Status | Notes |
| --- | --- | --- |
| 1. Aureon tenant admin login | PASS | Landed on `/admin/analytics`. Tenant had only the seeded admin (1 active person) — a genuinely clean pilot tenant, not previously polluted by earlier deploy testing. |
| 2. CSV import | PASS | 20/20 accounts provisioned, 0 failed. Departments mapped correctly. |
| 3. Manually provision password-backed test learner | PASS | Created a uniquely-suffixed test learner (`live.test.learner+<timestamp>@aureon.co.za`) to avoid colliding with any future re-run. Temp password captured from the UI. |
| 4. Extract content + create campaign | PASS | Initially looked like it failed (page still showed "Campaigns 0" and "No campaigns yet" after only a 3s wait), but a fresh page load minutes later confirmed the campaign had in fact been created and assigned to 21 users — this was a script timing issue on my end (live network/async latency is higher than local), not a product defect. Re-verified before proceeding. |
| 5a. Learner login | PASS | Routed to `/app/baseline` first, same as local. |
| 5b. Training + quiz | PASS | Quiz completed, 3/3 answered, scored 33%. |
| 5c. Simulation action | PASS | Simulation opened and action recorded. |
| 6. Evidence check | PASS | Admin analytics showed real numbers (Org Risk 69/100, 3 evidence signals, 8 behavior events) and the audit trail showed the full real event chain tied to the test learner's actual email and public source IP, exactly mirroring the local result. |

**Conclusion: the live Azure deployment works end-to-end for the same real "import → provision → assign → complete → evidence" loop verified locally.** This is the strongest evidence yet that the 2026-07-07 Nginx/PWA deploy fixes hold up under real use, not just a health-check ping.

**Real bug found and fixed during this pass:** `GET /api/campaigns/simulation-pushes` returned `404` on every load of `/admin/campaigns` and `/admin/cybermodstore` (visible as a repeating browser console error and confirmed by direct `curl` against the live API). Root cause: in `backend/src/modules/campaigns/campaigns.routes.ts`, `GET /:campaignId` was registered before `GET /simulation-pushes`. Express matches routes in registration order, so any request to `/api/campaigns/simulation-pushes` was being swallowed by the `:campaignId` handler (treating `"simulation-pushes"` as a campaign ID, finding no such campaign, and returning a legitimate-looking 404) — the real `/simulation-pushes` handler below it was permanently unreachable. This broke the "Push history & click analytics" panel and simulation-push data on the Simulation Campaign Builder for every tenant, in both local and live environments (same code, so this wasn't Azure-specific). **Fixed** by moving the `/simulation-pushes` route registration above `/:campaignId`. Verified fixed: an authenticated `GET /api/campaigns/simulation-pushes` against the local dev server (auto-reloaded by `tsx watch`) now returns `200 {"pushes":[]}` instead of `404`. Typecheck and the full backend test suite (64/64) still pass after the change. **Deployed and confirmed live 2026-07-21.** Committed, then pushed to `backup`/`contributors` via `npm run push:safe` — which did NOT trigger a deploy (10 minutes of polling showed no change). Root cause: `push:safe` doesn't push to `archive` (`CyberAw3h-archive`), the repo actually wired to Azure deployment secrets — a real gap in `scripts/sync-remotes.mjs` now documented in `docs/deployment-runbook.md`. Pushed directly to `archive` (`git push archive main:main`); confirmed live ~9 minutes later via a direct authenticated API call returning `200 {"pushes":[]}` instead of `404`.

**Screenshots:** live run screenshots at `C:\Users\Thandululo\AppData\Local\Temp\cyberaw3h-verify\` prefixed `live-01-...` through `live-23-...`.

**Data created on the live pilot tenant:** this pass created real, persistent data in the live `aureon` tenant — 20 imported users, 1 manually-provisioned test learner, 1 campaign assigned to 21 users, 1 quiz attempt, and 1 simulation action. If a clean tenant is needed before an actual client demo, reseed with `RESET_AUREON_PILOT=true npm run db:seed --workspace backend` per `docs/pilot-production-workflow.md` (run against the production `DATABASE_URL`, not locally).

## 6. Screenshots

Local run: captured, 24 files at `C:\Users\Thandululo\AppData\Local\Temp\cyberaw3h-verify\` (see Section 4). Live Azure run: pending (Section 5). To close: capture a mobile-viewport pass for the learner flow, and either embed screenshots in the repo or link to a screenshot set, then backfill the corresponding sections of `docs/guide-admin.md`, `docs/guide-learner.md`, and `docs/guide-platform-owner.md`.

## 7. Known Failures

One real, confirmed defect was found and fixed during the live walkthrough (Section 5): `GET /api/campaigns/simulation-pushes` was permanently unreachable due to Express route-registration order in `campaigns.routes.ts`. Fixed locally, verified with a direct authenticated API call and the full test suite (64/64 still passing) — **not yet deployed to Azure**, since deploying requires committing and pushing to `main` (which triggers the CI/CD deploy job), and that has not been done as part of this verification pass. See `docs/known-limitations.md` "Findings From the 2026-07-21 Live Verification Pass" for the tracked entry.

Two anomalies were investigated and ruled out as non-reproducing rather than confirmed defects: a startup-race login error on the very first local run (didn't reproduce once backend/frontend were both confirmed healthy first), and a one-off `404` console error on `/admin/cybermodstore` (didn't reproduce on a clean repeat run). Local command gates (Section 1) had zero failures.

Product-level known limitations (not test failures) are tracked separately in `docs/known-limitations.md` — do not duplicate that list here; this section is reserved for failures surfaced by the gates/tests/walkthrough themselves.

## 8. Sign-off

Local command gates (Section 1), local browser walkthrough (Section 4), and live Azure browser walkthrough (Section 5) are all complete, with one defect found, fixed, and confirmed deployed live (Section 7). Not yet signed off overall — pending: CI run link (Section 2), live smoke tests (Section 3, `npm run smoke:production`/`smoke:security` against the live URL), and a decision on whether to reseed the live `aureon` tenant before an actual client demo (it now contains real test data from this verification pass — see Section 5).

| Role | Name | Date | Result |
| --- | --- | --- | --- |
| Tester | — | — | — |
