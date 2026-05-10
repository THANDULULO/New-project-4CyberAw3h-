-- CreateEnum
CREATE TYPE "InstitutionCategory" AS ENUM ('STUDENT', 'LECTURER', 'ADMIN_STAFF', 'IT_STAFF', 'MANAGEMENT', 'EXECUTIVE', 'EXTERNAL_AUDITOR');

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('MODULE', 'QUIZ', 'SIMULATION', 'GAME_BRIEF', 'POLICY');

-- CreateEnum
CREATE TYPE "AiDraftType" AS ENUM ('CONTENT_TAILORING', 'ADAPTIVE_QUIZ', 'REMEDIATION_PLAN');

-- CreateEnum
CREATE TYPE "AiDraftStatus" AS ENUM ('DRAFT', 'REVIEW', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "GameOutcome" AS ENUM ('PASSED', 'FAILED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "CyberChipEventType" AS ENUM ('SPENT', 'REGENERATED', 'AWARDED', 'ADJUSTED');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED');

-- DropIndex
DROP INDEX "ContentModule_topic_idx";

-- AlterTable
ALTER TABLE "ContentModule" ADD COLUMN     "contentType" "ContentType" NOT NULL DEFAULT 'MODULE',
ADD COLUMN     "difficulty" TEXT NOT NULL DEFAULT 'FOUNDATIONAL',
ADD COLUMN     "estimatedMinutes" INTEGER,
ADD COLUMN     "riskTags" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "sourceModuleId" TEXT,
ADD COLUMN     "summary" TEXT,
ADD COLUMN     "targetCategories" "InstitutionCategory"[] DEFAULT ARRAY[]::"InstitutionCategory"[];

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "cyberChipRegenMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "maxCyberChips" INTEGER NOT NULL DEFAULT 5;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "institutionCategory" "InstitutionCategory" NOT NULL DEFAULT 'STUDENT',
ADD COLUMN     "lastCyberChipRegeneratedAt" TIMESTAMP(3),
ALTER COLUMN "cyberChips" SET DEFAULT 5;

-- CreateTable
CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'system',
    "notificationsEmail" BOOLEAN NOT NULL DEFAULT true,
    "notificationsInApp" BOOLEAN NOT NULL DEFAULT true,
    "soundEnabled" BOOLEAN NOT NULL DEFAULT true,
    "musicEnabled" BOOLEAN NOT NULL DEFAULT true,
    "reducedMotion" BOOLEAN NOT NULL DEFAULT false,
    "language" TEXT NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentExtraction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceModuleId" TEXT NOT NULL,
    "tenantModuleId" TEXT NOT NULL,
    "extractedById" TEXT,
    "extractionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentExtraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiDraft" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "moduleId" TEXT,
    "createdById" TEXT,
    "reviewedById" TEXT,
    "draftType" "AiDraftType" NOT NULL,
    "status" "AiDraftStatus" NOT NULL DEFAULT 'DRAFT',
    "prompt" TEXT NOT NULL,
    "output" JSONB NOT NULL,
    "reviewNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameStage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "title" TEXT NOT NULL,
    "world" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "levelNumber" INTEGER NOT NULL,
    "difficulty" TEXT NOT NULL DEFAULT 'FOUNDATIONAL',
    "objectives" JSONB NOT NULL,
    "maxMoves" INTEGER,
    "chipCostOnFail" INTEGER NOT NULL DEFAULT 1,
    "xpReward" INTEGER NOT NULL DEFAULT 50,
    "isPlatform" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stageId" TEXT,
    "topic" TEXT NOT NULL,
    "outcome" "GameOutcome" NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "stars" INTEGER NOT NULL DEFAULT 0,
    "xpEarned" INTEGER NOT NULL DEFAULT 0,
    "chipsConsumed" INTEGER NOT NULL DEFAULT 0,
    "boostersUsed" JSONB,
    "mistakes" JSONB,
    "riskSignals" JSONB,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CyberChipLedger" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "eventType" "CyberChipEventType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CyberChipLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserImport" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdById" TEXT,
    "fileName" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "importedRows" INTEGER NOT NULL DEFAULT 0,
    "failedRows" INTEGER NOT NULL DEFAULT 0,
    "validationErrors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserImport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaqEntry" (
    "id" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'USER',
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "topic" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FaqEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackTicket" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserPreference_userId_key" ON "UserPreference"("userId");

-- CreateIndex
CREATE INDEX "ContentExtraction_tenantId_sourceModuleId_idx" ON "ContentExtraction"("tenantId", "sourceModuleId");

-- CreateIndex
CREATE UNIQUE INDEX "ContentExtraction_tenantId_tenantModuleId_key" ON "ContentExtraction"("tenantId", "tenantModuleId");

-- CreateIndex
CREATE INDEX "AiDraft_tenantId_status_draftType_idx" ON "AiDraft"("tenantId", "status", "draftType");

-- CreateIndex
CREATE INDEX "AiDraft_moduleId_idx" ON "AiDraft"("moduleId");

-- CreateIndex
CREATE INDEX "GameStage_tenantId_topic_idx" ON "GameStage"("tenantId", "topic");

-- CreateIndex
CREATE UNIQUE INDEX "GameStage_tenantId_world_levelNumber_key" ON "GameStage"("tenantId", "world", "levelNumber");

-- CreateIndex
CREATE INDEX "GameSession_tenantId_userId_createdAt_idx" ON "GameSession"("tenantId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "GameSession_tenantId_topic_outcome_idx" ON "GameSession"("tenantId", "topic", "outcome");

-- CreateIndex
CREATE INDEX "CyberChipLedger_tenantId_userId_createdAt_idx" ON "CyberChipLedger"("tenantId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "CyberChipLedger_tenantId_eventType_createdAt_idx" ON "CyberChipLedger"("tenantId", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "UserImport_tenantId_createdAt_idx" ON "UserImport"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "FaqEntry_audience_isActive_idx" ON "FaqEntry"("audience", "isActive");

-- CreateIndex
CREATE INDEX "FeedbackTicket_tenantId_status_createdAt_idx" ON "FeedbackTicket"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ContentModule_topic_status_isPlatform_idx" ON "ContentModule"("topic", "status", "isPlatform");

-- CreateIndex
CREATE INDEX "ContentModule_sourceModuleId_idx" ON "ContentModule"("sourceModuleId");

-- CreateIndex
CREATE INDEX "User_tenantId_institutionCategory_idx" ON "User"("tenantId", "institutionCategory");

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentModule" ADD CONSTRAINT "ContentModule_sourceModuleId_fkey" FOREIGN KEY ("sourceModuleId") REFERENCES "ContentModule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentModule" ADD CONSTRAINT "ContentModule_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentExtraction" ADD CONSTRAINT "ContentExtraction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentExtraction" ADD CONSTRAINT "ContentExtraction_sourceModuleId_fkey" FOREIGN KEY ("sourceModuleId") REFERENCES "ContentModule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentExtraction" ADD CONSTRAINT "ContentExtraction_tenantModuleId_fkey" FOREIGN KEY ("tenantModuleId") REFERENCES "ContentModule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiDraft" ADD CONSTRAINT "AiDraft_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiDraft" ADD CONSTRAINT "AiDraft_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "ContentModule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiDraft" ADD CONSTRAINT "AiDraft_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiDraft" ADD CONSTRAINT "AiDraft_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameStage" ADD CONSTRAINT "GameStage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameSession" ADD CONSTRAINT "GameSession_stageId_fkey" FOREIGN KEY ("stageId") REFERENCES "GameStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CyberChipLedger" ADD CONSTRAINT "CyberChipLedger_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CyberChipLedger" ADD CONSTRAINT "CyberChipLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserImport" ADD CONSTRAINT "UserImport_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserImport" ADD CONSTRAINT "UserImport_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
