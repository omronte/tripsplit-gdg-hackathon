#!/bin/sh
# Azure App Service's startup command for TripKhata (package.sh puts it at the
# top of the upload).
#
# 1. Bring the database up to this release's schema. If that fails the server
#    does not start: new code never runs against an old schema. App Service
#    shows the start as failed and retries.
# 2. Start Next's standalone server on the port App Service gives, on every
#    address: App Service sets HOSTNAME to the machine's name, and the server
#    would otherwise listen only there and never answer the platform's proxy.
set -eu
cd "$(dirname "$0")"

echo "startup: applying database migrations"
node migrate/migrate.mjs

echo "startup: starting the server"
export RELEASE="$(cat release.txt 2>/dev/null || echo unknown)"
export HOSTNAME=0.0.0.0
export PORT="${PORT:-8080}"
exec node server.js
