-- GameStage: explicit link to the specific quiz/content module a stage is paired with
ALTER TABLE "GameStage" ADD COLUMN "linkedContentModuleId" TEXT;

CREATE INDEX "GameStage_linkedContentModuleId_idx" ON "GameStage"("linkedContentModuleId");

ALTER TABLE "GameStage" ADD CONSTRAINT "GameStage_linkedContentModuleId_fkey"
  FOREIGN KEY ("linkedContentModuleId") REFERENCES "ContentModule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
