-- AuditLog: index by action type for admin filtering
CREATE INDEX IF NOT EXISTS "AuditLog_tenantId_action_createdAt_idx"
  ON "AuditLog"("tenantId", "action", "createdAt");

-- AuditLog: index by actor for per-user audit trails
CREATE INDEX IF NOT EXISTS "AuditLog_tenantId_actorUserId_createdAt_idx"
  ON "AuditLog"("tenantId", "actorUserId", "createdAt");

-- SimulationRun: index by runType for filtering REMEDIATION vs CAMPAIGN runs
CREATE INDEX IF NOT EXISTS "SimulationRun_tenantId_runType_createdAt_idx"
  ON "SimulationRun"("tenantId", "runType", "createdAt");
