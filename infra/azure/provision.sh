#!/usr/bin/env bash
# TripSplit on Azure — the web app, created or brought up to date.
# Re-runnable: what exists is updated, what is missing is made.
#
#   bash infra/azure/provision.sh
#
# Needs `az login`, and two files that are never committed:
#   - $SECRETS (default ../tripsplit-secrets/azure.env): AUTH_SECRET, and the
#     Neon addresses DATABASE_URL (pooled, "-pooler") and DATABASE_URL_UNPOOLED
#     (direct, used by the start-up migrations)
#   - .env.local: AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET, ANTHROPIC_API_KEY (each optional)
# No secret is printed: every command that could echo one runs with --output none.
#
# Built for efficient, low-cost public hosting:
#   - Azure App Service on the Free (F1) Linux plan, Node 24, HTTPS only, FTP
#     and password publishing off, started by scripts/azure/startup.sh (migrate,
#     then serve). F1 has no Always On: the app sleeps after ~20 idle minutes
#     and the next visit waits for it to start. F1 allows 60 CPU minutes a day.
#   - No health-check probe: it would call /api/health (a database query) every
#     minute, keeping both the app and the database awake around the clock.
#   - The database is Neon's free Postgres (see neon.ts). It scales to zero when
#     idle; the app closes idle connections after 20 s so it can.
# Until 8 Dec the database was Azure Database for PostgreSQL (B1ms) on a B1
# plan; moving to F1 + Neon took the cost from about US$30 a month to nothing.
set -euo pipefail
cd "$(dirname "$0")/../.."
# Git Bash would rewrite resource ids ("/subscriptions/…") into Windows paths.
export MSYS_NO_PATHCONV=1
# On Windows the CLI ends lines with a carriage return; strip it from everything.
az() { command az "$@" | tr -d '\r'; }

SUBSCRIPTION="${SUBSCRIPTION:-9f1432a8-85d6-4150-b5f6-7c25bfdba3c1}"
# The web app is in India South Central (Hyderabad). The group itself was made
# in Central India first, and a group cannot change region, so it stays there.
LOCATION="${LOCATION:-indiasouthcentral}"
RG_LOCATION=centralindia
RG=rg-tripsplit
APP=tripsplit-gdg
PLAN=asp-tripsplit
SKU="${SKU:-F1}"
TAGS=(app=tripsplit env=production)

SECRETS="${SECRETS:-../tripsplit-secrets/azure.env}"
[ -f "$SECRETS" ] || { echo "Missing $SECRETS (AUTH_SECRET, DATABASE_URL, DATABASE_URL_UNPOOLED)" >&2; exit 1; }
set -a; . "$SECRETS"; set +a
: "${AUTH_SECRET:?missing from $SECRETS}" "${DATABASE_URL:?missing from $SECRETS}" "${DATABASE_URL_UNPOOLED:?missing from $SECRETS}"

# One value from .env.local, without quotes; empty when absent.
local_env() { [ -f .env.local ] && sed -n "s/^$1=//p" .env.local | tail -1 | tr -d '\r' | sed 's/^"\(.*\)"$/\1/' || true; }

az account set --subscription "$SUBSCRIPTION"
step() { echo; echo "== $*"; }

step "Resource group $RG"
az group create -n "$RG" -l "$RG_LOCATION" --tags "${TAGS[@]}" --output none

# Always On and the health probe must be off before a plan can drop to F1.
if az webapp show -g "$RG" -n "$APP" --output none 2>/dev/null; then
  step "Web app $APP: Always On and health probe off (the Free plan allows neither)"
  az webapp config set -g "$RG" -n "$APP" --always-on false --generic-configurations '{"healthCheckPath": ""}' --output none
fi

step "App Service plan $PLAN ($SKU, one instance)"
if az appservice plan show -g "$RG" -n "$PLAN" --output none 2>/dev/null; then
  az appservice plan update -g "$RG" -n "$PLAN" --sku "$SKU" --output none
else
  az appservice plan create -g "$RG" -n "$PLAN" -l "$LOCATION" --is-linux --sku "$SKU" \
    --number-of-workers 1 --tags "${TAGS[@]}" --output none
fi

step "Web app $APP"
az webapp show -g "$RG" -n "$APP" --output none 2>/dev/null ||
  az webapp create -g "$RG" -n "$APP" -p "$PLAN" --runtime "NODE:24-lts" --tags "${TAGS[@]}" --output none
az webapp config set -g "$RG" -n "$APP" \
  --linux-fx-version "NODE|24-lts" \
  --always-on false --http20-enabled true --min-tls-version 1.2 --ftps-state Disabled \
  --startup-file "sh /home/site/wwwroot/startup.sh" \
  --generic-configurations '{"healthCheckPath": ""}' --output none
az webapp update -g "$RG" -n "$APP" --https-only true --output none
# Deploys sign in with `az login`, never with a publishing password.
for kind in scm ftp; do
  az resource update -g "$RG" --namespace Microsoft.Web --resource-type basicPublishingCredentialsPolicies \
    --parent "sites/$APP" -n "$kind" --set properties.allow=false --output none
done
az webapp log config -g "$RG" -n "$APP" --docker-container-logging filesystem --output none

step "App settings (values not printed)"
HOST="$APP.azurewebsites.net"
SETTINGS=(
  "DATABASE_URL=$DATABASE_URL"
  "DATABASE_URL_UNPOOLED=$DATABASE_URL_UNPOOLED"
  "AUTH_SECRET=$AUTH_SECRET"
  "AUTH_URL=https://$HOST"
  "NEXT_PUBLIC_APP_URL=https://$HOST"
  "SCM_DO_BUILD_DURING_DEPLOYMENT=false"
  "WEBSITES_CONTAINER_START_TIME_LIMIT=600"
)
for key in AUTH_GOOGLE_ID AUTH_GOOGLE_SECRET ANTHROPIC_API_KEY; do
  value="$(local_env "$key")"
  if [ -n "$value" ]; then SETTINGS+=("$key=$value"); else echo "  ($key not in .env.local — left unset)"; fi
done
az webapp config appsettings set -g "$RG" -n "$APP" --settings "${SETTINGS[@]}" --output none

echo
echo "Done: https://$HOST (deploy with: bash scripts/azure/deploy.sh)"
