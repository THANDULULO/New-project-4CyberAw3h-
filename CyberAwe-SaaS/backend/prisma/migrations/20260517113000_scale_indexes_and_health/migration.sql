-- Scale indexes for production-sized tenant workspaces.
CREATE INDEX IF NOT EXISTS "User_tenantId_status_createdAt_idx" ON "User"("tenantId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "User_tenantId_status_departmentId_idx" ON "User"("tenantId", "status", "departmentId");

CREATE INDEX IF NOT EXISTS "UserSession_tenantId_lastSeenAt_idx" ON "UserSession"("tenantId", "lastSeenAt");
CREATE INDEX IF NOT EXISTS "UserSession_tenantId_revokedAt_expiresAt_idx" ON "UserSession"("tenantId", "revokedAt", "expiresAt");

CREATE INDEX IF NOT EXISTS "Notification_tenantId_userId_dismissedAt_createdAt_idx" ON "Notification"("tenantId", "userId", "dismissedAt", "createdAt");

CREATE INDEX IF NOT EXISTS "CampaignAssignment_tenantId_userId_completedAt_idx" ON "CampaignAssignment"("tenantId", "userId", "completedAt");
CREATE INDEX IF NOT EXISTS "CampaignAssignment_tenantId_campaignId_completedAt_idx" ON "CampaignAssignment"("tenantId", "campaignId", "completedAt");

CREATE INDEX IF NOT EXISTS security_events_tenant_outcome_created_at_idx
    ON audit.security_events (tenant_id, outcome, created_at DESC);

CREATE INDEX IF NOT EXISTS security_events_tenant_target_created_at_idx
    ON audit.security_events (tenant_id, target_type, created_at DESC);
