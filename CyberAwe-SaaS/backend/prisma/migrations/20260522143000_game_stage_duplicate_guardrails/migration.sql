-- Remove duplicate platform stages before adding the partial unique index.
-- The canonical seed ids are kept when present; otherwise the oldest row wins.
WITH ranked_platform_stages AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY world, "levelNumber"
      ORDER BY
        CASE
          WHEN id IN (
            'password-fortress-001',
            'password-fortress-002',
            'phishing-bay-001',
            'phishing-bay-002',
            'malware-mines-001',
            'data-breach-zone-001',
            'firewall-forge-001',
            'social-engineering-001',
            'cloud-vault-001',
            'zero-trust-gate-001',
            'incident-command-001',
            'breach-storm-001'
          ) THEN 0
          ELSE 1
        END,
        "createdAt",
        id
    ) AS rank
  FROM "GameStage"
  WHERE "tenantId" IS NULL AND "isPlatform" = true
)
DELETE FROM "GameStage"
WHERE id IN (
  SELECT id
  FROM ranked_platform_stages
  WHERE rank > 1
);

CREATE UNIQUE INDEX IF NOT EXISTS "GameStage_platform_world_levelNumber_key"
ON "GameStage"("world", "levelNumber")
WHERE "tenantId" IS NULL AND "isPlatform" = true;
