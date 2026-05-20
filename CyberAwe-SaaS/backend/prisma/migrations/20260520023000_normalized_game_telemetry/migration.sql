-- Store gameplay telemetry as queryable evidence rows while preserving the existing session-level summary JSON.
CREATE TABLE "GameTelemetryEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "stageId" TEXT,
    "sequence" INTEGER NOT NULL,
    "eventType" TEXT NOT NULL,
    "behavior" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'LOW',
    "timestampOffsetMs" INTEGER NOT NULL DEFAULT 0,
    "riskDelta" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameTelemetryEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GameTelemetryEvent_sessionId_sequence_key" ON "GameTelemetryEvent"("sessionId", "sequence");
CREATE INDEX "GameTelemetryEvent_tenantId_userId_createdAt_idx" ON "GameTelemetryEvent"("tenantId", "userId", "createdAt");
CREATE INDEX "GameTelemetryEvent_tenantId_sessionId_idx" ON "GameTelemetryEvent"("tenantId", "sessionId");
CREATE INDEX "GameTelemetryEvent_tenantId_behavior_createdAt_idx" ON "GameTelemetryEvent"("tenantId", "behavior", "createdAt");
CREATE INDEX "GameTelemetryEvent_tenantId_topic_eventType_createdAt_idx" ON "GameTelemetryEvent"("tenantId", "topic", "eventType", "createdAt");

ALTER TABLE "GameTelemetryEvent"
    ADD CONSTRAINT "GameTelemetryEvent_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GameTelemetryEvent"
    ADD CONSTRAINT "GameTelemetryEvent_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GameTelemetryEvent"
    ADD CONSTRAINT "GameTelemetryEvent_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GameTelemetryEvent"
    ADD CONSTRAINT "GameTelemetryEvent_stageId_fkey"
    FOREIGN KEY ("stageId") REFERENCES "GameStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION public.enforce_game_telemetry_event_tenant()
RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "User"
        WHERE id = NEW."userId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'Game telemetry user must belong to the same tenant';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM "GameSession"
        WHERE id = NEW."sessionId" AND "tenantId" = NEW."tenantId" AND "userId" = NEW."userId"
    ) THEN
        RAISE EXCEPTION 'Game telemetry session must belong to the same tenant and user';
    END IF;

    IF NEW."stageId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "GameStage"
        WHERE id = NEW."stageId" AND ("tenantId" = NEW."tenantId" OR "tenantId" IS NULL)
    ) THEN
        RAISE EXCEPTION 'Game telemetry stage must belong to the same tenant or be a platform stage';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_game_telemetry_event_tenant ON "GameTelemetryEvent";
CREATE TRIGGER enforce_game_telemetry_event_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId", "sessionId", "stageId" ON "GameTelemetryEvent"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_game_telemetry_event_tenant();
