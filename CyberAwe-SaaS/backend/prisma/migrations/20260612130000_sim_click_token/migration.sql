-- Add click tracking to simulation attempts

ALTER TABLE "SimulationAttempt" ADD COLUMN "clickToken" TEXT;
ALTER TABLE "SimulationAttempt" ADD COLUMN "clickedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "SimulationAttempt_clickToken_key" ON "SimulationAttempt"("clickToken");
