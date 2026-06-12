-- Add push tracking, user ownership, and run type to SimulationRun

ALTER TABLE "SimulationRun" ADD COLUMN "pushId" TEXT;
ALTER TABLE "SimulationRun" ADD COLUMN "userId" TEXT;
ALTER TABLE "SimulationRun" ADD COLUMN "runType" TEXT NOT NULL DEFAULT 'CAMPAIGN';

CREATE INDEX "SimulationRun_tenantId_pushId_idx" ON "SimulationRun"("tenantId", "pushId");
CREATE INDEX "SimulationRun_tenantId_userId_idx" ON "SimulationRun"("tenantId", "userId");
