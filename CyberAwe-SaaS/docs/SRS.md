# CyberAw3h Software Requirements Specification

## 1. Purpose

CyberAw3h is a multi-tenant SaaS platform that helps organizations measure, improve, and report cybersecurity awareness through adaptive learning, assessments, phishing simulations, compliance tracking, and gamified engagement.

## 2. Product Scope

CyberAw3h serves multiple tenant organizations from a shared platform. Each tenant can configure branding, institutional login, users, departments, content, campaigns, phishing simulations, reports, compliance rules, and notifications.

UMP may be used as an initial pilot tenant, but CyberAw3h remains the product brand.

## 3. User Roles and Institutional Categories

- Platform Owner: manages SaaS-wide settings, subscriptions, tenants, and platform content.
- Tenant Admin: manages one tenant's branding, users, departments, campaigns, reports, and compliance.
- Department Manager: views department users, assigns training, and monitors progress.
- Content Author: creates and reviews awareness modules, quizlets, and campaign materials.
- Learner: completes assessments, training, quizzes, simulations, and gamified awareness missions. A learner can be a student, lecturer, employee, manager, or other institutional member.
- Auditor: views compliance evidence, reports, and audit logs.

CyberAw3h separates system permissions from institutional identity. System roles control access rights, while institutional categories personalize dashboards, scenarios, analytics, and recommendations.

Initial institutional categories:

- Student
- Lecturer
- Administrative Staff
- IT Staff
- Management
- Executive
- External Auditor

## 4. Functional Requirements

### Multi-Tenant SaaS

- The system shall isolate tenant data by `tenant_id`.
- The system shall support tenant-specific branding, domains, login settings, and content availability.
- The system shall support future subscription and billing metadata.

### Authentication and Provisioning

- The system shall support tenant-aware login.
- The system shall support manually provisioned users.
- Tenant admins shall be able to import users from CSV or spreadsheet files.
- Imported users shall be assigned departments, institutional categories, and one or more CyberAw3h roles.
- Users shall not self-register for tenant accounts; they shall authenticate using provisioned credentials, invite links, or future institutional SSO.
- The system shall support future SCIM, SAML, and OIDC provisioning.
- The system shall enforce role-based access control.
- The system shall enforce explicit action permissions derived from roles.
- The system shall scope department manager access to assigned departments.
- The system shall prevent tenant users from assigning platform-owner privileges.

### User and Department Management

- Tenant admins shall create, update, deactivate, and assign users.
- Tenant admins shall create departments and assign users to departments.
- Department managers shall view progress for assigned departments.

### Content and Adaptive Training

- Platform owners and content authors shall manage the CyberModStore, a curated platform content library.
- Tenant admins shall browse, preview, extract, tailor, and assign CyberModStore content to their institution.
- Extracted content shall become tenant-owned content while preserving its source metadata.
- Tenant admins shall create tenant-specific content.
- The system shall support AI-assisted content tailoring with human review before publishing.
- The system shall support AI-assisted adaptive quiz draft generation based on risk signals, user category, department, and previous performance.
- The system shall recommend training based on risk, role, department, quiz history, assessment outcomes, and phishing behavior.

### Assessment and Risk Scoring

- Learners shall complete a baseline cybersecurity assessment.
- The system shall calculate topic weakness scores and overall risk scores.
- The system shall update learner recommendations as new results are captured.

### Campaigns and Phishing Simulations

- Tenant admins shall create mandatory training campaigns.
- Tenant admins shall assign campaigns by department, role, or selected user group.
- The system shall support phishing simulation templates, delivery tracking, click tracking, and remediation assignment.

### Gamification

- The system shall award XP, badges, certificates, leaderboard positions, levels, and Cyber Chips.
- Cyber Chips shall act as the game life/energy system. Failed stages consume chips, and chips regenerate over time based on tenant-configured rules.
- The CyberAw3h game shall record stage attempts, outcomes, topic mistakes, completion time, stars, XP earned, boosters used, and risk signals.
- Tenant admins shall configure gamification visibility and rules.

### User Experience and Routing

- The public site shall present CyberAw3h as the product and direct users to institutional sign-in.
- Authenticated non-admin users shall access the `/app` area.
- Tenant admins shall access the `/admin` area.
- Platform owners shall access the `/platform` area.
- Navigation shall only display routes the authenticated user is authorized to access.
- Normal users shall have FAQ, feedback, profile, and personal settings pages.
- Personal settings shall include light/dark mode, notifications, accessibility preferences, sound/music preferences, reduced motion, password management, and session/device visibility.
- FAQ and feedback shall allow users to find help, submit support issues, report confusing content, and suggest cyber topics.

### Analytics, Compliance, and Reports

- Tenant admins shall view dashboards for completion, risk, phishing outcomes, topic weaknesses, compliance, and engagement.
- The system shall generate audit-ready PDF and Excel reports.
- The system shall maintain audit logs for security-sensitive actions.
- Audit logs shall capture actor, tenant, action, target, source IP, user agent, request ID, outcome, timestamp, and tamper-evidence hashes.
- Audit logs shall be queryable and exportable by authorized tenant admins, auditors, and platform owners.

### Notifications

- The system shall send reminders for incomplete mandatory training.
- The system shall notify admins about campaign milestones, high-risk users, and compliance gaps.

### Responsive UI and PWA

- The frontend shall be responsive for desktop, tablet, and mobile.
- The frontend shall include PWA-ready manifest and service worker extension points.

## 5. Non-Functional Requirements

- Security: tenant isolation, RBAC, password hashing, audit logs, secure headers, rate limiting.
- Scalability: stateless API, PostgreSQL indexing by tenant, background jobs for reports and notifications.
- Reliability: health checks and database migration discipline.
- Maintainability: modular codebase, TypeScript across frontend/backend, documented architecture decisions.
- Compliance: exportable evidence, immutable audit trails for critical events, and documented tenant isolation tiers.

## 6. Initial MVP Boundary

The first build should focus on tenant setup, login, RBAC, institutional user import/provisioning, role-aware routing, users, departments, learner dashboards, personal settings, FAQ/feedback, baseline assessment, CyberModStore browsing/extraction, tenant content modules, campaigns, dashboard metrics, Cyber Chips, initial game session logging, and report placeholders.
