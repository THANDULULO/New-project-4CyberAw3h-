# CyberAw3h SaaS

CyberAw3h is a multi-tenant SaaS platform for adaptive cybersecurity awareness training. Organizations subscribe as tenants and manage branding, users, departments, content, campaigns, phishing simulations, analytics, reports, compliance tracking, and notifications.

UMP can be configured as a pilot tenant, but the platform, UI, API, and documentation remain product-branded as CyberAw3h.

## Recommended Stack

- Frontend: React + TypeScript + Vite
- Backend: Node.js + Express + TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Authentication: tenant-aware email/password first, with SSO/SAML/OIDC extension points
- Authorization: explicit permissions derived from tenant-scoped roles
- Reports: PDF and Excel export service module
- Deployment target: containerized frontend, backend, and PostgreSQL services

## Project Structure

```text
CyberAwe-SaaS/
  docs/
    SRS.md
    system-design.md
    database-design.md
    security-architecture.md
    product-viability-readiness-checklist.md
  frontend/
  backend/
  database/
  README.md
```

## Getting Started

Prerequisites:

- Node.js `20.19+` or `22.12+`
- npm `10+`
- Docker Desktop

Open this folder in VS Code:

```powershell
code "C:\Users\Thandululo\Documents\New project 4\CyberAwe-SaaS"
```

Install dependencies after Node.js is available:

```powershell
npm install
```

Start PostgreSQL and Redis locally with Docker:

```powershell
docker compose up -d
```

Redis is optional for local development unless `AUTH_THROTTLE_STORE=redis` is set, but it is included so staging and production-style auth throttling can be tested before deployment.

Create a local environment file:

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
```

Apply migrations and seed the pilot tenant:

```powershell
npm run db:migrate
npm run db:seed --workspace backend
```

Run frontend and backend together:

```powershell
npm run dev
```

Optional full container stack:

```powershell
docker compose --profile app up --build -d
docker compose exec backend npm run db:seed
```

The full container stack serves the app at `http://localhost:8080` and the API at `http://localhost:4000`. Database seeding is intentionally manual so staging and production-like environments do not reseed themselves on every container start.

## Development URLs

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`
- Health check: `http://localhost:4000/health`
- Readiness check: `http://localhost:4000/api/health/ready`
- Full Docker frontend: `http://localhost:8080`

## Production Safety

Track agreed product and engineering work in `docs/implementation-checklist.md`. Use `docs/product-viability-readiness-checklist.md` as the final product readiness and documentation gate before review or release. Before final release, review both checklists against the running system so no agreed feature, security requirement, documentation requirement, or production-readiness task is lost in conversation history.

Before deployment, run the full local gate:

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
```

Validate production configuration with real deployment values:

```powershell
$env:NODE_ENV="production"
$env:AUTH_THROTTLE_STORE="redis"
$env:DATABASE_URL="postgresql://..."
$env:FRONTEND_URL="https://your-production-frontend-host"
$env:JWT_SECRET="use-a-long-random-secret-at-least-32-characters"
$env:REDIS_URL="redis://..."
npm run config:check
```

GitHub Actions runs the same quality gate on `main`, including a production-mode backend readiness check and smoke validation against PostgreSQL and Redis. See `docs/production-deployment-checklist.md` for the release checklist.

Run the security route permission smoke after the API is running:

```powershell
npm run smoke:security
```

## Local Pilot Login

After running migrations and seeds, use:

- Workspace ID: `ump`
- Email: `admin@ump.ac.za`
- Password: `CyberAw3hAdmin!2026`

Additional seeded accounts:

- Learner: `ump` / `student@ump.ac.za` / `CyberAw3hStudent!2026`
- Tenant admin: `ump` / `admin@ump.ac.za` / `CyberAw3hAdmin!2026`
- Platform owner: `cyberaw3h` / `owner@cyberaw3h.com` / `CyberAw3hOwner!2026`

## First Implementation Milestones

1. Tenant onboarding and branding settings
2. Authentication with tenant resolution
3. RBAC for platform, tenant admin, department manager, learner, and auditor roles
4. User and department management
5. Baseline assessment and risk scoring
6. Content library and campaign assignment
7. Analytics dashboard and exportable reports

## Current Functional Slice

- Tenant-aware login with JWT plus database-backed user/role revalidation on protected requests.
- Explicit permission middleware for protected API routes.
- Tenant admin dashboard metrics.
- Tenant-scoped users and departments APIs.
- Baseline assessment submission with topic risk scoring.
- Append-only audit events in `audit.security_events`.
- Database triggers that reject cross-tenant relationship defects.

## Architecture Choices Made

- Use a modular monolith first, then split services only when scale or team ownership requires it.
- Use PostgreSQL shared-schema tenancy with strict `tenant_id` scoping, database guardrails, and a documented path to schema-per-tenant or database-per-tenant isolation.
- Keep UMP as seeded pilot data, not as the product identity.
- Build the UI as a PWA-ready React app.
- Keep AI-generated content in draft/review states until an authorized human publishes it.
