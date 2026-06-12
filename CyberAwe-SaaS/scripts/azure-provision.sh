#!/usr/bin/env bash
# =============================================================================
# CyberAw3h — Azure infrastructure provisioning
# Run once to stand up every Azure resource needed for the pilot.
#
# Prerequisites:
#   - Azure CLI installed: https://learn.microsoft.com/cli/azure/install-azure-cli
#   - Logged in: az login
#   - Sufficient subscription permissions (Contributor on the subscription)
#
# Usage:
#   chmod +x scripts/azure-provision.sh
#   ./scripts/azure-provision.sh
#
# After this script completes it prints the GitHub secrets you must add to the
# repository. Keep that output — do not commit it.
# =============================================================================

set -euo pipefail

# ── Configuration — edit these before running ───────────────────────────────
SUBSCRIPTION_ID=""          # Leave blank to use your default subscription
LOCATION="southafricanorth" # Change only if SKUs are unavailable in this region
PREFIX="cyberaw3h"          # All resource names are derived from this

# PostgreSQL credentials — change before running
DB_ADMIN_USER="cyberaw3hadmin"
DB_ADMIN_PASSWORD="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9!@#' | head -c 28)Aa1!"

# Redis auth (Azure generates a key, but we store the connection string below)
# JWT secret for production
JWT_SECRET="$(openssl rand -base64 48)"

# ── Derived names ────────────────────────────────────────────────────────────
RG="${PREFIX}-rg"
ACR_NAME="${PREFIX}acr"                    # must be globally unique, alphanumeric
LOG_WORKSPACE="${PREFIX}-logs"
APPINSIGHTS="${PREFIX}-insights"
KV_NAME="${PREFIX}-kv"                     # must be globally unique
POSTGRES_SERVER="${PREFIX}-db"
REDIS_NAME="${PREFIX}-redis"
ACA_ENV="${PREFIX}-env"
BACKEND_APP="${PREFIX}-backend"
FRONTEND_APP="${PREFIX}-frontend"
POSTGRES_DB="cyberaw3h"

# ── Colours ─────────────────────────────────────────────────────────────────
GREEN="\033[0;32m"; YELLOW="\033[1;33m"; CYAN="\033[0;36m"; NC="\033[0m"
info()    { echo -e "${CYAN}[INFO]${NC} $*"; }
success() { echo -e "${GREEN}[OK]${NC}   $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC} $*"; }

# ── Subscription ─────────────────────────────────────────────────────────────
if [ -n "$SUBSCRIPTION_ID" ]; then
  az account set --subscription "$SUBSCRIPTION_ID"
fi
SUBSCRIPTION_ID=$(az account show --query id -o tsv)
info "Using subscription: $SUBSCRIPTION_ID"

# ── 1. Resource Group ────────────────────────────────────────────────────────
info "Creating resource group: $RG"
az group create --name "$RG" --location "$LOCATION" -o none
success "Resource group ready"

# ── 2. Log Analytics Workspace ───────────────────────────────────────────────
info "Creating Log Analytics workspace"
az monitor log-analytics workspace create \
  --resource-group "$RG" \
  --workspace-name "$LOG_WORKSPACE" \
  --location "$LOCATION" \
  -o none
LOG_WORKSPACE_ID=$(az monitor log-analytics workspace show \
  --resource-group "$RG" \
  --workspace-name "$LOG_WORKSPACE" \
  --query customerId -o tsv)
LOG_WORKSPACE_KEY=$(az monitor log-analytics workspace get-shared-keys \
  --resource-group "$RG" \
  --workspace-name "$LOG_WORKSPACE" \
  --query primarySharedKey -o tsv)
success "Log Analytics ready"

# ── 3. Application Insights ──────────────────────────────────────────────────
info "Creating Application Insights"
az monitor app-insights component create \
  --app "$APPINSIGHTS" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --workspace "$LOG_WORKSPACE" \
  -o none
APPINSIGHTS_KEY=$(az monitor app-insights component show \
  --app "$APPINSIGHTS" \
  --resource-group "$RG" \
  --query instrumentationKey -o tsv)
success "App Insights ready"

# ── 4. Container Registry ────────────────────────────────────────────────────
info "Creating Azure Container Registry: $ACR_NAME"
az acr create \
  --resource-group "$RG" \
  --name "$ACR_NAME" \
  --sku Basic \
  --location "$LOCATION" \
  --admin-enabled true \
  -o none
ACR_SERVER="${ACR_NAME}.azurecr.io"
ACR_PASSWORD=$(az acr credential show --name "$ACR_NAME" --query "passwords[0].value" -o tsv)
success "ACR ready: $ACR_SERVER"

# ── 5. PostgreSQL Flexible Server ────────────────────────────────────────────
info "Creating PostgreSQL Flexible Server (this takes ~5 min)..."
az postgres flexible-server create \
  --resource-group "$RG" \
  --name "$POSTGRES_SERVER" \
  --location "$LOCATION" \
  --admin-user "$DB_ADMIN_USER" \
  --admin-password "$DB_ADMIN_PASSWORD" \
  --sku-name "Standard_B2ms" \
  --tier "Burstable" \
  --storage-size 32 \
  --version 16 \
  --public-access 0.0.0.0 \
  -o none
az postgres flexible-server db create \
  --resource-group "$RG" \
  --server-name "$POSTGRES_SERVER" \
  --database-name "$POSTGRES_DB" \
  -o none
DATABASE_URL="postgresql://${DB_ADMIN_USER}:${DB_ADMIN_PASSWORD}@${POSTGRES_SERVER}.postgres.database.azure.com:5432/${POSTGRES_DB}?sslmode=require"
success "PostgreSQL ready: ${POSTGRES_SERVER}.postgres.database.azure.com"

# ── 6. Azure Cache for Redis ─────────────────────────────────────────────────
info "Creating Azure Cache for Redis (this takes ~10 min)..."
az redis create \
  --resource-group "$RG" \
  --name "$REDIS_NAME" \
  --location "$LOCATION" \
  --sku Basic \
  --vm-size C0 \
  -o none
REDIS_HOST="${REDIS_NAME}.redis.cache.windows.net"
REDIS_KEY=$(az redis list-keys --resource-group "$RG" --name "$REDIS_NAME" --query primaryKey -o tsv)
REDIS_URL="rediss://:${REDIS_KEY}@${REDIS_HOST}:6380"
success "Redis ready: $REDIS_HOST"

# ── 7. Key Vault ─────────────────────────────────────────────────────────────
info "Creating Key Vault: $KV_NAME"
az keyvault create \
  --resource-group "$RG" \
  --name "$KV_NAME" \
  --location "$LOCATION" \
  --sku standard \
  -o none

# Store all secrets in Key Vault
az keyvault secret set --vault-name "$KV_NAME" --name "database-url"    --value "$DATABASE_URL"   -o none
az keyvault secret set --vault-name "$KV_NAME" --name "redis-url"       --value "$REDIS_URL"       -o none
az keyvault secret set --vault-name "$KV_NAME" --name "jwt-secret"      --value "$JWT_SECRET"      -o none
az keyvault secret set --vault-name "$KV_NAME" --name "acr-password"    --value "$ACR_PASSWORD"    -o none
success "Key Vault ready, secrets stored"

# ── 8. Container Apps Environment ────────────────────────────────────────────
info "Creating Container Apps Environment"
az containerapp env create \
  --resource-group "$RG" \
  --name "$ACA_ENV" \
  --location "$LOCATION" \
  --logs-workspace-id "$LOG_WORKSPACE_ID" \
  --logs-workspace-key "$LOG_WORKSPACE_KEY" \
  -o none
success "Container Apps Environment ready"

# ── 9. Backend Container App (initial placeholder image) ────────────────────
info "Creating backend Container App"
az containerapp create \
  --resource-group "$RG" \
  --environment "$ACA_ENV" \
  --name "$BACKEND_APP" \
  --image "mcr.microsoft.com/azuredocs/containerapps-helloworld:latest" \
  --registry-server "$ACR_SERVER" \
  --registry-username "$ACR_NAME" \
  --registry-password "$ACR_PASSWORD" \
  --ingress external \
  --target-port 4000 \
  --min-replicas 1 \
  --max-replicas 3 \
  --cpu 0.5 \
  --memory 1.0Gi \
  --env-vars \
    "NODE_ENV=production" \
    "API_PORT=4000" \
    "DATABASE_URL=secretref:database-url" \
    "JWT_SECRET=secretref:jwt-secret" \
    "AUTH_THROTTLE_STORE=redis" \
    "REDIS_URL=secretref:redis-url" \
    "RUN_MIGRATIONS=true" \
    "SEED_DATABASE=false" \
    "TRUST_PROXY_HOPS=1" \
    "REQUEST_BODY_LIMIT=100kb" \
  --secrets \
    "database-url=${DATABASE_URL}" \
    "jwt-secret=${JWT_SECRET}" \
    "redis-url=${REDIS_URL}" \
  -o none

BACKEND_FQDN=$(az containerapp show \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)
BACKEND_URL="https://${BACKEND_FQDN}"
success "Backend Container App ready: $BACKEND_URL"

# Update FRONTEND_URL now we know the backend URL
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "FRONTEND_URL=https://placeholder-update-after-frontend-deploy" \
  -o none

# ── 10. Frontend Container App ────────────────────────────────────────────────
info "Creating frontend Container App"
az containerapp create \
  --resource-group "$RG" \
  --environment "$ACA_ENV" \
  --name "$FRONTEND_APP" \
  --image "mcr.microsoft.com/azuredocs/containerapps-helloworld:latest" \
  --registry-server "$ACR_SERVER" \
  --registry-username "$ACR_NAME" \
  --registry-password "$ACR_PASSWORD" \
  --ingress external \
  --target-port 80 \
  --min-replicas 1 \
  --max-replicas 3 \
  --cpu 0.25 \
  --memory 0.5Gi \
  --env-vars "BACKEND_URL=${BACKEND_URL}" \
  -o none

FRONTEND_FQDN=$(az containerapp show \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)
FRONTEND_URL="https://${FRONTEND_FQDN}"
success "Frontend Container App ready: $FRONTEND_URL"

# Update backend FRONTEND_URL now we know the real frontend URL
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "FRONTEND_URL=${FRONTEND_URL}" \
  -o none

# ── 11. Service Principal for GitHub Actions ──────────────────────────────────
info "Creating service principal for GitHub Actions"
SP_JSON=$(az ad sp create-for-rbac \
  --name "cyberaw3h-github-actions" \
  --role Contributor \
  --scopes "/subscriptions/${SUBSCRIPTION_ID}/resourceGroups/${RG}" \
  --sdk-auth)
success "Service principal created"

# ── Output ────────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo -e "${GREEN}  PROVISIONING COMPLETE — Add these as GitHub repository secrets${NC}"
echo -e "${GREEN}═══════════════════════════════════════════════════════════════${NC}"
echo ""
echo "Go to: GitHub repo → Settings → Secrets and variables → Actions → New repository secret"
echo ""
echo "Secret name              Value"
echo "──────────────────────── ──────────────────────────────────────────"
echo "AZURE_CREDENTIALS        $(echo $SP_JSON | tr -d '\n')"
echo "AZURE_RESOURCE_GROUP     $RG"
echo "ACR_NAME                 $ACR_NAME"
echo "BACKEND_APP_NAME         $BACKEND_APP"
echo "FRONTEND_APP_NAME        $FRONTEND_APP"
echo "DATABASE_URL             $DATABASE_URL"
echo ""
echo -e "${YELLOW}Additional secrets to add manually (fill in your own values):${NC}"
echo ""
echo "ANTHROPIC_API_KEY        <your Anthropic API key>"
echo "ALERT_WEBHOOK_URL        <your Slack/Discord webhook URL>"
echo "SMTP_HOST                smtp.gmail.com"
echo "SMTP_PORT                587"
echo "SMTP_SECURE              false"
echo "SMTP_USER                <your Gmail address>"
echo "SMTP_PASSWORD            <your Gmail App Password>"
echo "EMAIL_FROM               <your Gmail address>"
echo "MICROSOFT_CLIENT_ID      <from Azure App Registration>"
echo "MICROSOFT_TENANT_ID      <from Azure App Registration>"
echo "MICROSOFT_CLIENT_SECRET  <from Azure App Registration>"
echo "MICROSOFT_REDIRECT_URI   ${BACKEND_URL}/api/auth/sso/microsoft/callback"
echo ""
echo -e "${CYAN}Live URLs:${NC}"
echo "  Frontend:  $FRONTEND_URL"
echo "  Backend:   $BACKEND_URL"
echo "  Health:    ${BACKEND_URL}/api/health/ready"
echo ""
echo -e "${YELLOW}Next step: push to main and GitHub Actions will build and deploy the real images.${NC}"
echo ""
