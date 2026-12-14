#!/usr/bin/env sh
set -e
if ! command -v node >/dev/null 2>&1; then
  echo "[codex-graphite] Node.js 22 or newer is required: https://nodejs.org/"
  exit 1
fi
DIR="$(cd "$(dirname "$0")" && pwd)"
node "$DIR/scripts/launch-codex.mjs" "$@"
