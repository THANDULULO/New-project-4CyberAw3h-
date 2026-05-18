-- Add first-class simulation behavior records for adaptive risk scoring.
ALTER TYPE "AiDraftType" ADD VALUE IF NOT EXISTS 'SIMULATION_SCENARIO';

CREATE TYPE "SimulationAction" AS ENUM (
  'CLICKED_LINK',
  'REPORTED',
  'IGNORED',
  'SUBMITTED_CREDENTIALS'
);

CREATE TYPE "SimulationAttemptStatus" AS ENUM (
  'ASSIGNED',
  'STARTED',
  'COMPLETED',
  'EXPIRED'
);

CREATE TABLE "SimulationTemplate" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT,
  "title" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "difficulty" TEXT NOT NULL DEFAULT 'FOUNDATIONAL',
  "scenario" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "riskTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
  "isPlatform" BOOLEAN NOT NULL DEFAULT false,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SimulationTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SimulationAttempt" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "status" "SimulationAttemptStatus" NOT NULL DEFAULT 'ASSIGNED',
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "outcome" "SimulationAction",
  "riskDelta" INTEGER NOT NULL DEFAULT 0,
  "feedback" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SimulationAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SimulationEvent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "attemptId" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "action" "SimulationAction" NOT NULL,
  "topic" TEXT NOT NULL,
  "riskDelta" INTEGER NOT NULL,
  "riskScore" INTEGER NOT NULL,
  "recommendation" TEXT NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SimulationEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SimulationTemplate_tenantId_status_idx" ON "SimulationTemplate"("tenantId", "status");
CREATE INDEX "SimulationTemplate_topic_status_isPlatform_idx" ON "SimulationTemplate"("topic", "status", "isPlatform");
CREATE INDEX "SimulationAttempt_tenantId_userId_status_assignedAt_idx" ON "SimulationAttempt"("tenantId", "userId", "status", "assignedAt");
CREATE INDEX "SimulationAttempt_tenantId_templateId_status_idx" ON "SimulationAttempt"("tenantId", "templateId", "status");
CREATE INDEX "SimulationAttempt_tenantId_completedAt_idx" ON "SimulationAttempt"("tenantId", "completedAt");
CREATE INDEX "SimulationEvent_tenantId_userId_createdAt_idx" ON "SimulationEvent"("tenantId", "userId", "createdAt");
CREATE INDEX "SimulationEvent_tenantId_topic_createdAt_idx" ON "SimulationEvent"("tenantId", "topic", "createdAt");
CREATE INDEX "SimulationEvent_tenantId_action_createdAt_idx" ON "SimulationEvent"("tenantId", "action", "createdAt");

ALTER TABLE "SimulationTemplate" ADD CONSTRAINT "SimulationTemplate_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SimulationAttempt" ADD CONSTRAINT "SimulationAttempt_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SimulationAttempt" ADD CONSTRAINT "SimulationAttempt_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SimulationAttempt" ADD CONSTRAINT "SimulationAttempt_templateId_fkey"
  FOREIGN KEY ("templateId") REFERENCES "SimulationTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SimulationEvent" ADD CONSTRAINT "SimulationEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SimulationEvent" ADD CONSTRAINT "SimulationEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SimulationEvent" ADD CONSTRAINT "SimulationEvent_attemptId_fkey"
  FOREIGN KEY ("attemptId") REFERENCES "SimulationAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SimulationEvent" ADD CONSTRAINT "SimulationEvent_templateId_fkey"
  FOREIGN KEY ("templateId") REFERENCES "SimulationTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
