# CyberAw3h Pilot Production Workflow

This workflow moves the project away from seeded learner outcomes. The system should now prove value through real admin actions, real imports, real assignments, real learner attempts, and real reporting evidence.

## Clean pilot tenant

Seed creates a second organization for controlled testing:

- Workspace ID: `aureon`
- Organization: `Aureon Financial Services`
- Admin login: `security.admin@aureon.co.za`
- Admin password: `CyberAw3hAdmin!2026`
- Departments: `Finance`, `Human Resources`, `Information Technology`, `Operations`, `Customer Support`
- Logo: `/institutions/aureon-logo.svg`

The tenant starts with no campaigns, no assignments, no learner completions, no quiz attempts, no simulations, no game sessions, and no risk evidence. The only user created by seed is the tenant admin.

## Seed command

Run:

```bash
npm run db:seed --workspace backend
```

By default, the old adaptive demo personas are skipped and cleaned from the UMP tenant. That means reports and dashboards should not rely on scripted evidence.

Only use the old scripted evidence when you intentionally need it for a legacy demo:

```bash
SEED_LEGACY_DEMO_EVIDENCE=true npm run db:seed --workspace backend
```

To reset the Aureon pilot tenant back to a clean state, run the seed with:

```bash
RESET_AUREON_PILOT=true npm run db:seed --workspace backend
```

## User import

Use the CSV template:

```text
docs/templates/aureon-user-import-template.csv
```

It contains 20 employees across 5 departments, with Microsoft Entra-ready identities:

- 4 Finance users
- 4 Human Resources users
- 4 Information Technology users
- 4 Operations users
- 4 Customer Support users

The import does not include passwords. Imported users use `authProvider=MICROSOFT_ENTRA`, which matches the production direction: CyberAw3h should authenticate organization users through Microsoft Entra ID instead of storing imported passwords.

## Current SSO reality

The system is ready to store Entra-backed users, external IDs, departments, roles, and statuses. The Microsoft Entra OIDC code path now exists for SSO provider discovery, Microsoft authorization redirect, callback handling, token exchange, tenant SSO configuration, and CyberAw3h session creation.

The remaining gap is live production validation: the flow still needs to be tested against a real Azure App Registration with a real tenant ID, client ID, client secret, redirect URI, and provisioned Microsoft-backed user account.

Until that validation is complete:

- The admin can prove the import, department assignment, role assignment, campaign assignment, and reporting workflows.
- Imported Entra users should not password-login because no password is stored for them.
- For live team testing before Azure validation, use temporary manually provisioned password learners and document that Microsoft Entra sign-in is implemented but not externally validated.

## Source-backed awareness content

Platform content should be awareness-level, practical, and traceable to reliable sources. Current seed content is tagged with source metadata from:

- NIST Cybersecurity Basics: https://www.nist.gov/itl/smallbusinesscyber/cybersecurity-basics
- NIST Phishing guidance: https://www.nist.gov/itl/smallbusinesscyber/guidance-topic/phishing
- FTC Cybersecurity for Small Business: https://www.ftc.gov/business-guidance/small-businesses/cybersecurity
- Microsoft phishing guidance: https://support.microsoft.com/en-us/security/protect-yourself-from-phishing
- OWASP Top 10: https://owasp.org/www-project-top-ten/

Content must stay focused on behavior change:

- Recognize suspicious messages
- Verify links, attachments, senders, and login prompts
- Use strong authentication
- Protect sensitive data
- Report uncertainty quickly

## Real pilot flow

1. Seed the database.
2. Log in to workspace `aureon` as the tenant admin.
3. Import `docs/templates/aureon-user-import-template.csv`.
4. Confirm departments and users were created.
5. Choose source-backed content from the content library.
6. Create a campaign and assign training to departments or roles.
7. Learners complete assigned training, quizzes, simulations, and games.
8. Admin reviews progress, risk movement, topic weaknesses, game engagement, and compliance evidence.

## Current quiz workflow

Quizzes are currently created by assignment, not as standalone files.

1. Admin opens `Content Library`.
2. Admin extracts a CyberModStore module into the workspace library.
3. Admin opens `Campaigns`.
4. Admin creates a campaign using that workspace module.
5. Admin assigns the campaign to a department, role, or category.
6. Learner opens `Training`.
7. Learner opens the assigned module quiz.
8. The backend generates scenario questions from the module title, topic, summary, and risk tags.
9. When the learner submits, the score, weak topics, pass/fail status, and assignment completion evidence are stored.

There is also an admin-side `Create Quiz Draft` tool in the content library. That creates a reviewable draft for content authors. The active learner quiz is still generated from the assigned campaign module until the approved custom quiz-bank feature is implemented.

## Presentation framing

Say this clearly:

> "We no longer want to prove CyberAw3h with fake completed records. The clean pilot tenant starts at zero. We import real users, assign real awareness content, let users complete the work, and then the dashboards become evidence generated by actual behavior."

The next production milestones are:

- Microsoft Entra OIDC validation with a real Azure App Registration
- Content review and approval workflow
- Campaign assignment engine hardening
- Learner completion and risk scoring verification
- Admin reporting export for compliance evidence
