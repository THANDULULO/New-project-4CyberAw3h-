-- Simulations by core topic: tag each scenario with one of the five topics, add a format
-- and a content column for the non-email scenarios, and let answers be recorded as
-- safe or risky choices. The scenario content itself is kept in code
-- (modules/phishing/coreScenarios.ts) and applied when the API starts.

-- AlterEnum (new values are only added; nothing uses them inside this migration)
ALTER TYPE "SimulationAction" ADD VALUE IF NOT EXISTS 'SAFE_CHOICE';
ALTER TYPE "SimulationAction" ADD VALUE IF NOT EXISTS 'RISKY_CHOICE';

-- CreateEnum
DO $$
BEGIN
  CREATE TYPE "SimulationFormat" AS ENUM ('EMAIL', 'PROMPT', 'FILE_SHARE', 'REPORT', 'DEVICE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

-- AlterTable
ALTER TABLE "SimulationTemplate"
  ADD COLUMN IF NOT EXISTS "topicKey" TEXT,
  ADD COLUMN IF NOT EXISTS "format" "SimulationFormat" NOT NULL DEFAULT 'EMAIL',
  ADD COLUMN IF NOT EXISTS "content" JSONB;

-- Backfill topicKey for scenarios that already exist, from their free-text topic.
UPDATE "SimulationTemplate"
SET "topicKey" = CASE
  WHEN lower("topic") ~ 'phish|social engineering' THEN 'phishing'
  WHEN lower("topic") ~ 'password|mfa|account security' THEN 'passwords'
  WHEN lower("topic") ~ 'data|privacy' THEN 'data'
  WHEN lower("topic") ~ 'incident|report' THEN 'reporting'
  WHEN lower("topic") ~ 'device|browsing' THEN 'devices'
  ELSE NULL
END
WHERE "topicKey" IS NULL;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SimulationTemplate_topicKey_status_idx" ON "SimulationTemplate"("topicKey", "status");
