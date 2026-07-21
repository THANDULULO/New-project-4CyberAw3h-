# CyberAw3h Platform Owner Guide

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: CyberAw3h platform operators (the SaaS provider, not a tenant customer)
Scope: tenant/institution management, platform content, platform audit, and platform billing surface.
Prerequisites: a platform owner account (e.g. `owner@cyberaw3h.com`, workspace `cyberaw3h`). `PLATFORM_OWNER` cannot be self-assigned or assigned through any tenant-scoped API — it is a seed/operator-provisioned role by design (see `docs/security-architecture.md` section 1).

**Screenshot status:** written from the actual route map in `frontend/src/pages/platform/PlatformRoute.tsx`. Screenshots will be captured and embedded during the live deployment verification pass.

## Navigation Overview

After login you land on `/platform/tenants` (the default route). Available routes: Tenants, Analytics, Content Store, Audit, and Billing.

Note: earlier internal notes referred to this area as "`/platform/institutions`" — the current implemented route is `/platform/tenants`. Treat `/platform/tenants` as authoritative; if you see `/platform/institutions` referenced elsewhere, it's describing the same screen under an older working name.

## 1. Tenants (`/platform/tenants`)

The core platform-operator screen — every tenant organization on CyberAw3h (e.g. UMP, Aureon), with user/department/campaign/module/audit counts per tenant. This is where you prove CyberAw3h is a multi-tenant operator platform, not a single-institution deployment repurposed with a label.

## 2. Analytics (`/platform/analytics`)

Platform-wide analytics across all tenants — usage and engagement patterns at the operator level, distinct from any single tenant's `/admin/analytics` view.

## 3. Content Store (`/platform/content-store`)

Manage the CyberModStore catalog: platform-published training content that any tenant can browse and extract into their own library. This is the single content source tenants draw from, so quality/curation here matters — extracted copies preserve a link back to this source (see `docs/implementation-checklist.md` "Training, Content, and Notifications").

## 4. Audit (`/platform/audit`)

Platform-wide view of `audit.security_events` across every tenant — backed by `GET /api/tenants/platform/audit-log`. Unlike a tenant admin's `/admin/audit` (scoped to their own tenant), this view has no tenant boundary. Events are hash-chained and tamper-evident (see `docs/security-architecture.md` section 3).

## 5. Billing (`/platform/billing`)

Present in the route map, but billing/subscription management is explicitly deferred scope (P2) per `docs/product-viability-readiness-checklist.md`. Do not present this as functional in a live demo.

## What a Platform Owner Session Should Prove

From `docs/production-validation-path.md` "Platform Owner" section:

1. Sign in as the platform owner.
2. Open `/platform/tenants` → confirm each tenant shows real user/department/campaign/module/audit counts, not placeholder zeros.
3. Open `/platform/content-store` → confirm published content exists for tenants to extract.
4. Open `/platform/audit` → confirm platform and tenant activity is visible with event hashes.

Pass signal: the platform owner can see multi-tenant operations without any learner/admin surface leaking into the platform route, and without needing to "become" a tenant to see what's happening inside it.

## Known Limitations Relevant to Platform Owners

See `docs/known-limitations.md` for the full register. Most relevant here: billing/subscription management is not implemented (deferred P2); centralized audit export/SIEM sink for cross-tenant audit data doesn't exist yet; schema-per-tenant/database-per-tenant isolation tiers described in `docs/security-architecture.md` are not implemented — current isolation is shared-schema with application- and trigger-enforced tenant scoping.
