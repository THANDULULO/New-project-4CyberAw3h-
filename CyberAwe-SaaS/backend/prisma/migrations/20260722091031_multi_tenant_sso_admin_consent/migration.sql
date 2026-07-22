/*
  Warnings:

  - You are about to drop the column `azureClientId` on the `TenantSsoConfig` table. All the data in the column will be lost.
  - You are about to drop the column `azureClientSecret` on the `TenantSsoConfig` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "Tenant_stripeCustomerId_key";

-- DropIndex
DROP INDEX "Tenant_stripeSubscriptionId_key";

-- AlterTable
ALTER TABLE "ContentModuleRating" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "TenantSsoConfig" DROP COLUMN "azureClientId",
DROP COLUMN "azureClientSecret";

-- CreateTable
CREATE TABLE "SsoAdminConsentState" (
    "id" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SsoAdminConsentState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SsoAdminConsentState_state_key" ON "SsoAdminConsentState"("state");

-- AddForeignKey
ALTER TABLE "SsoAdminConsentState" ADD CONSTRAINT "SsoAdminConsentState_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
