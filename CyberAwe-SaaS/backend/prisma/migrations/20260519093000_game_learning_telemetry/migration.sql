-- Persist behavior-level game telemetry so gameplay can feed adaptive risk with explainable evidence.
ALTER TABLE "GameSession" ADD COLUMN "telemetryEvents" JSONB;
