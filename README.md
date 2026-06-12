# CyberAw3h SaaS

CyberAw3h is a multi-tenant SaaS platform for adaptive cybersecurity awareness training. Organizations subscribe as tenants and manage branding, users, departments, content, campaigns, phishing simulations, analytics, reports, compliance tracking, and notifications.

UMP can be configured as a pilot tenant, but the platform, UI, API, and documentation remain product-branded as CyberAw3h.

The main application lives in [`CyberAwe-SaaS`](CyberAwe-SaaS/).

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
  frontend/
  backend/
  database/
  README.md
```

## Documentation

- [`CyberAwe-SaaS/README.md`](CyberAwe-SaaS/README.md)
- [`CyberAwe-SaaS/docs/SRS.md`](CyberAwe-SaaS/docs/SRS.md)
- [`CyberAwe-SaaS/docs/system-design.md`](CyberAwe-SaaS/docs/system-design.md)
- [`CyberAwe-SaaS/docs/database-design.md`](CyberAwe-SaaS/docs/database-design.md)
- [`CyberAwe-SaaS/docs/security-architecture.md`](CyberAwe-SaaS/docs/security-architecture.md)

## Getting Started

Prerequisites:

- Node.js `20.19+` or `22.12+`
- npm `10+`
- Docker Desktop

Open this repository in VS Code:

```powershell
code "C:\Users\user\Desktop\CyberAw3h\CyberAw3h"
```

Install dependencies after Node.js is available:

```powershell
cd CyberAwe-SaaS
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

## Quick Docker Start

```powershell
cd CyberAwe-SaaS
docker compose --profile app up -d --build
```

## Local Gmail Email Notifications

CyberAw3h can send real local notification emails through Gmail SMTP while development email delivery is enabled. This is useful for testing quiz due reminders, content assignment changes, simulation reminders, and platform content updates without waiting for production email infrastructure.

Add these values to `.env` or `backend\.env`:

```powershell
EMAIL_DELIVERY=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER="your-gmail-address@gmail.com"
SMTP_PASSWORD="your-google-app-password"
EMAIL_FROM="your-gmail-address@gmail.com"
```

Use a Google app password rather than your normal Gmail password. Google documents Gmail SMTP as `smtp.gmail.com` with TLS on port `587` or SSL on port `465`.

When testing with real Gmail locally, redirect every outgoing user email to one developer inbox:

```powershell
EMAIL_DEV_RECIPIENT_OVERRIDE="your-gmail-address@gmail.com"
```

With this set, CyberAw3h still personalizes the greeting and content for the registered user, but Gmail sends the message to the override inbox. Subjects are prefixed with `[DEV REDIRECT]` and the body shows the original intended recipient.

Local SMTP sends are capped to protect your Gmail account:

```powershell
EMAIL_LOCAL_MAX_RECIPIENTS=3
```

The app still creates in-app notifications for the full audience, but only the first 3 eligible email recipients are sent through SMTP while not in production. Set this to `0` when you want no real local Gmail sends.

Send a real test email:

```powershell
npm run email:test --workspace backend -- recipient@example.com
```

Tenant admins can also manage outbound communication from `Admin > Announcements`. Announcements create in-app notifications and send email when `EMAIL_DELIVERY=smtp` is configured. Audiences include all active users, a department, a role, campaign assignees, or overdue learners in a campaign.

The Communication Center includes:

- Compose: targeted announcement form with a live email preview before sending.
- Templates: reusable patterns for quiz reminders, new content, simulations, and policy/content updates.
- Weekly Digest: per-user summary emails for open training, upcoming due items, simulations, and quiz activity.
- Delivery: sent/failed SMTP logs, unique recipient counts, and recent failure rate.

## Local Email Catcher

For safe development testing without sending real email, use the included Mailpit service:

```powershell
docker compose up -d mailpit
```

Configure `.env` or `backend\.env`:

```powershell
EMAIL_DELIVERY=smtp
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER="dev@cyberaw3h.local"
SMTP_PASSWORD="local-mailpit-password"
EMAIL_FROM="dev@cyberaw3h.local"
```

Start the app and open the Mailpit inbox:

```powershell
npm run dev
```

Mailpit inbox: `http://localhost:8025`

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

## CI/CD

GitLab CI is configured in [`.gitlab-ci.yml`](.gitlab-ci.yml). The pipeline runs application verification plus GitLab SAST and Secret Detection checks.

GitHub Actions runs the same quality gate on `main`, including a production-mode backend readiness check and smoke validation against PostgreSQL and Redis.

## Production Safety

Track agreed product and engineering work in `docs/implementation-checklist.md`. Before final release, review that living checklist against the running system so no agreed feature, security requirement, or production-readiness task is lost in conversation history.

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

See `docs/production-deployment-checklist.md` for the release checklist.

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
