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
```

The backend refuses to boot in production if the database URL is missing, the frontend URL is not HTTPS, the JWT secret is weak/default, or auth throttling is not backed by Redis.

## 3. Database Release Order

1. Back up the production database.
2. Run `npm ci`.
3. Run `npm run db:generate --workspace backend`.
4. Run `npx prisma migrate deploy` from `backend/`.
5. Start the backend with `NODE_ENV=production`.
6. Check `GET /api/health/ready`.
7. Run `CYBERAW3H_API_BASE=https://your-api-host/api npm run smoke:production`.
8. Run `CYBERAW3H_API_BASE=https://your-api-host/api npm run smoke:security`.

## 4. Remote Sync Discipline

Use `npm run push:safe` after commits. It updates the private backup remote first, then mirrors the contributor remote only when the collaborator branch has not moved independently.
