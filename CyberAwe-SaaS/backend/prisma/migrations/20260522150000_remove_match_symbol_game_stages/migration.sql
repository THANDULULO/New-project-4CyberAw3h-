WITH match_symbol_stages AS (
  SELECT id
  FROM "GameStage"
  WHERE objectives @> '[{"mode":"MATCH3"}]'::jsonb
)
UPDATE "GameSession"
SET "stageId" = NULL
WHERE "stageId" IN (SELECT id FROM match_symbol_stages);

WITH match_symbol_stages AS (
  SELECT id
  FROM "GameStage"
  WHERE objectives @> '[{"mode":"MATCH3"}]'::jsonb
)
UPDATE "GameTelemetryEvent"
SET "stageId" = NULL
WHERE "stageId" IN (SELECT id FROM match_symbol_stages);

DELETE FROM "GameStage"
WHERE objectives @> '[{"mode":"MATCH3"}]'::jsonb;
