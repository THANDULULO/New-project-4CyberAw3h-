# CyberAw3h Privacy Notice — DRAFT, NOT LEGALLY REVIEWED

> **This is an engineering-authored draft, not a published policy.** It is factually accurate to what the system actually does as of the date below, written so a lawyer has a real starting point instead of a blank page. It must be reviewed and approved by qualified legal counsel — and the specific gaps marked `[LEGAL DECISION NEEDED]` below must be resolved — before this is published anywhere a real user can see it, and before it is treated as your actual privacy notice under POPIA, GDPR, or any other law.

Last updated: 2026-07-21
Owner: CyberAw3h project team (drafted by engineering; requires legal sign-off)
Audience: prospective tenant customers' legal/compliance reviewers, and eventually end users (learners, admins) once approved
Scope: describes personal data handling for CyberAw3h as the system is actually built today. Cross-references `docs/data-protection-note.md` (technical detail) and `docs/known-limitations.md` (open gaps).

## Who this covers, and an important structural note

**[LEGAL DECISION NEEDED]** CyberAw3h is a B2B SaaS product: your organization (the "tenant" — a university, bank, or company) signs up, and its employees/students/members use the platform. In most SaaS arrangements like this, **the tenant organization is the data controller** (or "responsible party" under POPIA) for its members' personal data, and **CyberAw3h is the data processor** (or "operator") acting on the tenant's instructions. This draft is written from that assumption, but the actual controller/processor split, and whether a Data Processing Agreement exists between CyberAw3h and each tenant, is a legal determination that has not yet been made. Until it is, do not represent this relationship as settled to a prospective customer.

## What we collect

| Category | Examples | Why |
| --- | --- | --- |
| Identity data | Name, email, department, role, institutional category | To create your account and route you to the right training and permissions |
| Authentication data | Password hash (never plaintext), or Microsoft identity linkage for SSO-provisioned accounts | To let you sign in securely |
| Learning activity | Quiz attempts and scores, training completions, baseline assessment answers | To assign and track your organization's awareness training |
| Simulated-phishing activity | Which simulated emails you opened, clicked, or reported | To measure and improve real-world phishing resilience |
| Game activity | Mission outcomes, scores, in-game choices | Same purpose as simulations, via a game-based training format |
| Derived risk scores | A per-topic score summarizing the above evidence | To personalize your training path and give your organization's admins an aggregate risk picture |
| Technical/security logs | IP address, user agent, session timestamps, actions taken in the admin console | To secure the platform and maintain a tamper-evident audit trail (see "Audit logs" below — this category has a specific retention limitation) |

We do not collect payment information (billing isn't built yet), and the marketing site does not use third-party analytics or advertising trackers — we checked.

## Why we process this data

**[LEGAL DECISION NEEDED — lawful basis]** The likely lawful bases are: performance of your organization's contract with CyberAw3h, your organization's legitimate interest in workforce/student cybersecurity awareness, and/or an employment or institutional relationship between you and the tenant organization. Whether any of this requires your individual consent (versus resting on your organization's own basis for requiring the training) depends on your jurisdiction and needs a legal determination — this draft does not assume consent has been or needs to be collected, and no consent-capture mechanism currently exists in the product.

## Who we share it with

- **Your own organization's authorized administrators** — that's the point of the product; they assigned your training and see your progress and risk evidence.
- **We do not sell personal data, and we do not share it across tenants.** Tenant isolation is enforced at the application and database level (see `docs/security-architecture.md` section 2) — another organization's admin cannot see your data.
- **Infrastructure sub-processors**: the platform runs on Microsoft Azure (hosting, database, secrets). **[LEGAL DECISION NEEDED]** A documented sub-processor list and the underlying agreements with Azure (and any future Brevo/email provider) should be compiled here once finalized.

## How long we keep it

**Honestly: there is currently no automated retention or deletion schedule.** Data persists until an admin deactivates or erases an account (see "Your rights" below). This is a real, disclosed gap — see `docs/known-limitations.md` — not a hidden one. **[LEGAL DECISION NEEDED]** Your organization should set an actual retention period (e.g., "erase N months after an employee leaves") once decided; the technical erasure mechanism to enforce it already exists (below).

### Audit logs — a specific, deliberate exception

Security audit events (logins, permission changes, exports, etc.) are stored append-only and cannot be altered or deleted, by design — this is what makes them trustworthy as tamper-evident security evidence (see `docs/security-architecture.md` section 3). This means that **erasing your account (below) removes your name and email from your user profile, but historical audit entries from before the erasure keep the email address that was active at the time of each action.** This is a common, generally accepted exception to erasure rights for security/legal-obligation purposes, but it is disclosed here rather than glossed over.

## Your rights

These are implemented in the product today, not just promised:

- **Right of access / data portability**: sign in, go to your Profile page, and click "Download my data." You'll get a JSON file with your profile, risk scores, training/quiz history, simulation and game activity, and notifications.
- **Right to erasure**: ask your organization's administrator to erase your account. This anonymizes your name and email (replacing them with an untraceable placeholder) and signs you out permanently. Behavioral/training records stay in the system in anonymized form so your organization's aggregate reporting stays accurate, but they're no longer linked to your identity. See the audit-log exception above for the one place this doesn't reach.
- **Right to correction**: ask your administrator to update your profile details, or update them yourself in Settings where self-editable.
- **Right to object / restrict processing**: **[LEGAL DECISION NEEDED]** no dedicated "object to processing" workflow exists yet beyond erasure; if your legal basis requires supporting a narrower objection right, that needs to be designed.

## Security measures (summary)

JWT-based sessions with server-side revocation, hashed refresh tokens, tenant-scoped data access enforced at both the application and database layer, rate limiting and lockouts on authentication endpoints, and an append-only hash-chained audit log. Full detail in `docs/security-architecture.md`; honest gaps (no row-level security yet, no SIEM export, Redis-backed throttling now confirmed live) are in `docs/known-limitations.md`.

## Where your data is stored

Azure, with a documented preference for the South Africa North region (see `docs/production-deployment-checklist.md`) when available. **[LEGAL DECISION NEEDED]** If any tenant or its members are based outside South Africa, cross-border transfer mechanisms need to be assessed — not yet done.

## Children's data

**[LEGAL DECISION NEEDED]** CyberAw3h is used in university settings where some students may be minors in some jurisdictions. Whether special handling is required has not been assessed.

## Contact

**[LEGAL DECISION NEEDED]** No designated privacy contact, information officer, or DPO is named yet — required in most jurisdictions before this can be published for real.

---

**Reminder: this document is a draft.** Every `[LEGAL DECISION NEEDED]` marker above is a real open item, not boilerplate caution. Do not remove this reminder or the markers until each one has been resolved by someone qualified to resolve it.
