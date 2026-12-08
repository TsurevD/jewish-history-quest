# syntax=docker/dockerfile:1.7
# ==============================================================================
# Jewish History Quest — Production Multi-Stage Dockerfile (Next.js 15 + SQLite)
# ==============================================================================

FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Native toolchain required only during build for better-sqlite3
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY web/package.json web/package-lock.json ./web/
WORKDIR /app/web
RUN npm ci

# Copy shared research/game datasets & web application source
WORKDIR /app
COPY schema ./schema
COPY data ./data
COPY docs/pilot_quests_20.md ./docs/pilot_quests_20.md
COPY web ./web

WORKDIR /app/web
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Build Next.js App Router bundle and compile standalone seed CLI + plain ESM next.config.mjs (zero devDeps/typescript at runtime)
RUN npm run build \
  && ./node_modules/.bin/esbuild \
     scripts/seed.ts \
     --bundle \
     --platform=node \
     --format=cjs \
     --external:better-sqlite3 \
     --outfile=dist/seed.cjs \
  && ./node_modules/.bin/esbuild \
     next.config.ts \
     --platform=node \
     --format=esm \
     --outfile=dist/next.config.mjs \
  && npm prune --omit=dev

# ==============================================================================
# Runtime Stage
# ==============================================================================
FROM node:22-bookworm-slim AS runner
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends curl sqlite3 ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data /data/backups \
  && chown -R node:node /data /app

# Copy verified datasets, schemas, quests, and optimized visual assets
COPY --chown=node:node schema ./schema
COPY --chown=node:node data ./data
COPY --chown=node:node docs/pilot_quests_20.md ./docs/pilot_quests_20.md
COPY --chown=node:node assets/derived ./assets/derived
COPY --chown=node:node assets/originals/character_cards ./assets/originals/character_cards
COPY --chown=node:node assets/originals/game_assets ./assets/originals/game_assets

# Copy compiled Next.js production artifacts & runtime dependencies
COPY --from=builder --chown=node:node /app/web/package.json ./web/package.json
COPY --from=builder --chown=node:node /app/web/dist/next.config.mjs ./web/next.config.mjs
COPY --from=builder --chown=node:node /app/web/node_modules ./web/node_modules
COPY --from=builder --chown=node:node /app/web/.next ./web/.next
COPY --from=builder --chown=node:node /app/web/public ./web/public
COPY --from=builder --chown=node:node /app/web/dist ./web/dist

COPY --chmod=0755 deploy/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV JHQ_DB_PATH=/data/jhq.db
ENV JHQ_AUTO_SEED=1

VOLUME ["/data"]
WORKDIR /app/web
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
