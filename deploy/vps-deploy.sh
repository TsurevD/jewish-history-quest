#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Jewish History Quest — One-Command VPS / Cloudflare Production Deploy & Update
# Usage:
#   ./deploy/vps-deploy.sh                 # local reverse-proxy bind (127.0.0.1:3000)
#   ./deploy/vps-deploy.sh cloudflare      # Docker + Cloudflare Tunnel
#   ./deploy/vps-deploy.sh caddy           # Docker + Caddy Auto-HTTPS (80/443)
# ==============================================================================

PROFILE="${1:-}"
COMPOSE_ARGS=()
if [[ -n "$PROFILE" ]]; then
  COMPOSE_ARGS+=(--profile "$PROFILE")
fi

if [[ ! -f .env ]] && [[ -f .env.example ]]; then
  echo "[deploy] Creating .env from .env.example (edit .env to add CLOUDFLARE_TUNNEL_TOKEN or JHQ_DOMAIN)..."
  cp .env.example .env
fi

# Safe pre-deploy online SQLite WAL backup if container is already running
if docker ps --format '{{.Names}}' | grep -qx 'jhq-web'; then
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  echo "[deploy] Creating atomic SQLite backup /data/backups/jhq-predeploy-${STAMP}.db..."
  docker exec jhq-web sqlite3 /data/jhq.db ".backup '/data/backups/jhq-predeploy-${STAMP}.db'" || true
fi

echo "[deploy] Building and starting containers..."
docker compose "${COMPOSE_ARGS[@]}" up -d --build --remove-orphans

echo "[deploy] Waiting for /api/health readiness..."
for i in {1..30}; do
  if docker exec jhq-web curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    echo "[deploy] Platform is HEALTHY:"
    docker exec jhq-web curl -fsS http://127.0.0.1:3000/api/health
    echo ""
    exit 0
  fi
  sleep 2
done

echo "[deploy] ERROR: Healthcheck timed out. Container logs:" >&2
docker logs --tail 80 jhq-web >&2
exit 1
