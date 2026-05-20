CREATE TYPE "AuthProvider" AS ENUM ('PASSWORD', 'MICROSOFT_ENTRA');

ALTER TABLE "User"
  ADD COLUMN "authProvider" "AuthProvider" NOT NULL DEFAULT 'PASSWORD',
  ADD COLUMN "externalId" TEXT,
  ADD COLUMN "invitedAt" TIMESTAMP(3),
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

CREATE INDEX "User_tenantId_authProvider_idx" ON "User"("tenantId", "authProvider");
CREATE INDEX "User_tenantId_authProvider_externalId_idx" ON "User"("tenantId", "authProvider", "externalId");
