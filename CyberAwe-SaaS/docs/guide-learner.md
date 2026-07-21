# CyberAw3h Learner User Guide

Last updated: 2026-07-15
Owner: CyberAw3h project team
Audience: learners (end users of a tenant's awareness program)
Scope: dashboard, training, quiz, simulations, game, threat pulse, profile, notifications, FAQ, and settings — the full learner-facing experience.
Prerequisites: a learner account provisioned by your organization's admin (password-backed for pilot/test accounts, or Microsoft sign-in for Entra-provisioned institutional accounts once SSO validation is complete — see `docs/known-limitations.md`).

**Screenshot status:** written from the actual route map in `frontend/src/pages/app/UserRoute.tsx` and `docs/production-validation-path.md`'s learner walkthrough. Screenshots will be captured and embedded during the live deployment verification pass.

## Navigation Overview

After login you land on `/app/dashboard`. Available routes: Dashboard, Training, Simulations, Game, Threat Pulse, Profile, Notifications, FAQ/Feedback, Settings, and Baseline Assessment.

## 1. Dashboard (`/app/dashboard`)

Your home screen: a resume banner for in-progress training, a completion streak, adaptive recommendations, Cyber Chips (the game's energy/life resource), XP, and your personal risk summary. If you're new, this starts sparse — recommendations get sharper as you complete the baseline assessment, quizzes, simulations, and game missions.

## 2. Baseline Assessment (`/app/baseline`)

A short cybersecurity knowledge/behavior assessment. Completing it produces your first topic-level risk scores and is usually the first thing a new learner should do — later quiz, simulation, and game evidence all layer on top of this baseline.

## 3. Training (`/app/training`)

Lists content assigned to you through campaigns. Open a module to read/complete it, then take its quiz at `/app/training/<id>/quiz`.

- **Quiz behavior:** questions are generated from the assigned module's title, topic, summary, and risk tags. On submit, your score, pass/fail status, and any weak topics are recorded and immediately feed your adaptive risk profile.

## 4. Simulations (`/app/simulations`)

Phishing/social-engineering simulation inbox. The flow is three phases: inbox → open a simulated email → reveal (were you right to trust/report it, and why). Every action you take here is recorded and feeds adaptive risk the same way quiz results do.

## 5. Game (`/app/game`)

The CyberAw3h game is a mission-based learning system, not just entertainment — every stage tracks telemetry (matches, risky-choice clicks, retries, secure vs. risky decisions) that contributes real risk signal.

- **Cyber Chips** are your lives/energy — a failed stage consumes one.
- **Quiz-assist mode:** if you haven't yet passed the related topic's quiz or baseline check, a stage runs in an eased "Easier Mode" — about 25% more time, one extra life of tolerance, and the hint mechanic unlocked early — with a non-blocking nudge toward the related Training quiz. The game never hard-blocks you; assist mode just makes an unfamiliar topic more forgiving.
- **Known limitation:** assist-mode topic matching is exact-string only. Most game stage topics don't yet have a matching quiz/baseline topic, so many stages always run in Easier Mode regardless of what you've studied — see `docs/known-limitations.md`.

## 6. Threat Pulse (`/app/threat-pulse`)

A live reflection of your current highest-risk topic based on all evidence collected so far (assessment, quiz, simulation, game).

## 7. Profile (`/app/profile`)

Badges earned, and account security: change your password here (with a strength meter) if you're on a password-backed account.

## 8. Notifications (`/app/notifications`)

In-app notifications for due dates, newly pushed content, simulations, and platform announcements. Delivery preferences (in-app vs. email) are set in Settings.

## 9. FAQ / Feedback (`/app/faq-feedback`)

Help content, plus a form to submit feedback to your tenant admin.

## 10. Settings (`/app/settings`)

Notification delivery preferences and account settings.

## A Complete Learner Session (What "Doing a Couple of Things" Looks Like)

This is the sequence used in `docs/production-validation-path.md`'s learner walkthrough and referenced by `docs/demo-script.md` Act 3 — useful as a checklist when validating a freshly imported/provisioned account:

1. Sign in → confirm you land on `/app/dashboard` with adaptive recommendations, Cyber Chips, XP, and personal risk visible.
2. Open `/app/training` → complete assigned training and its quiz.
3. Open `/app/simulations` → record at least one simulation action.
4. Open `/app/game` → start and complete a playable mission.
5. Open `/app/threat-pulse` → confirm it reflects your highest-risk topic.

Pass signal: your behavior visibly changes your own adaptive risk profile, and (from the admin side) shows up in tenant analytics and audit.

## Known Limitations Relevant to Learners

See `docs/known-limitations.md` for the full register. Most relevant here: Microsoft-provisioned institutional accounts can't sign in with a password until Entra SSO is live-validated; game leaderboards and richer anti-cheat controls aren't built yet; mobile gameplay layout/performance hasn't been validated on a real phone.
