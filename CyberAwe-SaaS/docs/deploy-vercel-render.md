# Deploying to Vercel + Render + Neon (free-tier alternative to Azure)

This is a separate, additive deployment path. It does not touch the Azure
Container Apps setup, `.github/workflows/main.yml` (at the repository root), or `docker-compose.yml`.
`main` now *is* the reconciled codebase -- this repo's newer work merged
with the line that's actually been deployed to Azure before -- pushed to
`https://github.com/THANDULULO/New-project-4` (the `backup` remote).
Connect Render and Vercel to that repo, `main` branch.

## Email: Brevo, not SMTP

The merged codebase sends email through the Brevo transactional API
(`EMAIL_DELIVERY=brevo`, `BREVO_API_KEY`), not Gmail SMTP -- that's what the
already-proven Azure deployment used, and it avoids cloud providers blocking
outbound SMTP from their IP ranges. Sign up at brevo.com (free tier), create
an API key under SMTP & API → API Keys, and verify a sender address/domain
under Senders & IP before sending.

## 1. Database — Neon

1. Sign up at neon.tech (free tier).
2. Create a project, e.g. `cyberaw3h`.
3. Copy the connection string it gives you (starts `postgresql://...`,
   includes `?sslmode=require`). This is your `DATABASE_URL`.

## 2. Redis — Upstash

Production mode requires `AUTH_THROTTLE_STORE=redis` (enforced by
`backend/src/config/env.ts`), so this step isn't optional.

1. Sign up at upstash.com (free tier).
2. Create a Redis database.
3. Copy the `redis://` (or `rediss://`) connection string. This is your
   `REDIS_URL`.

## 3. Backend — Render

1. Sign up at render.com, connect your GitHub account, and give it access to
   `THANDULULO/New-project-4`.
2. New → Blueprint → point it at that repo, `main` branch, and set
   **Blueprint Path** to `CyberAwe-SaaS/render.yaml` (the app lives in the
   `CyberAwe-SaaS/` folder, not at the repo root). If a later change to
   `render.yaml` isn't picked up by the existing service, update the
   matching field under the service's Settings instead.
3. Render will prompt you for the env vars marked `sync: false` in
   `render.yaml`. Fill in:
   - `DATABASE_URL` → the Neon connection string from step 1
   - `MIGRATION_DATABASE_URL` → the same address with `-pooler` removed from the host name (a direct
     connection, used only for migrations; a pooled one can fail with Prisma error P1002)
   - `REDIS_URL` → the Upstash connection string from step 2
   - `JWT_SECRET` → generate one, at least 32 characters:
     `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
   - `FIELD_ENCRYPTION_KEY` → generate exactly 64 hex characters:
     `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
   - Never commit either value. Changing `JWT_SECRET` signs everyone out;
     changing `FIELD_ENCRYPTION_KEY` makes anything already encrypted with
     the old key (such as stored SSO client secrets) unreadable.
   - `BREVO_API_KEY`, `EMAIL_FROM` → your Brevo API key and verified sender
     address from the Email section above
4. Deploy. The service name is set to `cyberaw3h-backend`, so it should come
   up at `https://cyberaw3h-backend.onrender.com` — confirm this matches
   what Render actually assigned. If it picked a different name (already
   taken), note the real URL — you'll need it in step 4 below.
5. Once live, check `https://cyberaw3h-backend.onrender.com/health` returns
   `{"status":"ok"}`.
6. Free tier spins the service down after ~15 minutes idle. The first request
   after that will be slow (cold start, ~30-60s) while it wakes back up —
   expected, not a bug.

## 4. Frontend — Vercel

1. Sign up at vercel.com, connect GitHub, import `THANDULULO/New-project-4`.
2. Set **Root Directory** to `CyberAwe-SaaS/frontend`. Make sure the repo's
   default branch on GitHub is `main`, or Vercel will build a stale
   `master` branch.
3. Framework preset: Vite. Build command `npm run build`, output `dist`
   (Vercel should auto-detect both).
4. Deploy on the `main` branch.
5. Confirm the assigned URL. If it's not `https://cyberaw3h.vercel.app`,
   update:
   - `frontend/vercel.json` — no change needed here (it only points *at* the
     backend, not itself)
   - Render's `FRONTEND_URL` and `MICROSOFT_REDIRECT_URI` env vars to match
     the real Vercel URL, then redeploy the backend
6. If the Render backend URL from step 3.4 differs from
   `cyberaw3h-backend.onrender.com`, update the `destination` in
   `frontend/vercel.json` to match, commit, and redeploy the frontend.

## 5. Seed the database

Render's blueprint sets `SEED_DATABASE=false` so it doesn't reseed on every
deploy. For the first deploy only, temporarily set `SEED_DATABASE=true` in
Render's dashboard, trigger a redeploy, then set it back to `false`. Migrations
run automatically every deploy either way (`RUN_MIGRATIONS=true`).

## 6. Smoke test

Visit the Vercel URL, log in with the seeded accounts (same credentials as
local/Azure), and confirm login, dashboard load, and navigation all work.
If login succeeds but you get logged out on refresh, the `vercel.json`
rewrite isn't matching — double check the backend URL in it is correct.

## 7. After the first deploy

**Client IP addresses (`TRUST_PROXY_HOPS`).** Traffic reaches the API through Vercel, Cloudflare and
Render's own proxy. With the default of `0` the API sees the loopback address `::1` for every visitor:
all users then share one rate-limit bucket (20 logins and 60 session refreshes per minute for the whole
site) and the audit trail shows `::1` as everyone's IP. Set `TRUST_PROXY_HOPS=3` on Render, redeploy,
sign in, and check **Admin -> Sessions**. If it shows your real public IP you are done; if it shows a
Vercel or Cloudflare address, raise the value by one; if it still shows `::1`, lower it.
Requests that reach Render directly (not through Vercel) can spoof their address at this setting, which
is an accepted trade-off for a pilot.

**Microsoft sign-in.** In the Microsoft Entra app registration add the redirect URI
`https://<your-vercel-host>/api/auth/sso/microsoft/callback` (the Vercel host, not the Render one:
the login cookie is `SameSite=Strict`, so the callback must arrive through the Vercel proxy). Then set
`MICROSOFT_SSO_CLIENT_ID`, `MICROSOFT_SSO_CLIENT_SECRET` and `MICROSOFT_REDIRECT_URI` on Render.
The client ID and secret must be set together or not at all. If the Vercel host ever changes, update
the redirect URI in both places and `FRONTEND_URL`.

**Demo data.** `npx tsx prisma/seed-demo-activity.ts` (run from `backend/` with `DATABASE_URL` set)
adds about 30 fictional learners with ten weeks of activity to the `ump` workspace, so dashboards are
not empty. They use `@ump-demo.example` addresses with email switched off, so nothing is ever sent to
them. Re-running is safe. `--remove` deletes them and all of their activity.

**Monitoring and backups.** See `backup-and-restore.md`. For uptime, point a monitor at
`/health` (cheap, no database) every 5 minutes. Use `/api/health/ready` only every 30 minutes or so:
it queries the database, and a probe every few minutes would keep Neon's compute awake around the
clock and could use up its free monthly compute allowance.
