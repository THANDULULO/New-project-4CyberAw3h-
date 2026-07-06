-- Add billing plan and subscription fields to Tenant
CREATE TYPE "PlanTier" AS ENUM ('TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE');
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED');

ALTER TABLE "Tenant"
  ADD COLUMN "planTier"             "PlanTier"           NOT NULL DEFAULT 'TRIAL',
  ADD COLUMN "subscriptionStatus"   "SubscriptionStatus" NOT NULL DEFAULT 'TRIAL',
  ADD COLUMN "seatsTotal"           INTEGER              NOT NULL DEFAULT 25,
  ADD COLUMN "stripeCustomerId"     TEXT,
  ADD COLUMN "stripeSubscriptionId" TEXT,
  ADD COLUMN "trialEndsAt"          TIMESTAMP(3),
  ADD COLUMN "subscriptionRenewsAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Tenant_stripeCustomerId_key"     ON "Tenant"("stripeCustomerId");
CREATE UNIQUE INDEX "Tenant_stripeSubscriptionId_key" ON "Tenant"("stripeSubscriptionId");
