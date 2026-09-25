-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "erasedAt" TIMESTAMP(3),
ADD COLUMN     "erasedReason" TEXT;
