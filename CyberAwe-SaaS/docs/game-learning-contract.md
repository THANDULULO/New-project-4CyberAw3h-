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

## Enterprise Requirements

- Rewards remain server-owned.
- A session can only be completed once.
- The backend validates telemetry shape and limits event volume.
- The backend persists normalized telemetry rows for queryable evidence.
- Risk impact is capped and explainable.
- Admin reports should describe behavior areas, not raw internal event noise.
- Future game modes must use the same telemetry contract before they affect adaptive recommendations.
