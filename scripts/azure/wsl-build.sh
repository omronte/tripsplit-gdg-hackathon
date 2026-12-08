#!/usr/bin/env bash
# Runs inside WSL for deploy.sh: unpacks the committed source into a Linux
# folder (fast, and native modules come out as Linux ones) and packages it.
# A script file rather than `wsl.exe bash -c "…"`, because wsl.exe passes its
# arguments through another shell that would expand and unquote them.
#
#   bash scripts/azure/wsl-build.sh <src.tar> <release-id> <out.zip>
set -euo pipefail
SRC_TAR="$1" RELEASE="$2" OUT_ZIP="$3"
B="$HOME/tripkhata-build"
rm -rf "$B" && mkdir -p "$B"
tar -xf "$SRC_TAR" -C "$B"
cd "$B"
bash scripts/azure/package.sh "$RELEASE" "$OUT_ZIP"
