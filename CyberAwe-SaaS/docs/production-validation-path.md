# CyberAw3h Production Validation Path

This is the release-validation path that must stay working before new feature work is considered production-ready.

## Local Start

1. Start PostgreSQL and Redis.

```powershell
docker compose up -d postgres redis
```

2. Apply migrations and seed the pilot workspace.

```powershell
npm run db:migrate
npm run db:seed --workspace backend
```

3. Start the app.

```powershell
npm run dev
```

Desktop URL: `http://localhost:5173`

Phone URL on the same Wi-Fi: `http://<laptop-ip>:5173`

Validation command:

```powershell
npm run smoke:production
```

## Pilot Accounts

| Persona | Institution ID | Email | Password | Expected Route |
| --- | --- | --- | --- | --- |
| CyberAw3h platform owner | `cyberaw3h` | `owner@cyberaw3h.com` | `CyberAw3hOwner!2026` | `/platform/tenants` |
| Institution admin | `ump` | `admin@ump.ac.za` | `CyberAw3hAdmin!2026` | `/admin/analytics` |
| Learner | `ump` | `student@ump.ac.za` | `CyberAw3hStudent!2026` | `/app/dashboard` |
| Adaptive learner personas | `ump` | `amina.nkosi@ump.ac.za`, `kabelo.mokoena@ump.ac.za`, `lerato.dlamini@ump.ac.za`, `sipho.maseko@ump.ac.za` | `CyberAw3hUser!2026` | `/app/dashboard` |

## Production Validation Path

### 1. Platform Owner

Goal: prove CyberAw3h is a SaaS operator platform, not a single-institution deployment.

1. Sign in as `owner@cyberaw3h.com`.
2. Open `/platform/institutions`.
3. Confirm the UMP pilot institution appears with users, departments, campaigns, modules, and audit counts.
4. Open `/platform/content-store`.
5. Confirm published CyberModStore content exists.
6. Open `/platform/audit`.
7. Confirm platform and tenant activity is visible with event hashes.

Pass signal: platform owner can see multi-tenant operations without learner/admin surfaces leaking into the platform route.

### 2. Institution Admin

Goal: prove an institution can operate its own awareness program.

1. Sign in as `admin@ump.ac.za`.
2. Open `/admin/cybermodstore`.
3. Extract a published module into the institution library if one is not already extracted.
4. Open `/admin/campaigns`.
5. Create or review an awareness campaign assigned to learners.
6. Open `/admin/reports`.
7. Confirm completion, risk, and audit report packs are available.
8. Open `/admin/audit`.
9. Confirm admin activity creates audit events.

Pass signal: the institution admin can move from content to campaign to compliance evidence.

### 3. Learner

Goal: prove the product has a real learner experience that generates adaptive evidence.

1. Sign in as `student@ump.ac.za`.
2. Open `/app/dashboard`.
3. Confirm adaptive recommendations, Cyber Chips, XP, and personal risk appear.
4. Open `/app/training`.
5. Complete assigned training and take the quiz.
6. Open `/app/simulations`.
7. Record at least one simulation action.
8. Open `/app/game`.
9. Start and complete a playable mission.
10. Open `/app/threat-pulse`.
11. Confirm the threat pulse reflects the highest-risk topic.

Pass signal: learner behavior changes the adaptive risk profile and feeds admin analytics.

### 4. Evidence Check

After the learner flow, return to the institution admin:

1. Open `/admin`.
2. Confirm average risk, high-risk users, readiness score, and recommended actions are populated.
3. Open `/admin/reports`.
4. Export the human risk register.
5. Open `/admin/audit`.
6. Confirm assessment, quiz, game, simulation, and report-export events are visible.

Pass signal: CyberAw3h can defend its recommendations with visible assessment, quiz, game, simulation, report, and audit evidence.

## Stop-Ship Checks

- Login fails for any pilot account.
- Normal learner can access `/admin` or `/platform`.
- Institution admin can assign `PLATFORM_OWNER`.
- Adaptive feed shows no risk model after assessment, quiz, game, or simulation evidence.
- Compliance report export fails.
- Audit log does not record important security or workflow events.
- Phone layout blocks the learner training, quiz, game, or dashboard path.
