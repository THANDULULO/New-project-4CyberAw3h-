-- AlterTable
ALTER TABLE "TenantBranding" ADD COLUMN     "cosignerName" TEXT,
ADD COLUMN     "cosignerTitle" TEXT,
ADD COLUMN     "signatureUrl" TEXT,
ADD COLUMN     "signerName" TEXT,
ADD COLUMN     "signerTitle" TEXT;

-- CreateTable
CREATE TABLE "Certificate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "programmeLabel" TEXT NOT NULL,
    "riskScoreAtIssue" INTEGER NOT NULL,
    "thresholdUsed" INTEGER NOT NULL,
    "issuedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Certificate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Certificate_tenantId_createdAt_idx" ON "Certificate"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Certificate_tenantId_userId_programmeLabel_key" ON "Certificate"("tenantId", "userId", "programmeLabel");

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
