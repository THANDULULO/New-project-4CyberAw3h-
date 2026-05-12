# CyberAw3h SaaS

CyberAw3h is a multi-tenant SaaS platform for adaptive cybersecurity awareness training. Organizations subscribe as tenants and manage branding, users, departments, content, campaigns, phishing simulations, analytics, reports, compliance tracking, and notifications.

UMP can be configured as a pilot tenant, but the platform, UI, API, and documentation remain product-branded as CyberAw3h.

## Recommended Stack

- Frontend: React + TypeScript + Vite
- Backend: Node.js + Express + TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Authentication: tenant-aware email/password first, with SSO/SAML/OIDC extension points
- Authorization: role-based access control scoped by tenant
- Reports: PDF and Excel export service module
- Deployment target: containerized frontend, backend, and PostgreSQL services

## Project Structure

```text
CyberAwe-SaaS/
  docs/
    SRS.md
    system-design.md
    database-design.md
  frontend/
  backend/
  database/
  README.md
```

## Getting Started

Open this folder in VS Code:

```powershell
code "C:\Users\Thandululo\Documents\New project 4\CyberAwe-SaaS"
```

Install dependencies after Node.js is available:

```powershell
npm.cmd install
```

Start PostgreSQL locally with Docker:

```powershell
docker compose up -d
```

Create a local environment file:

```powershell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
```

Apply the database schema and demo tenant data:

```powershell
npm.cmd run setup:local
```

Prisma migrations in `backend/prisma/migrations` are the active database migration
path. Files under `database/migrations` are legacy/reference SQL snapshots unless
they are explicitly promoted into Prisma migrations.

Run frontend and backend together:

```powershell
npm.cmd run dev
```

Run backend tests:

```powershell
npm.cmd run test
```

## Development URLs

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4001`
- Health check: `http://localhost:4001/health`

## Local Pilot Login

After running migrations and seeds, use:

- Tenant slug: `ump`
- Email: `admin@ump.example.edu`
- Password: `CyberAw3hAdmin!2026`

Additional seeded demo accounts:

- Tenant slug: `ump`
- Learner: `student1@ump.example.edu` / `CyberAw3hUser!2026`
- Department manager: `manager@ump.example.edu` / `CyberAw3hManager!2026`
- Content author: `it.support@ump.example.edu` / `CyberAw3hAuthor!2026`
- Platform owner: `owner@cyberaw3h.example` / `CyberAw3hOwner!2026`

## First Implementation Milestones

1. Tenant onboarding and branding settings
2. Authentication with tenant resolution
3. RBAC for platform, tenant admin, department manager, learner, and auditor roles
4. User and department management
5. Baseline assessment and risk scoring
6. Content library and campaign assignment
7. Analytics dashboard and exportable reports

## Current Functional Slice

- Tenant-aware login with JWT claims.
- RBAC middleware for protected API routes.
- Tenant admin dashboard metrics.
- Tenant-scoped users and departments APIs.
- Baseline assessment submission with topic risk scoring.
- Seeded demo learners, risk scores, and active training campaign.
- Tenant admin campaign dashboard backed by the API.
- Adaptive learner feed that turns risk scores, game outcomes, campaigns, and simulations into next actions.
- Threat Pulse page that maps contextual threat topics to training priorities.
- Game and phishing events that update behavioral risk signals.
- AI-assisted content tailoring drafts that stay in human review.
- CSV campaign-completion evidence export for compliance reports.
- Login rate limiting and refresh-token cookie foundation.

## Product Differentiators

- Game-first awareness: Cyber Chips, XP, stage outcomes, and mistakes are treated as real risk signals.
- Adaptive remediation: risk scores drive learner recommendations, modules, simulations, and game focus.
- Tenant-aware content tailoring: admins can create AI-assisted drafts from CyberModStore modules for review.
- Audit-ready evidence: reports summarize completion, risk exceptions, campaigns, and assessment activity.

## Integration Notes

- Threat intelligence currently uses a local provider-shaped service in `backend/src/modules/threats`.
- AI tailoring currently uses a local provider-shaped service in `backend/src/modules/content/aiTailoring.service.ts`.
- These seams are ready for real external providers once API keys, data-source policy, and review workflow rules are defined.

## Architecture Choices Made

- Use a modular monolith first, then split services only when scale or team ownership requires it.
- Use PostgreSQL shared-schema tenancy with strict `tenant_id` scoping.
- Keep UMP as seeded pilot data, not as the product identity.
- Build the UI as a PWA-ready React app.
- Keep AI-generated content in draft/review states until an authorized human publishes it.
