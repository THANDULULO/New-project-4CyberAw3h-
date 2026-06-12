-- Add SimulationRun model and link attempts to runs for multi-stage campaign support

CREATE TABLE "SimulationRun" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SimulationRun_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SimulationAttempt" ADD COLUMN "runId" TEXT;
ALTER TABLE "SimulationAttempt" ADD COLUMN "stageIndex" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "SimulationRun" ADD CONSTRAINT "SimulationRun_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SimulationAttempt" ADD CONSTRAINT "SimulationAttempt_runId_fkey"
  FOREIGN KEY ("runId") REFERENCES "SimulationRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "SimulationRun_tenantId_idx" ON "SimulationRun"("tenantId");
CREATE INDEX "SimulationAttempt_runId_idx" ON "SimulationAttempt"("runId");
