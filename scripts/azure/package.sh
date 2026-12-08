#!/usr/bin/env bash
# Build TripKhata and zip what Azure App Service runs. Run on Linux (WSL on
# Windows; deploy.sh does this) so the native image library in the bundle
# (sharp) is the Linux one App Service needs.
#
#   bash scripts/azure/package.sh <release-id> <out.zip>
#
#   server.js, node_modules/, .next/   Next's standalone server (output: "standalone")
#   .next/static/, public/             served by it, but not copied by Next
#   migrate/                           migrate.mjs, drizzle/ and its two packages
#   startup.sh, release.txt            App Service's startup command; the commit
#
# Next copies .env files into the standalone folder. They are removed, and the
# script refuses to finish if any remain: secrets reach Azure as app settings only.
set -euo pipefail
cd "$(dirname "$0")/../.."
RELEASE="${1:?usage: package.sh <release-id> <out.zip>}"
OUT_ZIP="${2:?usage: package.sh <release-id> <out.zip>}"
export PATH="$HOME/.local/node/bin:$PATH" NEXT_TELEMETRY_DISABLED=1

npm ci --no-audit --no-fund --loglevel=error
# The build never connects to a database, but src/env.ts will not load without
# an address. The real settings live on the web app, never in the build.
DATABASE_URL=postgresql://build:build@127.0.0.1:1/build npm run build

APP=dist/app
rm -rf dist && mkdir -p "$APP"
cp -R .next/standalone/. "$APP/"
rm -f "$APP"/.env*
mkdir -p "$APP/.next"
cp -R .next/static "$APP/.next/static"
if [ -d public ]; then cp -R public "$APP/public"; fi

# The migration runner, with the exact versions the app was built with.
mkdir -p "$APP/migrate"
cp -R drizzle "$APP/migrate/drizzle"
cp scripts/azure/migrate.mjs "$APP/migrate/"
version() { node -p "require('./package-lock.json').packages['node_modules/$1'].version"; }
DRIZZLE="$(version drizzle-orm)"
POSTGRES="$(version postgres)"
(
  cd "$APP/migrate"
  echo '{ "private": true }' > package.json
  npm install --no-audit --no-fund --loglevel=error "drizzle-orm@$DRIZZLE" "postgres@$POSTGRES"
)

cp scripts/azure/startup.sh "$APP/startup.sh"
echo "$RELEASE" > "$APP/release.txt"

if find "$APP" -maxdepth 1 -name '.env*' | grep -q .; then
  echo "A .env file is still in $APP — refusing to package secrets" >&2
  exit 1
fi

python3 - "$APP" "$OUT_ZIP" <<'PY'
import os, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for d, _, files in os.walk(root):
        for f in files:
            p = os.path.join(d, f)
            z.write(p, os.path.relpath(p, root))
PY
echo "Packaged release $RELEASE into $OUT_ZIP ($(du -h "$OUT_ZIP" | cut -f1))"
