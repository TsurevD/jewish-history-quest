#!/bin/sh
set -eu

DB_TARGET="${JHQ_DB_PATH:-/data/jhq.db}"
DB_DIR="$(dirname "$DB_TARGET")"
mkdir -p "$DB_DIR" "$DB_DIR/backups"

if [ "${JHQ_AUTO_SEED:-1}" = "1" ]; then
  if [ ! -s "$DB_TARGET" ]; then
    echo "[entrypoint] Initializing fresh SQLite database at $DB_TARGET with all verified batches..."
    node /app/web/dist/seed.cjs --publish-verified --publish-all-verified
  else
    echo "[entrypoint] Syncing dataset updates into existing SQLite database at $DB_TARGET..."
    node /app/web/dist/seed.cjs --publish-verified
  fi
fi

echo "[entrypoint] Starting Jewish History Quest on ${HOSTNAME:-0.0.0.0}:${PORT:-3000}..."
exec ./node_modules/.bin/next start --hostname "${HOSTNAME:-0.0.0.0}" --port "${PORT:-3000}"
