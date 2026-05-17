# CyberAw3h Page Build Plan

## Route Groups

- `/` public CyberAw3h entry point.
- `/login` institutional sign-in.
- `/app/*` authenticated user experience for students, lecturers, staff, management, and other institutional members.
- `/admin/*` tenant admin console.
- `/platform/*` CyberAw3h platform-owner console.

## Phase 1 - User Experience

Build enough of the normal user experience to prove that CyberAw3h is not an exposed admin prototype.

Pages:

- `/app/dashboard`: personal risk, Cyber Chips, XP, assigned actions, adaptive focus.
- `/app/training`: assigned modules and recommended learning.
- `/app/game`: CyberAw3h game launcher and Cyber Chips status.
- `/app/simulations`: assigned phishing/social-engineering simulations.
- `/app/profile`: identity, role, category, badges, progress.
- `/app/faq-feedback`: help content and feedback submission surface.
- `/app/settings`: theme, notifications, accessibility, sound, motion, and account preferences.

## Phase 2 - Tenant Admin Experience

- User import and provisioning.
- Department management.
- CyberModStore browsing, extraction, AI tailoring, and assignment.
- Campaign management.
- Analytics and reports.
- Tenant branding, gamification, and policy settings.

## Page Development Workflow

Build one page/workflow at a time, but connect each page to the real data model as early as possible.

Recommended cycle:

1. Define the page purpose and the user role that owns it.
2. Build the visible page layout.
3. Add the page's backend endpoint or service contract.
4. Connect the page to real or seeded data.
5. Add validation, empty states, loading states, and permission behavior.
6. Update documentation and implementation log.
7. Run typecheck and build before moving on.

This keeps the system demonstrable at every stage and avoids creating many attractive but disconnected screens.

The recommended page order is:

1. Tenant admin user import and provisioning.
2. Tenant admin departments.
3. Platform-owner CyberModStore management. Completed first functional pass on 2026-05-11.
4. Tenant admin CyberModStore browsing and extraction. Completed first functional pass on 2026-05-11.
5. Tenant content tailoring and AI draft review. Completed first functional pass on 2026-05-12.
6. Campaign assignment. Completed first functional pass on 2026-05-12.
7. User training completion. Completed first functional pass on 2026-05-12.
8. Quiz flow. Completed first functional pass on 2026-05-12.
9. Cyber Chips and game session logging. Completed first functional pass on 2026-05-12.
10. Phaser game integration. Completed first playable match-3 slice on 2026-05-12.
11. Risk scoring and adaptive recommendations. Completed first backend engine pass on 2026-05-16.
12. AI quiz generation. Completed first draft-only workflow pass on 2026-05-16.

Engines, algorithms, and AI should be built after their page workflows exist, because the workflows reveal exactly what data the engines must produce and consume. The quiz flow already stores weak topic signals so the later adaptive engine can use real assessment evidence instead of mock data.

## CyberModStore Ownership

CyberModStore has two levels:

- CyberAw3h platform admins manage the master content store.
- Tenant admins browse the master store, extract approved content into their tenant library, tailor it, and assign it.

Platform admins should be able to:

- Add new awareness modules.
- Add quiz templates.
- Add simulation templates.
- Tag content by topic, risk, institutional category, difficulty, and source.
- Mark content as draft, review, published, or archived.
- Record source references such as OWASP, CISA, NIST, Microsoft Security, Google security advisories, vendor reports, and institution-specific policies.
- Review and approve AI-assisted content before it becomes available.

Tenant admins should not directly modify the master CyberModStore. They should extract a copy, customize the tenant-owned copy, and then assign it to their users.

For current/trending cyber topics, CyberAw3h should store source metadata and review status. Automated or AI-assisted summaries must remain drafts until a CyberAw3h platform admin or authorized content author approves them.

## Phase 3 - Game and Intelligence

- Phaser 3 game integration. Completed first playable match-3 slice on 2026-05-12.
- Cyber Chips regeneration and ledger endpoints. Completed first functional pass on 2026-05-12.
- Game session logging. Completed first functional pass on 2026-05-12.
- Risk scoring from assessment, quiz, game, and simulation behavior. Completed first backend engine pass on 2026-05-16.
- Adaptive quiz generation workflow. Completed first draft-only workflow pass on 2026-05-16.

## Presentation Defense Notes

- Users do not self-register. Tenant admins provision them manually, by import, or later through SSO/SCIM.
- Login is institutional authentication, required because the platform stores risk, progress, and organizational analytics.
- Normal users see `/app`; tenant admins see `/admin`; platform owners see `/platform`.
- Navigation is generated from authorization context so admin tools are not exposed to normal users.
