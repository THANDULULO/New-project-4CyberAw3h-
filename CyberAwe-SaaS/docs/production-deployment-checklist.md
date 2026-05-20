# Production Deployment Checklist

This is the minimum release gate before CyberAw3h should be treated as production-ready for a tenant.

## 1. CI Must Pass

Every push and pull request to `main` runs GitHub Actions:

- `npm run typecheck`
- `npm run lint`
- `npm run test`
- `npm run build`
- `npm run config:check` with `NODE_ENV=production`
- Prisma migration deploy plus seed against PostgreSQL
- API readiness check
- `npm run smoke:production`
- `npm run smoke:security`

Do not deploy from a commit with a failing CI run.

## 2. Required Production Environment

Set these values in the deployment platform, not in source control:

```text
NODE_ENV=production
API_PORT=4000
DATABASE_URL=postgresql://...
FRONTEND_URL=https://your-production-frontend-host
JWT_SECRET=<long random secret, at least 32 characters>
AUTH_THROTTLE_STORE=redis
REDIS_URL=redis://... or rediss://...
ACCESS_TOKEN_TTL_SECONDS=900
REFRESH_TOKEN_TTL_DAYS=30
REQUEST_BODY_LIMIT=100kb
TRUST_PROXY_HOPS=1
AI_PROVIDER=local-rules
# Only when AI_PROVIDER=external:
# AI_PROVIDER_API_KEY=<server-side provider key, at least 32 characters>
```

The backend refuses to boot in production if the database URL is missing, the frontend URL is not HTTPS, the JWT secret is weak/default, auth throttling is not backed by Redis, or `AI_PROVIDER=external` is configured without a strong server-side provider key.

## 3. Recommended Cloud Architecture

Use Microsoft Azure for the first production pilot. The strongest fit for CyberAw3h is:

- Azure Container Apps for the containerized backend and frontend, with HTTPS ingress, managed revisions, secrets, logs, and autoscaling.
- Azure Database for PostgreSQL Flexible Server for the primary relational database, with backups, point-in-time restore, TLS, private networking, and production compute tiers.
- Azure Managed Redis for auth throttling, lockouts, session revocation support, notification queues, and low-latency application state.
- Azure Container Registry for versioned application images.
- Azure Key Vault for secrets and rotation.
- Azure Monitor, Log Analytics, and Application Insights for health, logs, traces, and alerts.

Preferred region for the UMP pilot is `South Africa North` when every required service SKU is available for the selected tier. If a required SKU is unavailable, use the closest compliant Azure region and document the data-residency tradeoff before launch.

Do not start with AKS unless there is a clear Kubernetes operations requirement. Container Apps gives the team autoscaling, revision traffic splitting, secrets, HTTPS ingress, and lower operational load while the product is still hardening.

## 4. Deployment Phases

1. Staging: one Azure Container Apps environment, one PostgreSQL Flexible Server instance, one Managed Redis instance, and one public HTTPS frontend URL.
2. Pilot production: separate production resource group, private networking for database/cache where possible, Key Vault-backed secrets, daily backups, alerting, and production smoke checks after each release.
3. Enterprise production: blue/green releases, WAF/front-door layer, custom domain, centralized audit export sink, uptime alerts, disaster recovery runbook, and scheduled restore drills.

## 5. Database Release Order

1. Back up the production database.
2. Run `npm ci`.
3. Run `npm run db:generate --workspace backend`.
4. Run `npx prisma migrate deploy` from `backend/`.
5. Start the backend with `NODE_ENV=production`.
6. Check `GET /api/health/ready`.
7. Run `CYBERAW3H_API_BASE=https://your-api-host/api npm run smoke:production`.
8. Run `CYBERAW3H_API_BASE=https://your-api-host/api npm run smoke:security`.

## 6. Remote Sync Discipline

Use `npm run push:safe` after commits. It updates the private backup remote first, then mirrors the contributor remote only when the collaborator branch has not moved independently.
