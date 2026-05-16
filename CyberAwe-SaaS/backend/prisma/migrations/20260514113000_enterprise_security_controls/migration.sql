-- Enterprise security controls:
-- 1. Store security events outside the app-owned public tables.
-- 2. Make the event stream append-only at the database layer.
-- 3. Keep enough request context for SOC 2-style evidence queries.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS audit;

CREATE TABLE IF NOT EXISTS audit.security_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT,
    actor_user_id TEXT,
    actor_email TEXT,
    actor_roles TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT,
    outcome TEXT NOT NULL DEFAULT 'SUCCESS',
    source_ip TEXT,
    user_agent TEXT,
    request_id TEXT,
    reason TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    previous_hash TEXT,
    event_hash TEXT NOT NULL UNIQUE,
    schema_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT security_events_outcome_check CHECK (outcome IN ('SUCCESS', 'FAILURE', 'DENIED'))
);

CREATE INDEX IF NOT EXISTS security_events_tenant_created_at_idx
    ON audit.security_events (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS security_events_actor_created_at_idx
    ON audit.security_events (actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS security_events_action_created_at_idx
    ON audit.security_events (action, created_at DESC);

CREATE INDEX IF NOT EXISTS security_events_target_idx
    ON audit.security_events (target_type, target_id);

CREATE OR REPLACE FUNCTION audit.prevent_security_event_mutation()
RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit.security_events is append-only; updates and deletes are not allowed';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS prevent_security_event_update ON audit.security_events;
CREATE TRIGGER prevent_security_event_update
    BEFORE UPDATE ON audit.security_events
    FOR EACH ROW
    EXECUTE FUNCTION audit.prevent_security_event_mutation();

DROP TRIGGER IF EXISTS prevent_security_event_delete ON audit.security_events;
CREATE TRIGGER prevent_security_event_delete
    BEFORE DELETE ON audit.security_events
    FOR EACH ROW
    EXECUTE FUNCTION audit.prevent_security_event_mutation();

-- Tenant relationship guardrails. These triggers make accidental cross-tenant
-- joins fail at write time instead of becoming quiet data-isolation defects.

CREATE OR REPLACE FUNCTION public.enforce_user_department_tenant()
RETURNS trigger AS $$
BEGIN
    IF NEW."departmentId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "Department"
        WHERE id = NEW."departmentId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'User department must belong to the same tenant';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_user_department_tenant ON "User";
CREATE TRIGGER enforce_user_department_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "departmentId" ON "User"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_user_department_tenant();

CREATE OR REPLACE FUNCTION public.enforce_role_assignment_tenant()
RETURNS trigger AS $$
BEGIN
    IF NEW."tenantId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "User"
        WHERE id = NEW."userId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'Role assignment tenant must match user tenant';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_role_assignment_tenant ON "RoleAssignment";
CREATE TRIGGER enforce_role_assignment_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId" ON "RoleAssignment"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_role_assignment_tenant();

CREATE UNIQUE INDEX IF NOT EXISTS role_assignment_global_user_role_key
    ON "RoleAssignment" ("userId", "role")
    WHERE "tenantId" IS NULL;

CREATE OR REPLACE FUNCTION public.enforce_campaign_tenant()
RETURNS trigger AS $$
BEGIN
    IF NEW."contentModuleId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "ContentModule"
        WHERE id = NEW."contentModuleId"
          AND "tenantId" = NEW."tenantId"
          AND "isPlatform" = false
    ) THEN
        RAISE EXCEPTION 'Campaign content module must be a tenant-owned module for the same tenant';
    END IF;

    IF NEW."audienceDepartmentId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "Department"
        WHERE id = NEW."audienceDepartmentId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'Campaign audience department must belong to the same tenant';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_campaign_tenant ON "Campaign";
CREATE TRIGGER enforce_campaign_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "contentModuleId", "audienceDepartmentId" ON "Campaign"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_campaign_tenant();

CREATE OR REPLACE FUNCTION public.enforce_campaign_assignment_tenant()
RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "Campaign"
        WHERE id = NEW."campaignId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'Campaign assignment campaign must belong to the same tenant';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM "User"
        WHERE id = NEW."userId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'Campaign assignment user must belong to the same tenant';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_campaign_assignment_tenant ON "CampaignAssignment";
CREATE TRIGGER enforce_campaign_assignment_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "campaignId", "userId" ON "CampaignAssignment"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_campaign_assignment_tenant();

CREATE OR REPLACE FUNCTION public.enforce_user_owned_signal_tenant()
RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "User"
        WHERE id = NEW."userId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'User-owned signal must belong to the same tenant as the user';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_assessment_result_tenant ON "AssessmentResult";
CREATE TRIGGER enforce_assessment_result_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId" ON "AssessmentResult"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_user_owned_signal_tenant();

DROP TRIGGER IF EXISTS enforce_risk_score_tenant ON "RiskScore";
CREATE TRIGGER enforce_risk_score_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId" ON "RiskScore"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_user_owned_signal_tenant();

DROP TRIGGER IF EXISTS enforce_game_session_tenant ON "GameSession";
CREATE TRIGGER enforce_game_session_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId" ON "GameSession"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_user_owned_signal_tenant();

DROP TRIGGER IF EXISTS enforce_cyber_chip_ledger_tenant ON "CyberChipLedger";
CREATE TRIGGER enforce_cyber_chip_ledger_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId" ON "CyberChipLedger"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_user_owned_signal_tenant();

DROP TRIGGER IF EXISTS enforce_feedback_ticket_tenant ON "FeedbackTicket";
CREATE TRIGGER enforce_feedback_ticket_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId" ON "FeedbackTicket"
    FOR EACH ROW
    WHEN (NEW."userId" IS NOT NULL)
    EXECUTE FUNCTION public.enforce_user_owned_signal_tenant();

CREATE OR REPLACE FUNCTION public.enforce_quiz_attempt_tenant()
RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "User"
        WHERE id = NEW."userId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'Quiz attempt user must belong to the same tenant';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM "CampaignAssignment"
        WHERE id = NEW."assignmentId" AND "tenantId" = NEW."tenantId" AND "userId" = NEW."userId"
    ) THEN
        RAISE EXCEPTION 'Quiz attempt assignment must belong to the same tenant and user';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_quiz_attempt_tenant ON "QuizAttempt";
CREATE TRIGGER enforce_quiz_attempt_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "userId", "assignmentId" ON "QuizAttempt"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_quiz_attempt_tenant();

CREATE OR REPLACE FUNCTION public.enforce_content_extraction_tenant()
RETURNS trigger AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "ContentModule"
        WHERE id = NEW."sourceModuleId" AND "isPlatform" = true
    ) THEN
        RAISE EXCEPTION 'Content extraction source must be platform content';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM "ContentModule"
        WHERE id = NEW."tenantModuleId" AND "tenantId" = NEW."tenantId" AND "isPlatform" = false
    ) THEN
        RAISE EXCEPTION 'Content extraction tenant module must belong to the same tenant';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_content_extraction_tenant ON "ContentExtraction";
CREATE TRIGGER enforce_content_extraction_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "sourceModuleId", "tenantModuleId" ON "ContentExtraction"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_content_extraction_tenant();

CREATE OR REPLACE FUNCTION public.enforce_ai_draft_tenant()
RETURNS trigger AS $$
BEGIN
    IF NEW."moduleId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "ContentModule"
        WHERE id = NEW."moduleId" AND "tenantId" = NEW."tenantId"
    ) THEN
        RAISE EXCEPTION 'AI draft module must belong to the same tenant';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_ai_draft_tenant ON "AiDraft";
CREATE TRIGGER enforce_ai_draft_tenant
    BEFORE INSERT OR UPDATE OF "tenantId", "moduleId" ON "AiDraft"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_ai_draft_tenant();
