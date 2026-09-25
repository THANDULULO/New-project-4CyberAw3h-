# CyberAw3h Deployment Runbook

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: deployment reviewers, future maintainers, on-call operator during a release
Scope: how to deploy, verify, roll back, and restore the Azure Container Apps environment. This runbook operationalizes the architecture and environment variables already defined in `docs/production-deployment-checklist.md`; read that document first for the "why", this one for the exact "how".
Non-goals: this does not cover local development setup (`README.md`) or the release-readiness sign-off gate (`docs/product-viability-readiness-checklist.md`).

## 1. Environment Topology

| Resource | Purpose |
| --- | --- |
| Azure Container Registry (ACR) | Stores versioned `cyberaw3h-backend` and `cyberaw3h-frontend` images, tagged by both git SHA and `latest`. |
| Azure Container Apps — backend | Runs the Express API. Ingress terminates HTTPS and proxies to the container's `API_PORT`. |
| Azure Container Apps — frontend | Serves the built React app behind Nginx, which reverse-proxies same-origin `/api/*` requests to the backend Container App. |
| Azure Database for PostgreSQL Flexible Server | Primary database. Migrations run via Prisma. |
| Azure Managed Redis | Backs `AUTH_THROTTLE_STORE=redis` for rate limiting, lockouts, and session revocation. |
| Azure Key Vault / GitHub Actions secrets | Holds `DATABASE_URL`, `JWT_SECRET`, `REDIS_URL`, `AZURE_CREDENTIALS`, `ACR_NAME`, `BACKEND_APP_NAME`, `FRONTEND_APP_NAME`, `AZURE_RESOURCE_GROUP`, `FIELD_ENCRYPTION_KEY`. |

Deploys are driven entirely by `.github/workflows/main.yml` (at the repository root) on push to `main`. There is no manual `az` deploy path documented separately — if you need to deploy manually, mirror the steps in that workflow exactly so you don't skip the frontend/backend URL alignment or the post-deploy smoke check.

**Correction found 2026-07-21, important:** the documented `npm run push:safe` script (`scripts/sync-remotes.mjs`) only pushes to the `backup` and `contributors` remotes — it does **not** push to `archive` (`CyberAw3h-archive`), which is the repo actually wired to the Azure deployment secrets and triggers real production deploys. All three remotes carry the identical `.github/workflows/main.yml` (at the repository root), so a push to `backup`/`contributors` alone silently does not deploy anything, with no error to indicate that. Confirmed by direct reproduction: a route fix pushed via `push:safe` did not appear on the live URL after 10 minutes of polling; pushing the same commits directly to `archive` (`git push archive main:main`) deployed within ~9 minutes and was confirmed live via a direct API call. **Until `sync-remotes.mjs` is updated to also push `archive`, always push there explicitly for any change that needs to reach production**, and treat `push:safe` as backup/collaborator-sync only, not as a deploy trigger.

## 2. Standard Release (via CI/CD)

1. Confirm `main` is the branch you intend to ship and `git log -1` shows the expected commit.
2. Push to `main` (or merge a PR into it). GitHub Actions runs automatically:
   - **Quality gates**: `npm ci`, typecheck, lint, Trivy filesystem scan (deps/secrets/misconfig, fails on CRITICAL/HIGH), `npm run test`, `npm run build`, a frontend-bundle check that fails the build if it finds a raw `azurecontainerapps.io/api` URL baked into `frontend/dist/assets` or `/api` referenced in `frontend/dist/sw.js` (this is the regression guard for the same-origin `/api` + PWA fix landed 2026-07-07), and `npm run config:check` in production shape.
   - **Build & Deploy** (only runs on push to `main` after quality gates pass): logs into Azure and ACR, builds and pushes backend/frontend images tagged with both `${{ github.sha }}` and `latest`, runs a Trivy image scan on both (fails on CRITICAL/HIGH), updates both Container Apps to the new SHA-tagged image, re-reads each app's FQDN and cross-wires `FRONTEND_URL`/`BACKEND_URL` env vars so they always point at each other's current ingress hostname, waits 40s, then curls `https://<backend-fqdn>/api/health/ready` and `https://<frontend-fqdn>/api/health` and fails the job if either doesn't return `"status":"ok"`.
3. Watch the Actions run to completion. A green run is the only supported release signal — do not treat a merged PR as deployed until the `deploy` job has finished.
4. After the run is green, run the manual verification pass in `docs/production-validation-path.md` against the live frontend URL before telling stakeholders the release is out.

## 3. Database Release Order (when a release includes a migration)

Run this before or as part of the CI/CD push, per `docs/production-deployment-checklist.md` section 5:

1. Back up the production database (see Section 5 below) — do this before any migration, not after.
2. `npm ci`
3. `npm run db:generate --workspace backend`
4. `npx prisma migrate deploy` (run from `backend/`, pointed at the production `DATABASE_URL`)
5. Confirm the backend boots with `NODE_ENV=production` and `GET /api/health/ready` returns `ok`.
6. `CYBERAW3H_API_BASE=https://<api-host>/api npm run smoke:production`
7. `CYBERAW3H_API_BASE=https://<api-host>/api npm run smoke:security`

Prisma migrations in this project are additive-by-default (see `backend/prisma/migrations/`); if a specific migration is destructive (column drop/rename), confirm that explicitly before running step 4 in production — it is not currently gated automatically.

## 4. Rollback

Container Apps keeps every previously deployed image tag in ACR (`$BACKEND_IMAGE:<git-sha>` / `$FRONTEND_IMAGE:<git-sha>`), so rollback is a redeploy of the last-known-good SHA, not a destructive operation.

1. Identify the last-known-good commit SHA (the most recent green `main` run before the bad one).
2. Roll back the backend:
   ```bash
   az containerapp update \
     --name <BACKEND_APP_NAME> \
     --resource-group <AZURE_RESOURCE_GROUP> \
     --image <ACR_NAME>.azurecr.io/cyberaw3h-backend:<good-sha>
   ```
3. Roll back the frontend the same way with `cyberaw3h-frontend:<good-sha>`.
4. Re-run the FQDN alignment step manually if either app's ingress hostname changed (it normally hasn't — Container Apps revisions keep the same FQDN):
   ```bash
   az containerapp update --name <BACKEND_APP_NAME> --resource-group <AZURE_RESOURCE_GROUP> \
     --set-env-vars "FRONTEND_URL=https://<frontend-fqdn>"
   az containerapp update --name <FRONTEND_APP_NAME> --resource-group <AZURE_RESOURCE_GROUP> \
     --set-env-vars "BACKEND_URL=https://<backend-fqdn>"
   ```
5. Re-run the health checks from Section 2 step 2 manually (`curl .../api/health/ready`, `curl .../api/health`).
6. If the bad release included a migration that is not backward-compatible with the rolled-back code, do not roll back the database automatically — assess whether the old code can run against the new schema first. Schema rollback is a restore-from-backup operation (Section 5), not a `prisma migrate` reverse.

## 5. Backup and Restore

Azure Database for PostgreSQL Flexible Server provides automated backups with point-in-time restore; this is the recommended baseline per `docs/production-deployment-checklist.md` section 3.

**Before a release that includes a migration:**
```bash
az postgres flexible-server backup list \
  --resource-group <AZURE_RESOURCE_GROUP> \
  --server-name <POSTGRES_SERVER_NAME>
```
Confirm a recent automated backup exists, or trigger an on-demand one if your tier supports it, before running `prisma migrate deploy`.

**To restore to a point in time** (creates a new server instance, does not overwrite the live one in place):
```bash
az postgres flexible-server restore \
  --resource-group <AZURE_RESOURCE_GROUP> \
  --name <RESTORED_SERVER_NAME> \
  --source-server <POSTGRES_SERVER_NAME> \
  --restore-time "<UTC-timestamp>"
```
After restoring, validate the restored instance's data before repointing `DATABASE_URL` at it — repointing production traffic is a deliberate cutover, not an automatic step of the restore command.

**Status:** backup/restore has not yet been rehearsed end-to-end against this project's actual Azure resources (tracked as open in `docs/product-viability-readiness-checklist.md` P0 §5 and the implementation checklist's Production Readiness section). Treat the commands above as the documented procedure, not as a validated-in-production claim, until a real restore drill has been run and its result recorded in `docs/implementation-log.md`.

## 6. Required Environment Variables

See `docs/production-deployment-checklist.md` section 2 for the full list and boot-time validation behavior (the backend refuses to start in production if `DATABASE_URL` is missing, `FRONTEND_URL` is not HTTPS, `JWT_SECRET` is weak/default, `AUTH_THROTTLE_STORE` isn't Redis-backed, or `AI_PROVIDER=external` lacks a strong key). As of the 2026-07-07 deploy fixes, also confirm on every deploy:

- `AI_PROVIDER=local-rules` is explicitly set (a prior incident deployed with the default unset, see commit `fb2b42b`).
- `SEED_DATABASE=false` is explicitly set on the Container App — seeding is a one-off Container App Job run (Section 7), not an app-startup behavior.
- `FIELD_ENCRYPTION_KEY` is set and quoted in any YAML that touches it, to avoid YAML integer coercion (see commit `34861b3`).

## 7. Database Seeding in Production/Staging

Seeding does not run automatically on container start. It runs as a one-off Azure Container App Job inside the same virtual network as the database, so the CI runner's IP does not need a firewall exception:

```bash
az containerapp job start \
  --name <SEED_JOB_NAME> \
  --resource-group <AZURE_RESOURCE_GROUP>
```

Use `--replica-retry-limit 0` when creating/updating the job definition (see commit `8140717`) so a failed seed doesn't silently retry against a partially-seeded database. Reference `docs/pilot-production-workflow.md` for what a fresh seed produces (clean `aureon` tenant with no evidence, `ump` pilot tenant, `cyberaw3h` platform owner) and the `RESET_AUREON_PILOT=true` / `SEED_LEGACY_DEMO_EVIDENCE=true` flags.

## 8. Known Gaps in This Runbook

- No rehearsed backup/restore drill yet (Section 5).
- No documented blue/green or traffic-splitting release strategy — current releases replace the single active revision directly. Container Apps supports revision-based traffic splitting; adopting it is deferred to "Enterprise production" per `docs/production-deployment-checklist.md` section 4.
- No automated post-deploy smoke test beyond the two `/api/health*` curls in CI; `npm run smoke:production` and `npm run smoke:security` are documented (Section 3) but not yet wired into the CI/CD deploy job itself — they must be run manually against the live URL after a release.
- Monitoring/alerting (Azure Monitor, Log Analytics, Application Insights) is named as the target in `docs/production-deployment-checklist.md` but not yet confirmed configured against the live resource group.
