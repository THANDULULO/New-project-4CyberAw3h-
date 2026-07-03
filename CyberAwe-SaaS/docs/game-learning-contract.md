# CyberAw3h Game Learning Contract

CyberAw3h treats the game as a behavior-learning layer, not a separate entertainment feature. The game must produce explainable, bounded, server-validated signals that can feed adaptive training, simulations, learner recommendations, and admin analytics.

## Contract Version

Current version: `game-learning-contract-v1`

The contract is implemented in:

- `backend/src/modules/game/gameLearningContract.ts`
- `frontend/src/game/gameTypes.ts`
- `backend/prisma/schema.prisma` through `GameSession` and `GameTelemetryEvent`

## Behavior Areas

Game telemetry maps actions into these behavior areas:

- `credential_hygiene`
- `phishing_detection`
- `malware_handling`
- `data_protection`
- `incident_reporting`
- `access_control`
- `social_engineering`

The stage topic is the primary mapping source. A game mode may pass a behavior explicitly, but the backend still infers one when it is missing.

## Telemetry Events

The game may submit up to 150 telemetry events when completing a session:

- `TILE_MATCHED`
- `RISK_TILE_CLICKED`
- `LEVEL_RETRIED`
- `SECURE_CHOICE_SELECTED`
- `RISKY_CHOICE_SELECTED`
- `SECURE_ACTION_SELECTED`
- `RISKY_ACTION_SELECTED`
- `WARNING_IGNORED`
- `HINT_USED`
- `BOOSTER_USED`
- `OBJECTIVE_COMPLETED`
- `OBJECTIVE_FAILED`
- `MISTAKE_MADE`
- `MISSION_ABANDONED`

Each event includes:

- `type`
- `topic`
- `behavior`
- `severity`: `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL`
- `timestampOffsetMs`
- `details`

`SECURE_ACTION_SELECTED` and `RISKY_ACTION_SELECTED` remain supported for backward compatibility, but new game modes should prefer `SECURE_CHOICE_SELECTED` and `RISKY_CHOICE_SELECTED`.

## Persistence

The backend stores two layers of evidence:

- `GameSession.telemetryEvents`: the session-level summary used for backward compatibility and quick inspection.
- `GameTelemetryEvent`: normalized event rows with tenant, user, session, stage, behavior, topic, event type, severity, timestamp offset, risk delta, reason, and details.

The normalized rows are the durable analytics source for admin reporting, department behavior rollups, future export jobs, and higher-scale game intelligence.

## Scoring Rules

The server owns final scoring. The client may submit gameplay facts, but the backend computes:

- server score
- stars
- XP
- chip consumption
- behavior summary
- risk signals

Telemetry risk is capped so repeated gameplay events cannot create extreme risk movement in one session. Risk movement is used as evidence, not as punishment.

## Adaptive Engine Use

Game sessions affect the adaptive engine in two ways:

- Session outcome evidence: passed, failed, abandoned, score, stars, and mistakes.
- Behavior telemetry evidence: risky choices, ignored warnings, secure actions, hints, boosters, and objective outcomes.

The adaptive engine reads persisted game `riskSignals` when available and adjusts game-derived topic risk within a bounded range.

## Quiz-Linked Assist Mode

Stages compute a client-facing `relatedQuizPassed` flag (topic-matched against the learner's passed `QuizAttempt` records) so the frontend can run an easier mission configuration — more time, more mistake tolerance, an early-unlocked hint — until the learner has passed the quiz covering that topic.

This is a difficulty and onboarding aid only, not a scoring exemption:

- Assist state is computed live from existing quiz/campaign relations; it is not persisted on the session and does not add a new column to `GameSession` or `GameStage`.
- The server-owned scoring rules below are unaffected by assist mode. A pass earned in assist mode is recorded and reported the same as any other pass.
- Assist mode intentionally never reveals the literal answer token for a stage (e.g. the word to spell, the correct triage decision) inside the linked quiz. Doing so would let a "pass" be gamed by recall rather than recognition, which would corrupt the risk-score evidence this contract exists to protect.

**Known limitation:** topic matching is an exact (case-insensitive) string match between `GameStage.topic` and `ContentModule.topic` / baseline topics. Of the 84 distinct game stage topics in the current seed data, only about 15 have any matching quiz or baseline content - the rest (mostly advanced/niche topics like "Nation-State Cyber Warfare" or "Cyber Mastery Certification") have no way to ever satisfy `relatedQuizPassed`, so those stages will always show the assist nudge and run in Easier Mode regardless of player skill. Not addressed yet - flagged here so it isn't lost.

## Enterprise Requirements

- Rewards remain server-owned.
- A session can only be completed once.
- The backend validates telemetry shape and limits event volume.
- The backend persists normalized telemetry rows for queryable evidence.
- Risk impact is capped and explainable.
- Admin reports should describe behavior areas, not raw internal event noise.
- Future game modes must use the same telemetry contract before they affect adaptive recommendations.
