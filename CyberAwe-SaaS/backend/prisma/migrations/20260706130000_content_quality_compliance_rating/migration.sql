-- Add learner module ratings table
CREATE TABLE "ContentModuleRating" (
  "id"        TEXT         NOT NULL,
  "tenantId"  TEXT         NOT NULL,
  "userId"    TEXT         NOT NULL,
  "moduleId"  TEXT         NOT NULL,
  "rating"    INTEGER      NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentModuleRating_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContentModuleRating_rating_check" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "ContentModuleRating_tenantId_userId_moduleId_key"
  ON "ContentModuleRating"("tenantId", "userId", "moduleId");

CREATE INDEX "ContentModuleRating_moduleId_idx" ON "ContentModuleRating"("moduleId");

ALTER TABLE "ContentModuleRating"
  ADD CONSTRAINT "ContentModuleRating_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ContentModuleRating_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ContentModuleRating_moduleId_fkey"
    FOREIGN KEY ("moduleId") REFERENCES "ContentModule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill compliance tags on existing platform modules by topic keywords
-- POPIA (South African Personal Information Protection Act)
UPDATE "ContentModule" SET "riskTags" = array_append("riskTags", 'compliance:POPIA')
WHERE "isPlatform" = true
  AND NOT ('compliance:POPIA' = ANY("riskTags"))
  AND (
    lower("topic") LIKE '%privacy%' OR lower("topic") LIKE '%data%'
    OR lower("topic") LIKE '%breach%' OR lower("topic") LIKE '%healthcare%'
    OR lower("topic") LIKE '%personal information%'
  );

-- ISO 27001 — Information Security Management
UPDATE "ContentModule" SET "riskTags" = array_append("riskTags", 'compliance:ISO27001')
WHERE "isPlatform" = true
  AND NOT ('compliance:ISO27001' = ANY("riskTags"))
  AND (
    lower("topic") LIKE '%phishing%' OR lower("topic") LIKE '%password%'
    OR lower("topic") LIKE '%mfa%' OR lower("topic") LIKE '%incident%'
    OR lower("topic") LIKE '%ransomware%' OR lower("topic") LIKE '%email%'
    OR lower("topic") LIKE '%device%' OR lower("topic") LIKE '%remote%'
    OR lower("topic") LIKE '%physical%' OR lower("topic") LIKE '%insider%'
    OR lower("topic") LIKE '%cloud%' OR lower("topic") LIKE '%supply chain%'
    OR lower("topic") LIKE '%social engineering%' OR lower("topic") LIKE '%usb%'
  );

-- GDPR (General Data Protection Regulation — EU/international)
UPDATE "ContentModule" SET "riskTags" = array_append("riskTags", 'compliance:GDPR')
WHERE "isPlatform" = true
  AND NOT ('compliance:GDPR' = ANY("riskTags"))
  AND (
    lower("topic") LIKE '%privacy%' OR lower("topic") LIKE '%data%'
    OR lower("topic") LIKE '%breach%' OR lower("topic") LIKE '%personal information%'
  );

-- NIST CSF (Cybersecurity Framework)
UPDATE "ContentModule" SET "riskTags" = array_append("riskTags", 'compliance:NIST-CSF')
WHERE "isPlatform" = true
  AND NOT ('compliance:NIST-CSF' = ANY("riskTags"))
  AND (
    lower("topic") LIKE '%phishing%' OR lower("topic") LIKE '%password%'
    OR lower("topic") LIKE '%ransomware%' OR lower("topic") LIKE '%incident%'
    OR lower("topic") LIKE '%mfa%' OR lower("topic") LIKE '%zero trust%'
  );
