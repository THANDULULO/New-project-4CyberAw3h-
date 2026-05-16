# CyberAw3h System Design

## Architecture Decision

CyberAw3h starts as a modular monolith with clear SaaS boundaries. This is simpler to build and deploy than microservices while still keeping modules separated enough to split later if usage grows.

## High-Level Components

- Frontend: React TypeScript app with separated public, user, tenant admin, and platform-owner areas.
- Game Client: Phaser 3 module embedded inside the React application for interactive cybersecurity awareness stages.
- Backend API: Express TypeScript API exposing tenant-aware REST endpoints.
- Database: PostgreSQL with shared tables and a mandatory `tenant_id` column on tenant-owned records.
- ORM: Prisma for schema management and type-safe database access.
- Reports: backend module responsible for PDF/Excel export workflows.
- Notifications: backend module for reminders and campaign notifications.
- AI Assistance: backend module that generates draft content tailoring, adaptive quiz drafts, and recommendations, requiring review before publishing.

## Multi-Tenant Model

Recommended first model: shared database, shared schema, tenant-scoped rows.

Each tenant-owned entity includes `tenant_id`. Middleware resolves tenant context from one or more of:

- authenticated user claims
- tenant slug in URL
- custom domain mapping
- institutional email domain

Future enterprise option: dedicated schema or dedicated database for selected high-compliance tenants.

Current implementation hardening:

- Authenticated requests derive tenant context from the verified user and database-backed role assignments, not from client-provided tenant headers.
- Tenant-owned service queries filter by `tenantId`.
- Department-manager access is scoped to the manager's assigned department.
- Database triggers reject cross-tenant relationships at write time.
- Security/audit events are stored in a separate `audit.security_events` schema.

See `docs/security-architecture.md` for the current permission matrix, audit model, and enterprise isolation tiers.

## Authentication

Initial approach:

- email/password authentication
- JWT access tokens
- refresh token table
- tenant-aware login
- password hashing with bcrypt/argon2

Extension points:

- SAML for institutions
- OIDC for Microsoft Entra ID or Google Workspace
- SCIM for automated user provisioning

## Authorization

Authorization is enforced using explicit permissions derived from tenant-scoped roles.

Suggested roles:

- `PLATFORM_OWNER`
- `TENANT_ADMIN`
- `DEPARTMENT_MANAGER`
- `CONTENT_AUTHOR`
- `LEARNER`
- `AUDITOR`

Permission checks include role, tenant ownership, action, data type, and department scope where applicable.

Institutional categories are stored separately from RBAC roles. Categories such as student, lecturer, administrative staff, IT staff, management, executive, and external auditor personalize dashboards, cyber scenarios, adaptive content, and reports. They do not grant permissions by themselves.

## Route Model

CyberAw3h uses role-aware route groups:

- `/`: public CyberAw3h landing page.
- `/login`: tenant-aware institutional sign-in.
- `/app`: authenticated user experience for students, lecturers, staff, and managers completing awareness activities.
- `/admin`: tenant admin console for provisioning, content, campaigns, analytics, reports, and tenant settings.
- `/platform`: CyberAw3h platform-owner console for tenant and master content management.

Initial user routes:

- `/app/dashboard`
- `/app/training`
- `/app/game`
- `/app/profile`
- `/app/simulations`
- `/app/faq-feedback`
- `/app/settings`

Initial tenant admin routes:

- `/admin/users`
- `/admin/departments`
- `/admin/cybermodstore`
- `/admin/campaigns`
- `/admin/analytics`
- `/admin/reports`
- `/admin/settings`

Initial platform routes:

- `/platform/tenants`
- `/platform/content-store`
- `/platform/audit`

Navigation must be generated from authenticated permissions so normal users do not see admin or platform routes.

## Core Backend Modules

- `auth`: login, token issuing, session/refresh token management.
- `tenants`: tenant settings, branding, domain mapping.
- `users`: users, departments, roles, institutional categories, provisioning, and imports.
- `content`: CyberModStore, tenant content, extracted modules, quizlets, AI tailoring drafts.
- `campaigns`: mandatory training assignments and completion tracking.
- `phishing`: simulation templates, sends, clicks, reports.
- `game`: Cyber Chips, stage attempts, XP, stars, boosters, badges, and game-derived risk events.
- `analytics`: dashboard metrics, risk scoring, recommendations.
- `audit`: immutable security event stream, query API, and CSV export.
- `compliance`: evidence packs, PDF/Excel/CSV report exports.
- `feedback`: FAQ entries, support requests, content feedback, and topic suggestions.
- `settings`: personal preferences, notification preferences, theme, accessibility, and tenant settings.

## Frontend Areas

- Public landing page
- Login and tenant discovery
- User dashboard for institutional members
- Assigned training, simulations, CyberAw3h game, profile, FAQ/feedback, and personal settings
- Tenant admin dashboard
- User import/provisioning and department management
- CyberModStore browsing, extraction, AI tailoring, and assignment
- Campaign builder
- Phishing simulation workspace
- Reports and compliance center
- Tenant branding/settings
- Platform-owner tenant and master content management

## CyberModStore and AI Workflow

The CyberModStore is the platform content library. Platform owners and content authors publish reviewed cybersecurity awareness modules, quizzes, simulation templates, and game-linked learning materials.

CyberAw3h platform admins own the master CyberModStore. Tenant admins browse and extract from it, but they do not directly edit the master store.

Master store content can be informed by reviewed external cybersecurity sources such as OWASP, CISA, NIST, Microsoft Security, Google security advisories, vendor threat reports, and institution-specific policies. Source metadata should be stored with each module so reviewers can defend where content came from.

Tenant admin workflow:

1. Browse and filter CyberModStore content by topic, risk level, audience category, duration, and content type.
2. Preview module outcomes, quiz questions, and recommended assignments.
3. Extract a module into the tenant library.
4. Tailor the extracted module manually or request an AI-assisted draft using tenant-specific instructions.
5. Review, edit, and approve the draft.
6. Assign the approved module to departments, roles, institutional categories, or selected users.

AI-generated content remains in draft or review status until an authorized human approves it.

## CyberAw3h Game Integration

The Phaser 3 game is an engagement and measurement layer, not a separate toy. It records behavior signals that feed risk scoring and adaptive recommendations.

Cyber Chips are the life/energy system. A failed stage consumes a chip, chips regenerate over time, and tenant admins may configure visibility and rewards. Game sessions store level, topic, outcome, stars, XP earned, mistakes, boosters used, completion time, and generated risk signals.

## Security Baseline

- Use HTTPS in production.
- Validate input at API boundaries.
- Enforce tenant isolation in services and database queries.
- Add security headers and CORS restrictions.
- Store secrets outside source control.
- Log sensitive admin, learner-evidence, export, and denied-access events to the append-only audit event stream.
- Avoid storing generated AI content as published content until reviewed.
- Protect admin and platform routes on both frontend routing and backend authorization checks.
- Treat user import files as sensitive data and validate them before processing.

## Deployment Shape

Local development:

- Vite frontend on port `5173`
- Express API on port `4000`
- PostgreSQL on port `5432`

Production:

- Static frontend behind CDN or app hosting
- Containerized API
- Managed PostgreSQL
- Background worker for reports, notifications, phishing delivery, and AI jobs
