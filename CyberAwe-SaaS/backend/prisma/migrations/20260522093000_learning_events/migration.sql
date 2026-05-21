CREATE TYPE "LearningEventType" AS ENUM (
  'CONTENT_STARTED',
  'CONTENT_COMPLETED',
  'QUIZ_OPENED',
  'QUIZ_SUBMITTED',
  'SIMULATION_OPENED',
  'SIMULATION_ACTION',
  'GAME_STARTED',
  'GAME_COMPLETED',
  'AUDIO_BRIEFING_PLAYED'
);

CREATE TABLE "LearningEvent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "eventType" "LearningEventType" NOT NULL,
  "targetType" TEXT,
  "targetId" TEXT,
  "topic" TEXT,
  "durationSeconds" INTEGER,
  "riskSignal" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "LearningEvent_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "LearningEvent" ADD CONSTRAINT "LearningEvent_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LearningEvent" ADD CONSTRAINT "LearningEvent_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "LearningEvent_tenantId_eventType_createdAt_idx"
  ON "LearningEvent"("tenantId", "eventType", "createdAt");

CREATE INDEX "LearningEvent_tenantId_userId_createdAt_idx"
  ON "LearningEvent"("tenantId", "userId", "createdAt");

CREATE INDEX "LearningEvent_tenantId_topic_createdAt_idx"
  ON "LearningEvent"("tenantId", "topic", "createdAt");

CREATE INDEX "LearningEvent_tenantId_riskSignal_createdAt_idx"
  ON "LearningEvent"("tenantId", "riskSignal", "createdAt");
