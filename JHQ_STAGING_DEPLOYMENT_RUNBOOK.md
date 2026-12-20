# JHQ — Staging Deployment Runbook

**Status:** **PREPARED ONLY — NOT EXECUTED**  
**Production `web/wrangler.jsonc`:** Preserved unmodified (`jewish-history-quest-db` / `34b6d489-ea5e-422c-aa71-9a6d5bc285b4` is **NOT** reused for staging).

---

## 1. Mandatory Approval Gates

Before executing **ANY** command in Sections 4–7, explicit user approval is required for each action below:

| # | Exact Action | Resource | Exact Command | Expected Impact | Rollback | Data Loss Risk |
|---|---|---|---|---|---|---|
| 1 | Create dedicated staging D1 DB | New Cloudflare D1 `jewish-history-quest-staging-db` | `wrangler d1 create jewish-history-quest-staging-db` | Creates empty isolated D1 database | `wrangler d1 delete jewish-history-quest-staging-db` | None (empty DB) |
| 2 | Add `env.staging` block to `web/wrangler.jsonc` | Local repo config | Apply Section 2 snippet with new staging D1 UUID | Enables `--env staging` targeting without altering prod block | Revert snippet in `wrangler.jsonc` | None |
| 3 | Provision staging secrets | Worker `jewish-history-quest-staging` | `wrangler secret put <NAME> --env staging` | Stores encrypted runtime secrets | `wrangler secret delete <NAME> --env staging` | None |
| 4 | Seed staging baseline (optional) | Staging D1 only | Import sanitized snapshot of baseline tables **pre-0001** | Populates staging for realistic testing | Wipe staging DB (isolated) | Staging only |
| 5 | Apply migrations `0001`–`0011` | Staging D1 **only** | `wrangler d1 migrations apply jewish-history-quest-staging-db --env staging --remote` | Adds PR 1–9 + Phase 1–3 schema & indexes | D1 Time Travel restore to pre-migration bookmark | Staging only |
| 6 | Deploy staging Worker | `jewish-history-quest-staging` (`*.workers.dev`) | `opennextjs-cloudflare build && wrangler deploy --env staging` | Publishes staging build (`2.06 MB` gz); prod route untouched | `wrangler rollback --env staging` | None |
| 7 | Configure Cloudflare WAF rate limits | Zone `gtags.link` (staging path first) | Dashboard / WAF rules from Section 5 | Adds global edge rate limiting across PoPs | Disable/delete WAF rule | None |
| 8 | Production migration & deploy | **Separate future approval** | Production bookmark → `0001`–`0011` → prod deploy | Alters live production platform | Time Travel bookmark + Worker rollback | **YES if misapplied — requires separate gate** |

---

## 2. Proposed `env.staging` Configuration (Do NOT Activate Without Approval)

Append inside the root object of `web/wrangler.jsonc` (leaving every existing production line untouched):

```jsonc
  "env": {
    "staging": {
      "name": "jewish-history-quest-staging",
      "workers_dev": true,
      "routes": [],
      "assets": {
        "directory": ".open-next/assets",
        "binding": "ASSETS"
      },
      "services": [
        {
          "binding": "WORKER_SELF_REFERENCE",
          "service": "jewish-history-quest-staging"
        }
      ],
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "jewish-history-quest-staging-db",
          "database_id": "<STAGING_D1_DATABASE_ID_PLACEHOLDER>",
          "migrations_dir": "drizzle"
        }
      ],
      "vars": {
        "AI_ALLOW_PAID_INFERENCE": "0",
        "GF_SERVER_MODE_CROSSWORD": "0",
        "GF_SERVER_MODE_DETECTIVE": "0",
        "GF_SERVER_MODE_SATIRE": "0"
      }
    }
  }
```

> **CRITICAL:** Never paste production `34b6d489-ea5e-422c-aa71-9a6d5bc285b4` into `env.staging`. Leave `routes: []` so staging serves strictly on `workers.dev` without touching `jewishquiz.gtags.link`.

---

## 3. Secrets & Feature Flags Inventory (No Secret Values Stored)

| Variable | Type | Required | Policy / Notes |
|---|---|---|---|
| `JHQ_ADMIN_PASSWORD` | Secret | **YES** | Minimum **12 characters**, strong random passphrase; no fallback password exists in code |
| `JHQ_ADMIN_EMAIL` | Var / Secret | YES | Initial bootstrap admin email (separate test address recommended for staging) |
| `GOOGLE_CLIENT_ID` | Secret | Optional | Required to test live Google OAuth login on staging (add staging callback URL in Google Console) |
| `GOOGLE_CLIENT_SECRET` | Secret | Optional | Companion secret for Google OAuth |
| `HF_TOKEN` | Secret | Optional | Keep unset unless testing Hugging Face free-tier routes |
| `AI_ALLOW_PAID_INFERENCE` | Var | YES | **Must stay `"0"`** |
| `GF_SERVER_MODE_*` | Var | YES | **Must stay `"0"` / unset** initially |
| External notification delivery | Code constant | N/A | Permanently disabled (`autoSendEnabled: false`) |

---

## 4. Ordered Staging Migration Sequence (`0001` → `0011`)

1. Capture Time Travel bookmark on staging DB first:
   ```powershell
   wrangler d1 time-travel info jewish-history-quest-staging-db --env staging
   ```
2. Verify pending list (read-only):
   ```powershell
   wrangler d1 migrations list jewish-history-quest-staging-db --env staging --remote
   ```
3. Apply strictly in order via Wrangler (NEVER execute `0003`, `0006`, or `0011` manually — they contain `ALTER TABLE ADD COLUMN`):
   ```powershell
   wrangler d1 migrations apply jewish-history-quest-staging-db --env staging --remote
   ```
   Order enforced by filenames:
   `0001_game_factory_tables.sql` → `0002_audio_assets.sql` → `0003_admin_rbac_audit.sql` → `0004_analytics_daily_rollups.sql` → `0005_user_preferences.sql` → `0006_game_analytics.sql` → `0007_moderation_factcheck.sql` → `0008_daily_quest_packages.sql` → `0009_reports_system_health.sql` → `0010_user_preferences_frequency.sql` → `0011_daily_quest_answers.sql`.

---

## 5. Proposed Cloudflare WAF Rate-Limiting Rules (UNCONFIGURED)

The in-app limiter (`src/lib/rate-limit.ts`) is **isolate-local** only. Configure these edge rules in Cloudflare Dashboard → Security → WAF → Rate limiting rules:

| Rule Name | Path Pattern | Method | Threshold | Action |
|---|---|---|---|---|
| JHQ Auth Brute-Force | `/api/auth/login` or `/api/auth/register` | `POST` | 10 req / 1 min per IP | Managed Challenge / Block 5 min |
| JHQ Public Content Report | `/api/content/report` | `POST` | 5 req / 10 min per IP | Block 15 min |
| JHQ Analytics Ingest | `/api/analytics/visit` or `/api/analytics/game-event` | `POST` | 60 req / 1 min per IP | Block 1 min |
| JHQ Daily Quest API | `/api/daily-quest/today` | `GET`/`POST` | 30 req / 1 min per IP | Block 1 min |

---

## 6. Staging Build & Deploy Commands (Do NOT Run Without Approval)

```powershell
# Recommended: run inside WSL/Linux CI for best OpenNext parity
cd web
npm run typecheck
npm run test:pr-suite
node node_modules/@opennextjs/cloudflare/dist/cli/index.js build
wrangler deploy --env staging
```

---

## 7. Staging Smoke-Test Checklist

- [ ] `GET /api/health` returns `200`, `db.healthy: true`, and zero secret leakage.
- [ ] `GET /admin/system-health` (signed in as `super_admin`) shows `37 / 37` expected schema tables and `paidAiEnabled: NO`, `gameFactoryServerFlagsAny: NO`, `externalAutoSendEnabled: NO`.
- [ ] Register a staging learner, sign in, log out, verify `Secure; HttpOnly; SameSite=Lax` cookie flags on HTTPS.
- [ ] Verify Google OAuth callback (if enabled) works under the live `Content-Security-Policy` header (check browser DevTools console for zero CSP violations).
- [ ] Verify GA4 script/beacon (if enabled) is not blocked by CSP.
- [ ] On `/daily-quest`: test unsupported format links, EN→RU fallback notice, `custom` weekday picker, `3x_week`, activate → `?preview=1` → answer 2 tasks rapidly → confirm no duplicate answers → pause → resume → cancel.
- [ ] Verify RBAC: `moderator` gets `403` on publish; `editor` gets `403` on `verify_history` and self-approval.
- [ ] Export one CSV from `/admin/reports` and verify `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, UTF-8 BOM, and audit log entry.
- [ ] Confirm `POST /api/admin/import` returns safe `503`/dry-run behavior without invoking `node:fs` or `better-sqlite3`.
- [ ] Confirm `POST /api/admin/backup` returns `executed: false`.
- [ ] Check Cloudflare Workers logs & D1 rows read during dashboard loads (`/admin`, `/admin/users`, `/admin/intelligence`, `/admin/games`, `/admin/content`).

---

## 8. Rollback & Recovery Procedure

1. **Worker code rollback (instant, zero data loss):**
   ```powershell
   wrangler deployments list --env staging
   wrangler rollback --env staging
   ```
2. **Database rollback (D1 migrations are NOT automatically reversible):**
   - `0003`, `0006`, `0011` use `ALTER TABLE ADD COLUMN`; `0010` rebuilds `user_preferences`.
   - Use **D1 Time Travel** to restore to the bookmark captured in Section 4 (`wrangler d1 time-travel restore <db> --bookmark=<id> --env staging`), **OR** write a forward-fix migration (`0012_*.sql`).
   - Do **not** blindly run `drizzle-rollbacks/` scripts on production once real user rows exist in `daily_quest_answers` or `user_preferences`.
