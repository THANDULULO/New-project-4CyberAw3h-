-- Tenant.sector was added to schema.prisma without a migration, so databases built
-- from the migrations had no such column and every tenant lookup (including login)
-- returned a 500 (Prisma P2022). This adds it. The guards make it safe on a database
-- where the column already exists, for example one set up with `prisma db push`.

-- CreateEnum
DO $$
BEGIN
  CREATE TYPE "TenantSector" AS ENUM ('HIGHER_EDUCATION', 'FINANCIAL_SERVICES', 'HEALTHCARE', 'GOVERNMENT', 'CORPORATE', 'OTHER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END
$$;

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "sector" "TenantSector" NOT NULL DEFAULT 'HIGHER_EDUCATION';
