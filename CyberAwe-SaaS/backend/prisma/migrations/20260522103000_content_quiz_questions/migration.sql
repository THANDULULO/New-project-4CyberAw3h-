CREATE TABLE "ContentQuizQuestion" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT,
  "moduleId" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "riskTag" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "options" JSONB NOT NULL,
  "correctOptionId" TEXT NOT NULL,
  "explanation" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ContentQuizQuestion_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ContentQuizQuestion" ADD CONSTRAINT "ContentQuizQuestion_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ContentQuizQuestion" ADD CONSTRAINT "ContentQuizQuestion_moduleId_fkey"
  FOREIGN KEY ("moduleId") REFERENCES "ContentModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "ContentQuizQuestion_tenantId_moduleId_sortOrder_idx"
  ON "ContentQuizQuestion"("tenantId", "moduleId", "sortOrder");

CREATE INDEX "ContentQuizQuestion_moduleId_idx"
  ON "ContentQuizQuestion"("moduleId");
