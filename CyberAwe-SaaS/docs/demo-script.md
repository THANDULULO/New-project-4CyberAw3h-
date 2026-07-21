# CyberAw3h Final Demo Script

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: whoever is presenting the live demo (lecturer review, pilot client walkthrough)
Scope: the exact accounts, paths, and talking points for a live demo, what proof point each step is meant to land, and what to do if a step fails live. This script sequences and narrates `docs/production-validation-path.md`; that document remains the source of truth for pass/fail signals — this one adds presentation framing and a fallback plan.
Prerequisites: database seeded (`npm run db:seed --workspace backend`), app reachable at the demo URL, presenter has this script and the login credentials open in a second window/monitor.

## Before You Start

- Confirm which environment you're demoing against (local `http://localhost:5173`, or the deployed Azure frontend URL) and write it at the top of your notes — don't discover mid-demo that you're pointed at the wrong one.
- Run `npm run smoke:production` (and `smoke:security` if time allows) against that environment in the hour before the demo. If either fails, fix or fall back (see Fallback Plan) before presenting — do not discover a broken flow live.
- Have all four account rows below open in a password manager or notes file, not typed from memory.

## Accounts Used in This Script

| Persona | Workspace | Email | Password | Lands on |
| --- | --- | --- | --- | --- |
| Platform owner | `cyberaw3h` | `owner@cyberaw3h.com` | `CyberAw3hOwner!2026` | `/platform/tenants` |
| Institution admin (pilot) | `ump` | `admin@ump.ac.za` | `CyberAw3hAdmin!2026` | `/admin/analytics` |
| Learner (pilot) | `ump` | `student@ump.ac.za` | `CyberAw3hStudent!2026` | `/app/dashboard` |
| Clean-tenant admin (real-import story) | `aureon` | `security.admin@aureon.co.za` | `CyberAw3hAdmin!2026` | `/admin/analytics` |

Use the `ump` accounts to show a tenant with realistic history already in it. Use `aureon` specifically to prove the "starts at zero, built from real actions" story — see Act 3.

## Act 1 — Platform Story (2-3 min)

**Say:** "CyberAw3h isn't a single-institution tool. It's a multi-tenant SaaS platform — one platform, many organizations, each with its own data boundary."

1. Sign in as the platform owner.
2. Open `/platform/institutions`. **Point at:** UMP tenant with real user/department/campaign/module/audit counts.
3. Open `/platform/content-store`. **Point at:** published CyberModStore content that any tenant can extract from.
4. Open `/platform/audit`. **Point at:** platform-wide activity with event hashes — "every action is tamper-evident, not just logged."

**Proof point landed:** this is a real SaaS operator surface, not a single-tenant admin panel wearing a platform label.

## Act 2 — An Institution Running Its Own Program (3-4 min)

**Say:** "Now switch to how an individual organization — a university, a bank, a company — runs its own awareness program inside its own boundary."

1. Sign in as the UMP institution admin.
2. Open `/admin/cybermodstore` → extract a module if one isn't already in the tenant library.
3. Open `/admin/campaigns` → show (or create) a campaign assigned to learners.
4. Open `/admin/reports` → **point at:** completion, risk, and audit report packs.
5. Open `/admin/audit` → **point at:** admin actions generating audit events in real time.

**Proof point landed:** content → campaign → compliance evidence is one continuous workflow, not three disconnected screens.

## Act 3 — Real Data, Not Scripted Evidence (5-6 min)

**Say:** "Everything so far could be seeded demo data. This part isn't — we start from an empty tenant and build the evidence live."

This is the part the user asked to verify next; treat it as the centerpiece.

1. Sign in as the Aureon tenant admin (`security.admin@aureon.co.za` / `aureon`). **Point at:** zero users beyond the admin, zero campaigns, zero risk evidence — "this tenant starts at zero."
2. Open the People/import screen. Import `docs/templates/aureon-user-import-template.csv` (20 employees across Finance, HR, IT, Operations, Customer Support).
3. **Point at:** the import result summary — total rows, imported rows, failed rows (should be 0 failed on this known-good template).
4. Open Departments/People and show the imported users landed in the correct departments.
5. **Known constraint to state out loud, not hide:** this template provisions users as Microsoft Entra-backed (`authProvider=MICROSOFT_ENTRA`), which means they have no password and cannot log in via CyberAw3h's password screen until Entra SSO is live-validated (see `docs/known-limitations.md`). If the next step requires logging in as an imported user, provision one additional test learner manually with a password first (Admin → People → add user, non-SSO), and log in as that one instead of a CSV-imported row. Say plainly: "production institution users come in through Microsoft sign-in; this one test account uses a password so we can show the learner side live today."
6. Choose source-backed content, create a campaign, assign it to a department.
7. Sign in as the manually-provisioned test learner. Complete the assigned training and quiz.
8. Record a simulation action; play and complete one game mission.
9. Sign back in as the Aureon admin. Open `/admin` → **point at:** average risk, high-risk users, and recommended actions now populated from what you just did, not from seed data.
10. Open `/admin/reports` → export the human risk register.
11. Open `/admin/audit` → **point at:** assessment, quiz, game, simulation, and report-export events all visible, tied to the account you just used.

**Proof point landed:** "We no longer prove CyberAw3h with fake completed records. We imported real users, assigned real content, completed real work, and the dashboards are evidence of actual behavior." (framing lifted directly from `docs/pilot-production-workflow.md`)

## Act 4 — Learner Experience Depth (optional, if time allows, 2-3 min)

1. Sign in as `student@ump.ac.za` (has richer seeded history than a fresh Aureon learner).
2. `/app/dashboard` — adaptive recommendations, Cyber Chips, XP, personal risk.
3. `/app/threat-pulse` — reflects the learner's highest-risk topic.

**Proof point landed:** the learner side is a real personalized experience, not a generic LMS shell.

## Stop-Ship / Do-Not-Demo Checks

Run through `docs/production-validation-path.md` "Stop-Ship Checks" the day before. Do not proceed with a live demo if any of these are true:

- Login fails for any account in the table above.
- A learner account can open `/admin` or `/platform`.
- An institution admin can assign `PLATFORM_OWNER`.
- The adaptive feed shows no risk model after assessment/quiz/game/simulation evidence.
- Compliance report export fails.
- Audit log doesn't record the actions performed during rehearsal.

## Fallback Plan

- **If the live environment is down or flaky:** fall back to `http://localhost:5173` against a freshly seeded local database (`npm run db:seed --workspace backend`) run the night before. State plainly that this is a local run, not the deployed environment, if asked.
- **If the CSV import step fails live:** have a screen recording or screenshot set of a successful prior import run ready as backup, and continue the script narrating from the recording. Don't debug live in front of the audience — note it and move to Act 4.
- **If Entra SSO comes up as a question:** answer honestly from `docs/known-limitations.md` — the code path exists, real Azure App Registration validation is the next milestone, and the manually-provisioned test-learner pattern in Act 3 step 5 is the documented workaround until then. Do not imply SSO is live.
- **If a game mission or simulation glitches:** these are the newest/most volatile parts of the product. Have Act 4 ready as a substitute talking point and don't linger trying to force a broken interaction to work on stage.

## After the Demo

Record what actually happened (which act, which fallback if any was used, any bug hit live) as a dated entry in `docs/implementation-log.md` so the next rehearsal starts from real information instead of assumptions.
