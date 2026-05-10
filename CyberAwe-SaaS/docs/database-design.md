# CyberAw3h Database Design

## Database Choice

PostgreSQL is recommended for the first production version because CyberAw3h needs relational integrity, tenant-scoped queries, reporting, analytics, and audit-friendly records.

## Tenancy Strategy

Use a shared database and shared schema for MVP.

Tenant-owned tables must include:

- `tenant_id`
- indexes that include `tenant_id`
- authorization checks in service code

## Initial Core Entities

- Tenant
- TenantBranding
- User
- Department
- RoleAssignment
- UserPreference
- UserImport
- ContentModule
- ContentExtraction
- AiDraft
- Quizlet
- Assessment
- AssessmentResult
- RiskScore
- Campaign
- CampaignAssignment
- PhishingSimulation
- PhishingEvent
- GameStage
- GameSession
- CyberChipLedger
- Badge
- UserBadge
- Certificate
- Notification
- FaqEntry
- FeedbackTicket
- ComplianceEvidence
- AuditLog

## User Identity Model

CyberAw3h separates permissions from institutional identity.

- `RoleAssignment` controls what a user can access and manage.
- `User.institutionCategory` personalizes content, dashboards, game scenarios, reporting segments, and recommendations.
- `Department` groups users for campaigns, reporting, and delegated management.

Suggested institutional category values:

- `STUDENT`
- `LECTURER`
- `ADMIN_STAFF`
- `IT_STAFF`
- `MANAGEMENT`
- `EXECUTIVE`
- `EXTERNAL_AUDITOR`

Tenant admins can provision users manually or import them in bulk. Import records should capture file metadata, imported row counts, validation errors, and the admin who performed the import.

## CyberModStore Content Model

Platform-owned CyberModStore modules should be stored separately from tenant-owned extracted copies.

- Platform content uses `isPlatform = true` and no tenant owner.
- Tenant-created or extracted content includes `tenant_id`.
- Extracted content keeps a reference to the source platform module when applicable.
- AI-generated tailoring creates draft records that require human review before publishing.

Useful content metadata:

- topic
- difficulty
- estimated duration
- target institutional categories
- risk tags
- content type
- source module
- review status

## Game and Cyber Chips Model

Cyber Chips are the game life/energy system.

Recommended fields:

- `User.cyberChips`
- `User.lastCyberChipRegeneratedAt`
- tenant-level maximum chip count
- tenant-level regeneration interval
- `CyberChipLedger` for chip earned/spent/regenerated events

Game sessions should store:

- tenant
- user
- stage
- topic
- outcome
- score
- stars
- XP earned
- chips consumed
- boosters used
- mistakes
- risk signals
- started and completed timestamps

## Key Design Rules

- Never query tenant-owned data without tenant context.
- Keep global platform content separate from tenant-created content.
- Store branding settings separately from tenant account metadata.
- Preserve audit logs even if related users are deactivated.
- Use soft deletion for users, content, campaigns, and simulations where audit history matters.

## Recommended Indexes

- `users(tenant_id, email)`
- `users(tenant_id, institution_category)`
- `departments(tenant_id, name)`
- `content_modules(tenant_id, status)`
- `content_modules(topic, status, is_platform)`
- `content_extractions(tenant_id, source_module_id)`
- `campaigns(tenant_id, status, start_date)`
- `assessment_results(tenant_id, user_id, created_at)`
- `risk_scores(tenant_id, user_id, topic)`
- `game_sessions(tenant_id, user_id, created_at)`
- `game_sessions(tenant_id, topic, outcome)`
- `feedback_tickets(tenant_id, status, created_at)`
- `audit_logs(tenant_id, created_at)`

## Migration Starting Point

See `backend/prisma/schema.prisma` for the ORM schema and `database/migrations/001_initial_schema.sql` for a readable SQL outline.
