-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "audienceCategory" "InstitutionCategory",
ADD COLUMN     "audienceDepartmentId" TEXT,
ADD COLUMN     "audienceRole" "Role",
ADD COLUMN     "contentModuleId" TEXT,
ADD COLUMN     "description" TEXT;

-- CreateIndex
CREATE INDEX "Campaign_tenantId_contentModuleId_idx" ON "Campaign"("tenantId", "contentModuleId");

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_contentModuleId_fkey" FOREIGN KEY ("contentModuleId") REFERENCES "ContentModule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
