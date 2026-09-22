# CyberAw3h Software Requirements Specification

Document status: Review-ready draft
Version: 0.2
Last updated: 2026-06-11
Owner: CyberAw3h project team
Primary audience: lecturer, project reviewers, developers, testers, deployment reviewers, and future maintainers

## Revision History

| Date | Version | Author | Description |
| --- | --- | --- | --- |
| 2026-05-07 | 0.1 | CyberAw3h team | Initial SRS covering core SaaS scope, roles, functional requirements, and non-functional requirements. |
| 2026-06-11 | 0.2 | CyberAw3h team | Expanded into a formal review-ready SRS with document control, business context, requirement IDs, use cases, interfaces, constraints, traceability, risks, glossary, and references. |

## Table of Contents

1. Introduction
2. System Context and Business Need
3. Overall Description
4. Stakeholders, User Classes, and Actors
5. Product Scope
6. Functional Requirements
7. Use Cases
8. External Interface Requirements
9. Data Requirements
10. Non-Functional Requirements
11. Business Rules
12. Assumptions, Dependencies, and Constraints
13. MVP Boundary and Release Priorities
14. Requirements Traceability Matrix
15. Risks and Mitigations
16. Acceptance and Validation Criteria
17. Glossary
18. References

## 1. Introduction

### 1.1 Purpose

This Software Requirements Specification defines the required behavior, constraints, quality attributes, interfaces, and acceptance expectations for CyberAw3h, a multi-tenant cybersecurity awareness SaaS platform.

The document is intended to make the product understandable and testable before final implementation review. It also provides a baseline for design, development, testing, deployment, and future maintenance decisions.

### 1.2 Document Conventions

The requirement keywords in this document use the following meanings:

- "shall" means the requirement is mandatory for the defined release scope.
- "should" means the requirement is expected unless a documented project constraint prevents it.
- "may" means the requirement is optional or future-facing.
- Requirement priorities use `P0`, `P1`, and `P2`.
- Requirement identifiers use prefixes such as `FR-AUTH-001` for functional requirements and `NFR-SEC-001` for non-functional requirements.

### 1.3 Intended Audience and Reading Suggestions

| Audience | Recommended sections |
| --- | --- |
| Lecturer and academic reviewers | Sections 1-5, 10, 13-16 |
| Developers | Sections 6-12 and 14 |
| Testers | Sections 6, 7, 10, 14, and 16 |
| Security reviewers | Sections 6.2, 8, 9, 10.1, 10.7, 11, and 15 |
| Deployment reviewers | Sections 8.5, 10.6, 10.8, 12, 13, and 16 |
| Future maintainers | Whole document, with special attention to traceability and constraints |

### 1.4 Product Name and Product Identity

The product name is CyberAw3h. The platform may contain seeded pilot tenants such as UMP or Aureon, but those tenants are not the product identity. CyberAw3h is designed as a sector-agnostic awareness platform for universities, companies, public-sector institutions, financial organizations, and other tenant organizations.

## 2. System Context and Business Need

### 2.1 Background

Organizations continue to face human-centered cybersecurity risks such as phishing, credential theft, unsafe data sharing, weak reporting habits, and poor awareness of suspicious digital behavior. Traditional awareness training is often static, difficult to measure, and disconnected from real behavior evidence.

CyberAw3h addresses this gap by combining adaptive training, assessments, simulations, gamified missions, analytics, audit evidence, and compliance-ready reporting in a tenant-aware SaaS platform.

### 2.2 Current System

Many organizations rely on separate tools or manual processes for cybersecurity awareness:

- Static training documents or once-off awareness sessions.
- Manually tracked attendance and completion records.
- Generic phishing simulations with limited personalization.
- Reports that do not clearly explain user risk movement.
- Limited evidence linking training, quizzes, simulations, and behavioral improvement.

This fragmentation makes it difficult for managers, auditors, and executives to prove whether awareness efforts are reducing risk.

### 2.3 Problem Statement

Organizations need a measurable, role-aware, and auditable cybersecurity awareness system that can:

- Personalize learning based on user behavior and risk evidence.
- Support different organizational roles without exposing internal access-control complexity to normal users.
- Provide administrators with actionable dashboards and reports.
- Generate defensible evidence for compliance and governance.
- Scale from a pilot institution to multiple tenants without mixing tenant data.

### 2.4 Proposed System

CyberAw3h shall provide a multi-tenant SaaS platform where platform owners manage the SaaS environment, tenant administrators run awareness programs, and learners complete adaptive training, quizzes, phishing simulations, and cybersecurity game missions.

The platform shall collect learning evidence from assessments, quizzes, simulations, game telemetry, and training completions. It shall use that evidence to calculate adaptive risk signals, recommend learning actions, and produce audit-ready reports.

### 2.5 Business Benefits

| Beneficiary | Benefit |
| --- | --- |
| Tenant organizations | Measurable awareness program, improved reporting, and reduced human-risk blind spots. |
| Security teams | Better visibility into high-risk topics, departments, campaigns, and user behavior. |
| Learners | More relevant, engaging, and role-aware cybersecurity learning. |
| Auditors and compliance teams | Exportable evidence, audit logs, and explainable risk movement. |
| CyberAw3h platform team | Reusable SaaS foundation that can serve multiple tenant types. |

### 2.6 Delimitation of the Project

The current release is focused on proving product viability, not completing every enterprise feature. The following are outside the immediate SRS release boundary:

- Billing and subscription payment processing.
- SCIM provisioning.
- Dedicated database per tenant automation.
- Full external AI provider integration.
- Formal SIEM integration.
- Full disaster recovery drill execution.

These items are future roadmap features unless explicitly moved into the release checklist.

## 3. Overall Description

### 3.1 Product Perspective

CyberAw3h is a modular monolith web application with:

- React and TypeScript frontend.
- Express and TypeScript backend API.
- PostgreSQL database managed through Prisma.
- Tenant-aware authentication and authorization.
- Backend modules for auth, users, tenants, content, campaigns, simulations, game telemetry, analytics, notifications, audit, compliance, and settings.
- Docker-based local and production-style deployment support.

CyberAw3h is designed to start as a modular monolith and evolve into separate services only when scaling or team ownership requires it.

### 3.2 Product Functions

At a high level, CyberAw3h shall:

- Resolve tenant workspaces and authenticate users.
- Route users to role-appropriate experiences.
- Manage tenants, branding, SSO configuration, users, departments, roles, sessions, and settings.
- Provide curated platform content through CyberModStore.
- Allow tenant admins to extract, tailor, approve, and assign awareness content.
- Create campaigns and training assignments.
- Allow learners to complete training, quizzes, simulations, and game missions.
- Calculate adaptive human-risk signals.
- Show learner recommendations and admin analytics.
- Generate audit-ready reports and exports.
- Maintain tamper-evident audit logs for important actions.

### 3.3 Operating Environment

| Layer | Expected environment |
| --- | --- |
| Browser | Modern desktop and mobile browsers with JavaScript enabled |
| Frontend runtime | Static Vite build served by web hosting or containerized Nginx |
| Backend runtime | Node.js 20.19+ or 22.12+ |
| Database | PostgreSQL |
| Cache/rate-limit store | Redis for production auth throttling |
| Local development | Docker Desktop, npm workspaces, Vite, Express |
| Pilot cloud target | Microsoft Azure Container Apps, Azure Database for PostgreSQL, Azure Managed Redis, Azure Key Vault, Azure Monitor |

### 3.4 Design and Implementation Constraints

- Tenant data must remain scoped by tenant ID.
- Platform-owner privileges must not be assignable through tenant-scoped user management.
- Imported Microsoft Entra users must not receive shared default passwords.
- AI-generated content must remain reviewable and unpublished until a human approves it.
- Production deployments must use HTTPS.
- Production authentication throttling must use Redis rather than local memory.
- Secrets must be stored outside source control.
- The frontend must remain responsive on desktop and mobile.
- The product must avoid positioning itself as a UMP-only system.

### 3.5 User Documentation

The project shall maintain:

- README setup and quickstart.
- SRS.
- System design.
- Database design.
- Security architecture.
- Production deployment checklist.
- Production validation path.
- Product viability readiness checklist.
- Future admin, learner, platform owner, API, deployment, and test evidence guides.

## 4. Stakeholders, User Classes, and Actors

### 4.1 Stakeholders

| Stakeholder | Interest |
| --- | --- |
| Lecturer and academic reviewers | Completeness, correctness, professional documentation, and demonstrable system quality. |
| CyberAw3h platform owner | Tenant onboarding, platform content, tenant oversight, and platform audit. |
| Tenant administrator | Awareness program management, reporting, users, departments, campaigns, settings, and compliance evidence. |
| Department manager | Department-scoped progress, risk, and assignments. |
| Content author | Awareness content creation, tailoring, draft review, and publication workflows. |
| Learner | Assigned awareness work, adaptive recommendations, game missions, profile, notifications, and support. |
| Auditor | Evidence exports, compliance reports, and audit trails. |
| IT/security team | Identity integration, user import, session controls, logs, and deployment configuration. |

### 4.2 User Classes and Characteristics

| User class | Description | Primary route |
| --- | --- | --- |
| Platform Owner | SaaS operator who manages tenants, platform content, and platform-wide audit. | `/platform` |
| Tenant Admin | Organization administrator who manages one tenant workspace. | `/admin` |
| Department Manager | Manager with department-scoped analytics and campaign responsibilities. | `/admin` |
| Content Author | User who creates or reviews awareness content and drafts. | `/admin` |
| Auditor | Read/export user for reports and audit evidence. | `/admin` |
| Learner | User completing awareness activities. May be a student, lecturer, employee, manager, or staff member. | `/app` |

### 4.3 Institutional Categories

CyberAw3h separates access roles from institutional categories. Roles grant permissions; categories personalize learning and reporting.

Initial institutional categories:

- Student
- Lecturer
- Administrative Staff
- IT Staff
- Management
- Executive
- External Auditor

## 5. Product Scope

### 5.1 In Scope

- Multi-tenant SaaS workspace model.
- Tenant-aware login and role-aware routing.
- Microsoft Entra-ready SSO configuration and OIDC code path.
- Manual user provisioning and CSV user import.
- Department management.
- RBAC and explicit permission checks.
- CyberModStore platform content library.
- Tenant content extraction, tailoring, and assignment.
- Campaign creation and assignment.
- Learner dashboard, training, quizzes, simulations, game, threat pulse, profile, notifications, FAQ, and settings.
- Adaptive risk scoring from assessment, quiz, simulation, game, and training evidence.
- Admin analytics, reports, sessions, audit, settings, and notifications.
- Tamper-evident audit logging.
- PDF, Excel, and CSV-style evidence exports where supported.
- Production configuration validation.
- Docker and Azure-oriented deployment path.

### 5.2 Out of Scope for Current Review

- Billing.
- SCIM.
- Dedicated database per tenant automation.
- SIEM export sink.
- Full external AI provider integration.
- Full enterprise disaster recovery drill.
- Marketplace sales website beyond product landing/sign-in presentation.

## 6. Functional Requirements

### 6.1 Multi-Tenant Platform Requirements

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-TEN-001 | P0 | The system shall support multiple tenant organizations from a shared platform. | Platform owner can view/manage tenant workspaces without entering learner/admin routes. |
| FR-TEN-002 | P0 | Tenant-owned records shall be scoped by tenant ID. | Tenant users cannot retrieve or mutate another tenant's records through normal APIs. |
| FR-TEN-003 | P0 | The system shall support tenant branding including product name, logo, and colors. | Login and admin areas display tenant branding after workspace resolution. |
| FR-TEN-004 | P1 | The system should support tenant domain and SSO configuration metadata. | Tenant admin can view/update Microsoft Entra configuration where permitted. |
| FR-TEN-005 | P2 | The system may support subscription and billing metadata in a future release. | Billing is documented as deferred scope. |

### 6.2 Authentication, Sessions, and Authorization

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-AUTH-001 | P0 | The system shall support tenant-aware email/password sign-in for local/manual accounts. | Valid seeded/manual account signs in and receives the correct route. |
| FR-AUTH-002 | P0 | The system shall route authenticated users according to verified roles and permissions. | Learners go to `/app`, tenant operators to `/admin`, and platform owners to `/platform`. |
| FR-AUTH-003 | P0 | The system shall enforce backend permission checks on protected routes. | Security smoke tests confirm denied routes are blocked. |
| FR-AUTH-004 | P0 | The system shall prevent tenant users from assigning `PLATFORM_OWNER`. | Tenant user creation/import rejects platform-owner role assignment. |
| FR-AUTH-005 | P0 | The system shall store refresh tokens as hashes and rotate refresh tokens. | Refresh token reuse is detected and audited. |
| FR-AUTH-006 | P0 | The system shall support logout and session revocation. | User or admin can revoke sessions and subsequent protected requests fail. |
| FR-AUTH-007 | P0 | The system shall support password reset for password-backed accounts. | Reset request produces a secure reset flow without revealing account existence. |
| FR-AUTH-008 | P0 | The system shall support Microsoft Entra ID/OIDC sign-in for Entra-backed users. | SSO check redirects to Microsoft, callback exchanges code, and CyberAw3h session is created after live Azure validation. |
| FR-AUTH-009 | P1 | The system should force reauthentication when external identity state changes. | User is signed out or rejected when session status is revoked or account is deactivated. |

### 6.3 User, Department, and Import Management

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-USR-001 | P0 | Tenant admins shall create, update, deactivate, and view users in their tenant. | Admin People page supports user lifecycle actions and updates the user list. |
| FR-USR-002 | P0 | Tenant admins shall create and manage departments. | Department creation persists and can be assigned to users. |
| FR-USR-003 | P0 | Tenant admins shall import users from CSV. | Valid CSV creates users, departments are mapped, and import summary is returned. |
| FR-USR-004 | P0 | CSV imports shall validate duplicate users, invalid emails, invalid roles, invalid departments, and password columns. | Invalid rows return row-level errors without silently creating unsafe users. |
| FR-USR-005 | P0 | Imported Microsoft Entra users shall not receive shared default passwords. | Imported Entra-backed users cannot password-login unless explicitly provisioned otherwise. |
| FR-USR-006 | P1 | Department managers should be scoped to assigned departments. | Department manager analytics and user access are department-limited. |

### 6.4 Content and CyberModStore

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-CONT-001 | P0 | Platform owners shall manage platform CyberModStore content. | Platform content page creates or shows published content. |
| FR-CONT-002 | P0 | Tenant admins shall browse, preview, extract, tailor, and assign content. | Admin can extract platform module into tenant library and use it in a campaign. |
| FR-CONT-003 | P0 | Extracted content shall preserve source metadata. | Tenant copy links back to platform/source metadata. |
| FR-CONT-004 | P0 | AI-assisted content generation shall produce reviewable drafts, not automatically published content. | Draft status is stored and requires review before use as published content. |
| FR-CONT-005 | P1 | CyberModStore should support richer filtering, covers, badges, and recommendations. | Deferred until P1 product polish unless time allows. |

### 6.5 Campaigns, Training, and Quizzes

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-CAMP-001 | P0 | Tenant admins shall create campaigns from tenant content. | Campaign creation stores title, module, audience, due date, and assignment data. |
| FR-CAMP-002 | P0 | Campaigns shall target departments, roles, categories, or selected users where supported. | Learners in selected audience see assigned training. |
| FR-CAMP-003 | P0 | Learners shall complete assigned training. | Completion event is stored and reflected in admin analytics. |
| FR-CAMP-004 | P0 | Learners shall complete module quizzes. | Quiz score, pass/fail status, weak topics, and completion evidence are stored. |
| FR-CAMP-005 | P0 | Quiz outcomes shall feed adaptive risk. | Failed weak topics affect learner recommendations and admin risk evidence. |

### 6.6 Assessment and Adaptive Risk

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-RISK-001 | P0 | Learners shall complete baseline cybersecurity assessments. | Assessment answers produce topic weakness and overall risk scores. |
| FR-RISK-002 | P0 | The system shall combine assessment, quiz, simulation, game, and training evidence into adaptive risk. | Risk profile updates after new evidence is recorded. |
| FR-RISK-003 | P0 | The system shall expose learner recommendations based on risk signals. | Learner dashboard shows relevant next actions. |
| FR-RISK-004 | P0 | The system shall expose admin risk analytics and evidence counts. | Admin analytics explains high-risk topics, departments, and behavior evidence. |
| FR-RISK-005 | P1 | The system should provide executive-level explainability for risk movement. | Admin reports explain why risk increased or decreased. |

### 6.7 Simulations

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-SIM-001 | P0 | The system shall support phishing/social engineering simulation templates. | Admin content tools can create or use simulation templates. |
| FR-SIM-002 | P0 | Learners shall be able to record simulation actions. | Simulation action is stored with outcome and topic signal. |
| FR-SIM-003 | P0 | Simulation outcomes shall feed adaptive risk and admin evidence. | Simulation behavior appears in learner/admin analytics. |
| FR-SIM-004 | P1 | The simulation campaign builder should support richer campaign reporting. | Deferred unless P0 validation is complete. |

### 6.8 Game Learning System

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-GAME-001 | P0 | The CyberAw3h game shall function as a learning evidence system, not only entertainment. | Game sessions create telemetry and risk signals. |
| FR-GAME-002 | P0 | The game shall record stage attempts, outcome, stars, XP, completion time, mistakes, and risk signals. | Completed mission appears in profile/game analytics. |
| FR-GAME-003 | P0 | Cyber Chips shall act as the game energy/life system. | Failed stages consume chips and chip state is displayed to the learner. |
| FR-GAME-004 | P0 | Game telemetry shall contribute to adaptive risk scoring. | Failed behavior or risky choices change risk evidence. |
| FR-GAME-005 | P1 | The system should add stronger anti-cheat and XP farming controls. | Impossible session validation exists; deeper anti-cheat is P1. |

### 6.9 Analytics, Reports, and Compliance

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-REP-001 | P0 | Tenant admins shall view analytics for completion, risk, engagement, simulations, game behavior, and compliance. | Admin analytics page loads real tenant evidence. |
| FR-REP-002 | P0 | The system shall generate exportable reports. | Reports can be exported in supported PDF, Excel, or CSV formats. |
| FR-REP-003 | P0 | Reports shall be defensible through visible evidence. | Report values trace back to assessment, quiz, simulation, game, training, or audit evidence. |
| FR-REP-004 | P0 | Auditors and authorized admins shall access compliance/audit evidence. | Auditor/admin permissions allow report/audit read and export actions. |
| FR-REP-005 | P1 | Reports should include executive summaries and benchmark comparisons. | Deferred unless P0 validation is complete. |

### 6.10 Notifications and Communications

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-NOT-001 | P0 | The system shall create in-app notifications for assigned work, due dates, simulations, and platform actions. | Notification center shows generated notifications. |
| FR-NOT-002 | P0 | Users shall manage notification preferences. | Settings save in-app and email preference choices. |
| FR-NOT-003 | P1 | The system should send email notifications when Brevo is configured. | Brevo-backed delivery is live-validated in dev; production/pilot tenant needs its own Brevo account. |
| FR-NOT-004 | P1 | The system should stream notification updates. | SSE notification stream keeps the UI updated where supported. |

### 6.11 Public Website and Role-Aware UI

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| FR-UI-001 | P0 | The public site shall present CyberAw3h as a real SaaS product. | Landing page avoids UMP-only or demo-only positioning. |
| FR-UI-002 | P0 | Login shall be role-neutral and user-facing. | Login asks for workspace and credentials/Microsoft account without exposing internal role architecture. |
| FR-UI-003 | P0 | Navigation shall only expose permitted areas. | Learners do not see admin/platform navigation. |
| FR-UI-004 | P0 | Unknown or unauthorized routes shall fail safely. | Error/placeholder pages appear without leaking privileged functionality. |
| FR-UI-005 | P0 | UI shall support desktop and mobile presentation for key learner flows. | Mobile walkthrough confirms no blocking overlap or unusable screens. |

## 7. Use Cases

### UC-01: Sign In to Workspace

| Field | Description |
| --- | --- |
| Primary actor | Learner, tenant admin, platform owner, auditor, content author, department manager |
| Preconditions | User account exists; tenant workspace exists |
| Main flow | User enters workspace ID, enters email, signs in with password or Microsoft, system verifies identity, system creates session, system redirects to default route. |
| Alternative flows | Invalid workspace, invalid credentials, Microsoft SSO failure, deactivated account, revoked session. |
| Postconditions | Valid user has an active session and correct role-aware route. |
| Related requirements | FR-AUTH-001, FR-AUTH-002, FR-AUTH-008, FR-UI-002 |

### UC-02: Import Tenant Users

| Field | Description |
| --- | --- |
| Primary actor | Tenant admin |
| Preconditions | Tenant admin is authenticated and has user import permission |
| Main flow | Admin downloads/prepares CSV, uploads import file, system validates rows, system creates valid users, system returns summary and errors. |
| Alternative flows | Duplicate email, invalid role, invalid tenant domain, missing department, password column rejected. |
| Postconditions | Valid users are provisioned and invalid rows are reported. |
| Related requirements | FR-USR-003, FR-USR-004, FR-USR-005 |

### UC-03: Create and Assign Campaign

| Field | Description |
| --- | --- |
| Primary actor | Tenant admin, content author |
| Preconditions | Tenant content exists; actor has campaign permission |
| Main flow | Actor selects content, defines campaign, selects audience, sets due date, publishes assignment. |
| Alternative flows | No content available, invalid audience, missing due date, permission denied. |
| Postconditions | Selected learners receive assigned training and notification evidence. |
| Related requirements | FR-CONT-002, FR-CAMP-001, FR-CAMP-002, FR-NOT-001 |

### UC-04: Complete Learner Training and Quiz

| Field | Description |
| --- | --- |
| Primary actor | Learner |
| Preconditions | Learner is authenticated and has an assigned module |
| Main flow | Learner opens training, reviews content, opens quiz, submits answers, system stores score and weak topics. |
| Alternative flows | Assignment not found, quiz submission invalid, session expired. |
| Postconditions | Completion and quiz evidence update learner recommendations and admin analytics. |
| Related requirements | FR-CAMP-003, FR-CAMP-004, FR-CAMP-005, FR-RISK-002 |

### UC-05: Complete Game Mission

| Field | Description |
| --- | --- |
| Primary actor | Learner |
| Preconditions | Learner is authenticated and has game access/chips |
| Main flow | Learner starts stage, plays mission, completes or fails, system stores telemetry and updates XP/chips/risk signals. |
| Alternative flows | Insufficient chips, abandoned mission, impossible session rejected. |
| Postconditions | Game evidence contributes to engagement and adaptive risk. |
| Related requirements | FR-GAME-001 to FR-GAME-005 |

### UC-06: Review Admin Analytics and Export Report

| Field | Description |
| --- | --- |
| Primary actor | Tenant admin, auditor |
| Preconditions | Actor is authenticated and has analytics/report permissions |
| Main flow | Actor opens analytics/reports, filters or selects report, exports evidence, audit event is recorded. |
| Alternative flows | No evidence exists, export fails, permission denied. |
| Postconditions | Report file is produced and export is audited. |
| Related requirements | FR-REP-001 to FR-REP-004, NFR-AUD-001 |

### UC-07: Review Audit Trail

| Field | Description |
| --- | --- |
| Primary actor | Tenant admin, auditor, platform owner |
| Preconditions | Actor has audit read permission |
| Main flow | Actor opens audit page, filters events, reviews actor/action/outcome/metadata, exports when permitted. |
| Alternative flows | No events match filter, actor lacks permission, export format unsupported. |
| Postconditions | Audit evidence is visible without allowing mutation of audit records. |
| Related requirements | FR-REP-004, NFR-AUD-001, NFR-AUD-002 |

### Use Case Relationship Diagram

```mermaid
flowchart LR
  Learner["Learner"] --> SignIn["Sign in to workspace"]
  TenantAdmin["Tenant Admin"] --> SignIn
  PlatformOwner["Platform Owner"] --> SignIn
  Auditor["Auditor"] --> SignIn

  TenantAdmin --> ImportUsers["Import and manage users"]
  TenantAdmin --> ManageContent["Extract and manage content"]
  TenantAdmin --> Campaigns["Create and assign campaigns"]
  TenantAdmin --> Analytics["Review analytics and reports"]
  TenantAdmin --> Audit["Review audit trail"]

  PlatformOwner --> Tenants["Manage tenant workspaces"]
  PlatformOwner --> PlatformContent["Manage platform content"]
  PlatformOwner --> PlatformAudit["Review platform audit"]

  Learner --> Training["Complete training and quiz"]
  Learner --> Simulations["Complete simulations"]
  Learner --> Game["Complete game missions"]
  Learner --> Recommendations["Review adaptive recommendations"]

  Auditor --> Analytics
  Auditor --> Audit

  Training --> Risk["Adaptive risk profile"]
  Simulations --> Risk
  Game --> Risk
  Risk --> Analytics
  Analytics --> Reports["Export compliance evidence"]
  Audit --> Reports
```

## 8. External Interface Requirements

### 8.1 User Interfaces

CyberAw3h shall provide the following user-facing interfaces:

- Public landing page.
- Tenant-aware login page.
- Password reset page.
- Learner workspace: dashboard, training, quiz, simulations, game, threat pulse, profile, notifications, FAQ/feedback, settings.
- Tenant admin workspace: analytics, people/users, departments, CyberModStore, campaigns, reports, sessions, audit, notifications, settings.
- Platform owner workspace: tenants/institutions, platform content store, platform audit.

User interface acceptance expectations:

- Navigation must be role-aware.
- Key screens must support loading, empty, success, and error states.
- Text must not overlap or break layout on key desktop/mobile breakpoints.
- Sensitive administrative wording should not be shown to normal learners.

### 8.2 API Interfaces

The backend shall expose REST-style API endpoints under `/api`. Protected routes shall require authentication and permission checks. API responses shall use controlled error responses rather than exposing internal server details.

Important API areas include:

- Auth and SSO.
- Tenants/platform.
- Users and departments.
- Content and CyberModStore.
- Campaigns and training.
- Assessments and risk.
- Simulations/phishing.
- Game.
- Analytics.
- Notifications.
- Audit.
- Compliance/reports.
- Settings.
- Health/readiness.

### 8.3 Identity Provider Interface

CyberAw3h shall support Microsoft Entra ID through OIDC for Entra-backed users. The system shall store tenant SSO configuration, create authorization redirects, handle callback responses, exchange authorization codes, validate identity claims, and create CyberAw3h sessions for matching provisioned users.

Live production validation requires real Azure tenant/app values and is tracked as a release-readiness dependency.

### 8.4 Email Interface

The system should send notification and password reset emails through Brevo when configured. Brevo API key and provider details must remain server-side and outside source control.

### 8.5 Database Interface

CyberAw3h shall use PostgreSQL with Prisma. Tenant-owned records shall include tenant ownership. Security/audit events shall be stored in the audit schema with append-only protection and hash-chain tamper evidence.

### 8.6 Hardware Interfaces

CyberAw3h is a web SaaS platform and does not require custom hardware interfaces. Users access the system through browsers on laptops, desktops, tablets, or phones.

### 8.7 Software Interfaces

The system integrates or is designed to integrate with:

- PostgreSQL.
- Redis.
- Microsoft Entra ID/OIDC.
- Brevo email providers.
- Browser PWA capabilities.
- Azure hosting, secrets, logs, and monitoring services.

## 9. Data Requirements

### 9.1 Major Data Entities

CyberAw3h shall store and manage:

- Tenants and tenant branding.
- Tenant SSO configuration.
- Users, roles, departments, institutional categories, and sessions.
- Content modules, platform content, tenant content, and AI tailoring drafts.
- Campaigns, assignments, quiz attempts, and training completions.
- Baseline assessment responses and risk scores.
- Simulation templates, attempts, and behavior events.
- Game stages, sessions, telemetry, XP, chips, badges, and leaderboards.
- Notifications and preferences.
- Reports and export evidence.
- Audit events.

### 9.2 Data Classification

| Data type | Sensitivity | Handling expectation |
| --- | --- | --- |
| User identity data | High | Tenant-scoped access, minimal exposure, secure authentication. |
| Password hashes and reset tokens | Critical | Never expose; hash/store securely; expire sensitive tokens. |
| Microsoft identity data | High | Match stable external IDs and tenant email/domain expectations. |
| Learning and risk evidence | High | Tenant-scoped and visible only to authorized roles. |
| Reports and exports | High | Authorized export only and audit event recorded. |
| Audit events | Critical | Append-only, tamper-evident, queryable by authorized users. |
| Public marketing content | Low | Publicly visible and non-sensitive. |

### 9.3 Retention and Deletion

The current release shall preserve audit and learning evidence for reporting. Formal tenant-specific retention schedules, deletion workflows, and long-term archive policies are future governance items and must be documented before enterprise production rollout.

### 9.4 High-Level Domain Object Model

```mermaid
erDiagram
  TENANT ||--o{ USER : owns
  TENANT ||--o{ DEPARTMENT : owns
  TENANT ||--o{ TENANT_CONTENT : owns
  TENANT ||--o{ CAMPAIGN : owns
  TENANT ||--o{ AUDIT_EVENT : scopes

  USER ||--o{ ROLE_ASSIGNMENT : has
  USER }o--|| DEPARTMENT : belongs_to
  USER ||--o{ USER_SESSION : opens
  USER ||--o{ ASSESSMENT_RESPONSE : submits
  USER ||--o{ QUIZ_ATTEMPT : completes
  USER ||--o{ SIMULATION_ATTEMPT : performs
  USER ||--o{ GAME_SESSION : plays
  USER ||--o{ NOTIFICATION : receives

  PLATFORM_CONTENT ||--o{ TENANT_CONTENT : extracted_as
  TENANT_CONTENT ||--o{ CAMPAIGN : assigned_by
  CAMPAIGN ||--o{ CAMPAIGN_ASSIGNMENT : creates
  CAMPAIGN_ASSIGNMENT ||--o{ QUIZ_ATTEMPT : produces

  ASSESSMENT_RESPONSE ||--o{ RISK_SCORE : informs
  QUIZ_ATTEMPT ||--o{ RISK_SCORE : informs
  SIMULATION_ATTEMPT ||--o{ RISK_SCORE : informs
  GAME_SESSION ||--o{ GAME_TELEMETRY : records
  GAME_TELEMETRY ||--o{ RISK_SCORE : informs
```

## 10. Non-Functional Requirements

### 10.1 Security

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-SEC-001 | P0 | The backend shall authenticate protected API requests using signed access tokens and active server-side sessions. | Requests with invalid, expired, or revoked sessions fail. |
| NFR-SEC-002 | P0 | The system shall enforce explicit permissions on protected routes. | Denied access is rejected and audited. |
| NFR-SEC-003 | P0 | Passwords shall be hashed and never stored in plaintext. | Database contains password hashes only. |
| NFR-SEC-004 | P0 | Refresh tokens shall be stored as hashes. | Raw refresh token is not persisted. |
| NFR-SEC-005 | P0 | Production auth throttling shall use Redis. | Production config check rejects memory throttling. |
| NFR-SEC-006 | P0 | Input shall be validated and sanitized at API boundaries. | Malformed payloads receive controlled `400` responses. |
| NFR-SEC-007 | P0 | Secrets shall not be committed to source control. | `.env` files and secrets remain deployment configuration only. |
| NFR-SEC-008 | P1 | The production edge should use WAF or gateway protection. | Documented as deployment hardening before enterprise production. |

### 10.2 Privacy and Tenant Isolation

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-PRI-001 | P0 | Tenant data shall not be exposed across tenant boundaries. | Service queries and database guardrails enforce tenant ownership. |
| NFR-PRI-002 | P0 | Learner risk and behavior evidence shall be visible only to authorized roles. | Learners cannot access admin analytics; admins see only scoped tenant data. |
| NFR-PRI-003 | P1 | The system should document data retention and export handling. | Data protection note is created before final release review. |

### 10.3 Performance

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-PERF-001 | P0 | Key admin list endpoints shall support pagination where datasets can grow. | People/audit/session/notification-style endpoints support page sizing. |
| NFR-PERF-002 | P0 | The frontend main entry bundle shall stay within the configured bundle budget. | `npm run build` passes bundle budget checks. |
| NFR-PERF-003 | P1 | The system should undergo load testing for imports, reports, analytics, and game telemetry. | Load testing results are added to test evidence before enterprise launch. |

### 10.4 Reliability and Availability

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-REL-001 | P0 | The API shall expose health and readiness checks. | `/health` and `/api/health/ready` respond appropriately. |
| NFR-REL-002 | P0 | Database migrations shall be applied before production startup. | Deployment runbook includes migration order. |
| NFR-REL-003 | P1 | Production shall have backups and point-in-time recovery configured. | Backup configuration is documented and verified. |

### 10.5 Usability and Accessibility

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-USE-001 | P0 | The UI shall use clear role-appropriate navigation. | Users see only relevant route groups. |
| NFR-USE-002 | P0 | Key workflows shall support mobile and desktop use. | Browser walkthrough confirms learner/admin flows on target sizes. |
| NFR-USE-003 | P1 | The UI should support accessibility preferences such as reduced motion. | User settings persist reduced motion preference. |

### 10.6 Maintainability

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-MAIN-001 | P0 | The codebase shall use TypeScript for frontend and backend. | Typecheck passes for both workspaces. |
| NFR-MAIN-002 | P0 | The project shall maintain modular backend and frontend boundaries. | Modules are organized by domain area. |
| NFR-MAIN-003 | P0 | The project shall document architecture and security decisions. | System design and security architecture documents exist. |

### 10.7 Auditability and Compliance

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-AUD-001 | P0 | Security-sensitive actions shall produce audit events. | Login, denial, import, campaign, content, assessment, quiz, game, simulation, and report export events are auditable. |
| NFR-AUD-002 | P0 | Audit logs shall be append-only and tamper-evident. | Update/delete attempts are blocked and hash chain is stored. |
| NFR-AUD-003 | P0 | Authorized users shall query and export audit evidence. | Admin/platform audit pages and export APIs work for permitted actors. |
| NFR-AUD-004 | P1 | Audit events should support long-term export or SIEM sink. | Deferred enterprise hardening item. |

### 10.8 Portability and Deployment

| ID | Priority | Requirement | Acceptance criteria |
| --- | --- | --- | --- |
| NFR-DEP-001 | P0 | The application shall support Docker-based local infrastructure. | Docker Compose starts PostgreSQL/Redis and optional app containers. |
| NFR-DEP-002 | P0 | The backend shall reject unsafe production configuration. | `npm run config:check` fails for missing DB, weak JWT secret, non-HTTPS frontend URL, or memory auth throttling in production. |
| NFR-DEP-003 | P1 | Azure deployment architecture should be documented. | Deployment checklist/runbook identifies Azure services and release order. |

## 11. Business Rules

| ID | Rule |
| --- | --- |
| BR-001 | Users must belong to a tenant unless they are global/platform records. |
| BR-002 | Institutional category does not grant permissions; only roles and derived permissions grant access. |
| BR-003 | Tenant admins cannot assign platform-owner privileges. |
| BR-004 | Imported Microsoft Entra users must not be assigned shared passwords. |
| BR-005 | AI-generated content remains draft/review status until approved by an authorized user. |
| BR-006 | Audit events cannot be modified or deleted by normal application workflows. |
| BR-007 | Learner risk movement must be explainable through stored evidence. |
| BR-008 | CyberAw3h must remain product-branded and not become a UMP-only system. |
| BR-009 | Production deployments must use HTTPS and strong secrets. |
| BR-010 | Reports and exports must be available only to authorized users and should create audit evidence. |

## 12. Assumptions, Dependencies, and Constraints

### 12.1 Assumptions

- Tenant organizations can provide user lists or manually provision pilot users.
- Real Microsoft Entra validation depends on access to Azure App Registration values.
- Brevo has been live-validated in dev against a real Brevo account; the production/pilot tenant still needs its own account and verified sender.
- The first production-style pilot can use Azure services.
- Learners have browser access and internet connectivity.

### 12.2 Dependencies

- Node.js and npm.
- PostgreSQL.
- Redis for production throttling.
- Microsoft Entra ID for institutional SSO.
- Brevo provider for production email.
- Docker for local infrastructure.
- Azure or equivalent deployment environment for staging/production.

### 12.3 Constraints

- Time constraints require prioritizing product viability over full enterprise completeness.
- The project must be demonstrable without relying on hidden conversation history.
- Any unvalidated external dependency must be documented honestly.
- The SRS must remain consistent with system design, security architecture, implementation checklist, and production readiness docs.

## 13. MVP Boundary and Release Priorities

### 13.1 P0 Review-Ready Scope

CyberAw3h is review-ready when it can demonstrate:

- Tenant-aware authentication and role routing.
- Platform owner, tenant admin, and learner journeys.
- User import and department management.
- Content extraction and campaign assignment.
- Learner assessment, training, quiz, simulation, and game evidence.
- Adaptive risk recommendations and admin analytics.
- Reports, exports, and audit evidence.
- Passing local quality gates.
- Documentation that clearly explains what is built, how it works, and what remains.

### 13.2 P1 Product Polish

- Browser E2E tests.
- Richer CyberModStore filtering and previews.
- More advanced admin analytics.
- Simulation campaign reporting polish.
- Game polish and stronger anti-cheat.
- Load testing.

### 13.3 P2 Future Enterprise Scope

- Billing.
- SCIM.
- Dedicated database or schema-per-tenant automation.
- SIEM sink.
- External AI provider integration.
- Formal disaster recovery drills.

## 14. Requirements Traceability Matrix

| Requirement area | Representative IDs | Implementation evidence | Test/document evidence |
| --- | --- | --- | --- |
| Multi-tenancy | FR-TEN-001 to FR-TEN-004 | Tenant models, tenant routes, tenant context, database tenant guardrails | `docs/system-design.md`, `docs/security-architecture.md` |
| Authentication and authorization | FR-AUTH-001 to FR-AUTH-009 | Auth routes/services, SSO routes/services, permission middleware | Auth, guards, authorization tests; security smoke script |
| User import | FR-USR-001 to FR-USR-005 | Users service/routes, CSV import logic | Users service tests; import templates |
| Content and campaigns | FR-CONT-001 to FR-CAMP-005 | Content, AI tailoring, campaign modules | Content draft tests; pilot workflow |
| Adaptive risk | FR-RISK-001 to FR-RISK-005 | Risk engine, analytics routes, learning events | Risk engine and analytics tests |
| Simulations | FR-SIM-001 to FR-SIM-004 | Phishing/simulation routes and learner UI | Browser walkthrough required |
| Game learning | FR-GAME-001 to FR-GAME-005 | Game service, learning contract, frontend game | Game service and contract tests |
| Reports and audit | FR-REP-001 to FR-REP-005 | Reports page, compliance routes, audit service/routes | Export tests; audit validation required |
| Notifications | FR-NOT-001 to FR-NOT-004 | Notification service/routes, SSE hook, settings | Notification tests |
| UI and routing | FR-UI-001 to FR-UI-005 | App route guards, RoleShell, public/login/shared pages | Typecheck/build plus browser walkthrough |
| Security NFRs | NFR-SEC, NFR-PRI, NFR-AUD | Middleware, config validation, audit schema | Security architecture, smoke tests, backend tests |
| Deployment NFRs | NFR-DEP | Dockerfiles, compose, config validation | Production deployment checklist |

## 15. Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Microsoft Entra validation is delayed | SSO cannot be claimed as live-validated | Document implementation status, provide setup steps, and use password-backed pilot accounts for demo if necessary. |
| Production/pilot tenant's Brevo account is not yet provisioned | Password reset/email notification cannot be shown live for that tenant | Brevo integration itself is live-validated in dev (see §12.1); provision a Brevo account and verified sender for the pilot tenant, and use in-app notifications as a fallback if that isn't ready in time. |
| Product scope grows too late | Core review quality suffers | Follow P0/P1/P2 priorities in the product viability checklist. |
| Documentation contradicts implementation | Lecturer loses confidence in claims | Run consistency pass across SRS, system design, security architecture, and pilot workflow. |
| Mobile game or learner flow has layout defects | Demo quality drops | Run mobile viewport walkthrough and fix blocking issues first. |
| Reports lack evidence | Compliance story appears weak | Export sample reports and show audit/risk source evidence. |

## 16. Acceptance and Validation Criteria

The SRS requirements are accepted when:

- `npm run typecheck` passes.
- `npm run lint` passes.
- `npm run test` passes.
- `npm run build` passes.
- `npm run config:check` passes for the target configuration.
- Production and security smoke tests pass against a seeded running API.
- Platform owner, tenant admin, and learner walkthroughs are completed.
- At least one complete evidence chain is demonstrated: assignment, learner action, risk update, admin analytics, report/export, and audit event.
- Known limitations are documented rather than hidden.
- The SRS aligns with the implementation checklist and product viability readiness checklist.

## 17. Glossary

| Term | Definition |
| --- | --- |
| Adaptive risk | A risk score or signal that changes based on assessment, quiz, simulation, training, and game behavior evidence. |
| Audit event | A tamper-evident record of a security-sensitive or compliance-relevant action. |
| Cyber Chips | The game energy/life resource used in CyberAw3h missions. |
| CyberModStore | The curated platform content library from which tenants can extract awareness modules. |
| Institutional category | A user profile category such as student, lecturer, employee, executive, or auditor. It personalizes learning but does not grant permissions. |
| Microsoft Entra ID | Microsoft's cloud identity platform used for enterprise sign-in through OIDC. |
| OIDC | OpenID Connect, an identity layer on top of OAuth 2.0. |
| Platform owner | CyberAw3h SaaS operator with platform-wide permissions. |
| RBAC | Role-based access control. |
| SSO | Single sign-on. |
| Tenant | An organization workspace inside CyberAw3h. |
| Tenant admin | Organization administrator who manages one tenant workspace. |
| Workspace ID | The short tenant identifier entered during login. |

## 18. References

Internal project references:

- `README.md`
- `docs/system-design.md`
- `docs/database-design.md`
- `docs/security-architecture.md`
- `docs/implementation-checklist.md`
- `docs/production-deployment-checklist.md`
- `docs/production-validation-path.md`
- `docs/pilot-production-workflow.md`
- `docs/product-viability-readiness-checklist.md`

External knowledge references used by the product direction:

- NIST Cybersecurity Basics
- OWASP Top 10
- Microsoft security and phishing awareness guidance
- FTC cybersecurity guidance for organizations and small businesses
