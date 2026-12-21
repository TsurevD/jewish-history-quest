# JHQ — Staging Deployment Runbook

**Status:** **READY FOR APPROVAL — NOT EXECUTED**  
**Last Reconciled:** 2026-12-21 (HEAD `5119a2f`; working-tree CSP diff in `web/next.config.ts` verified locally)  
**Production `web/wrangler.jsonc`:** Preserved unmodified (`jewish-history-quest-db` / `34b6d489-ea5e-422c-aa71-9a6d5bc285b4` / `jewishquiz.gtags.link/*` are **NOT** touched or reused for staging).

---

## 1. Schema Count Reconciliation (37 vs 39 vs 47 Tables)

Earlier documents referenced three different numbers—reconciled mathematically against the live repository on `2026-12-21`:

| Count | Exact Source | Composition |
|---:|---|---|
| **37** | `EXPECTED_TABLES` in `web/src/lib/reports-system-health-service.ts` (L278–316) | Runtime `/admin/system-health` subset probe (`phase3-completion.test.ts:584` asserts `>= 37`). Omits 10 tables: `ai_agent_routes`, `ai_benchmark_runs`, `ai_provider_configs`, `game_generator_registry`, `geo_locations`, `person_game_metadata`, `quiz_night_rooms`, `quiz_night_submissions`, `quiz_night_teams`, `user_collection`. |
| **39** *(59 idx)* | Prior `JHQ_FINAL_RELEASE_READINESS_REPORT.md` minimal-stub migration check | Minimal 16-table stub pre-0001 baseline + 23 tables added by `0001`–`0011` (`16 + 23 = 39` tables, `59` indexes). |
| **47** *(88 idx)* | **Full live Drizzle schema** (`web/src/db/schema.ts`) & `staging_baseline_pre0001.sql` + `0001`–`0011` | **24** pre-0001 baseline tables (incl. `ai_models` required by `0001` FK, and `rubric_attempts` missing from local `web/var/jhq.db`) + **23** unique tables from `0001`–`0011` (excl. temp rebuild `user_preferences_v2`) = **47 tables, 88 explicit indexes, 0 FK errors**. |

> **Important for staging verification:** Applying the verified schema-only `staging_baseline_pre0001.sql` followed by `0001`–`0011` yields **47 tables / 88 indexes / 0 FK errors** in D1 (a strict superset of both the 39-table stub expectation and the 37-table `/admin/system-health` probe, which reports `37 / 37` present). **Do NOT put `staging_baseline_pre0001.sql` inside `web/drizzle/`.**

---

## 2. Mandatory Single Staging Approval Gate

Execute **NOTHING** in Sections 4–7 until the user grants explicit approval for the consolidated staging scope below.

| # | Exact Action | Exact Resource | Exact Command | Expected Impact | Rollback Procedure | Data-Loss Risk | Required Credentials / Permissions | Verification Procedure |
|---|---|---|---|---|---|---|---|---|
| 1 | Create dedicated staging D1 DB | New Cloudflare D1 `jewish-history-quest-staging-db` | `wrangler d1 create jewish-history-quest-staging-db` | Creates empty isolated staging D1 (`database_id` printed by Wrangler) | `wrangler d1 delete jewish-history-quest-staging-db` | None (empty DB) | Wrangler OAuth (`d1: write` — **verified**) | `wrangler d1 list` shows distinct UUID ≠ `34b6d489-ea5e-422c-aa71-9a6d5bc285b4` |
| 2 | Add `env.staging` block | `web/wrangler.jsonc` (local config) | Insert Section 3 snippet replacing `<STAGING_D1_DATABASE_ID_PLACEHOLDER>` with new UUID | Enables `--env staging` targeting strictly `*.workers.dev` without touching prod keys | Revert `env.staging` block | None | Local repo write | `npx wrangler deploy --env staging --dry-run` (from `web/`) confirms target name & bindings |
| 3 | Provision staging secrets | Worker `jewish-history-quest-staging` | `wrangler secret put JHQ_ADMIN_PASSWORD --env staging` *(+ optional `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`)* | Stores encrypted runtime secrets (`JHQ_ADMIN_PASSWORD` ≥ 12 chars) | `wrangler secret delete <NAME> --env staging` | None | Wrangler OAuth (`workers_scripts: write` — **verified**) + user-provided secret values | `wrangler secret list --env staging` lists expected secret names only (zero values) |
| 4 | Capture staging bookmark & apply schema-only pre-0001 baseline | **Staging D1 only** (`jewish-history-quest-staging-db`) | `wrangler d1 time-travel info jewish-history-quest-staging-db --env staging` → `wrangler d1 execute jewish-history-quest-staging-db --env staging --remote --file="<scratch>/staging_baseline_pre0001.sql"` | Creates 24 pre-0001 tables (`0` prod data, `0` `INSERT`/`DROP`/`PRAGMA`/`BEGIN`/`COMMIT`) | `wrangler d1 time-travel restore jewish-history-quest-staging-db --bookmark=<id> --env staging` | Staging only | Wrangler OAuth (`d1: write` — **verified**) | Query `sqlite_master`: `24` tables, `0` rows |
| 5 | Apply migrations `0001`–`0011` | **Staging D1 only** | `wrangler d1 migrations list jewish-history-quest-staging-db --env staging --remote` → `wrangler d1 migrations apply jewish-history-quest-staging-db --env staging --remote` | Adds 23 tables, indexes, `3x_week` CHECK (`0010`), `daily_quest_answers` (`0011`) | D1 Time Travel restore to pre-migration bookmark | Staging only (`0003`/`0006`/`0011` non-idempotent outside `d1_migrations`) | Wrangler OAuth (`d1: write` — **verified**) | `sqlite_master`: **47 tables, 88 indexes**, `PRAGMA foreign_key_check` = `[]`, `migrations list` shows none pending |
| 6 | Build & deploy staging Worker | Worker `jewish-history-quest-staging` (`*.workers.dev`) | `cd web && node node_modules/@opennextjs/cloudflare/dist/cli/index.js build && npx wrangler deploy --env staging` | Publishes verified build (`13.60 MB` raw / `2.05 MB` gz, `3,546` assets); `jewishquiz.gtags.link` untouched | `wrangler rollback --env staging` | None | Wrangler OAuth (`workers: write`, `workers_scripts: write` — **verified**) | `GET https://<staging>.workers.dev/api/health` returns `200`, `db.ok: true`, zero secret leaks |
| 7 | Run live staging smoke tests | Staging Worker & staging D1 (test accounts only) | Execute Section 7 checklist + `wrangler tail --env staging` | Proves live `workerd` + D1, auth cookies, RBAC, CSRF, Daily Quest concurrency, CSV export, CSP | Delete synthetic test rows or wipe staging D1 | Staging test data only | Test credentials + `workers_tail: read` (**verified**) | All Section 7 checkboxes pass with zero unhandled Worker exceptions |
| 8 | Configure Cloudflare WAF rate limits *(manual Dashboard)* | Zone `gtags.link` (staging hostname/path first) | Manual entry in Cloudflare Dashboard → Security → WAF → Rate limiting rules (Section 6) | Adds global cross-PoP edge rate limiting | Disable/delete WAF rule in Dashboard | None | **Dashboard Admin** *(current Wrangler token has `zone: read` only — NO WAF write scope)* | Burst test triggers Cloudflare `429`/Challenge beyond isolate limit |
| 9 | Production migration & deploy | **Separate future approval ONLY** | Prod Time Travel bookmark → `0001`–`0011` → prod deploy | Alters live production platform | Time Travel bookmark + `wrangler rollback` | **YES if misapplied** | Separate explicit prod authorization + backup | Post-deploy prod smoke tests |

---

## 3. Validated `env.staging` Configuration (`web/wrangler.jsonc`)

Verified directly against `web/node_modules/wrangler/config-schema.json` (**non-inheritable keys** `services`, `d1_databases`, `vars`, and `routes` MUST be redeclared explicitly inside `env.staging`; `assets` and `observability` are also pinned explicitly to avoid inheritance drift):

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
      "observability": {
        "enabled": true,
        "head_sampling_rate": 1,
        "traces": {
          "enabled": true,
          "head_sampling_rate": 0.1
        }
      },
      "vars": {
        "AI_ALLOW_PAID_INFERENCE": "0",
        "GF_SERVER_MODE_CROSSWORD": "0",
        "GF_SERVER_MODE_DETECTIVE": "0",
        "GF_SERVER_MODE_SATIRE": "0"
      }
    }
  }
```

> **Production isolation invariants:**
> - **NEVER** reuse production UUID `34b6d489-ea5e-422c-aa71-9a6d5bc285b4`.
> - Keep `routes: []` and `workers_dev: true` so staging never binds `jewishquiz.gtags.link/*`.
> - All other `GF_SERVER_MODE_*` flags remain unset (`false` by default in `web/src/lib/game-factory/feature-flags.ts`).
> - Note: `compatibility_date` (`2026-12-12`), `compatibility_flags` (`["nodejs_compat", "global_fetch_strictly_public"]`), and `main` (`.open-next/worker.js`) are inheritable top-level keys.

---

## 4. Secrets, Variables & Feature Flags Inventory (No Values Stored)

| Name | Type | Required | Policy / Notes |
|---|---|---|---|
| `JHQ_ADMIN_PASSWORD` | Secret | **YES** | ≥ **12 characters**, strong random passphrase; zero hardcoded fallback exists (`web/src/lib/auth.ts:168`). |
| `JHQ_ADMIN_EMAIL` | Var / Secret | Optional | Initial bootstrap admin email (use dedicated staging test address). |
| `GOOGLE_CLIENT_ID` | Secret | Optional | Needed to test live Google OAuth login on staging (register staging `workers.dev` callback URI in Google Cloud Console). |
| `GOOGLE_CLIENT_SECRET` | Secret | Optional | Companion secret for Google OAuth. |
| `HF_TOKEN` | Secret | Optional | Leave unset on staging unless testing free-tier Hugging Face routes. |
| `AI_ALLOW_PAID_INFERENCE` | Var | **YES** | **Must stay `"0"`**. |
| `GF_SERVER_MODE_*` | Var | **YES** | **Must stay `"0"` / unset** on staging initial deployment. |
| External notification auto-send | Code constant | N/A | Hardcoded disabled (`externalAutoSendEnabled: false`). |

---

## 5. Ordered Staging Migration Sequence (`0001` → `0011`)

1. **Schema-only baseline** (`staging_baseline_pre0001.sql`, stored outside `web/drizzle/`, `14,732` bytes, verified `0` `INSERT`/`DROP`/`PRAGMA`/`BEGIN`/`COMMIT`/prod UUIDs): creates the **24** pre-0001 tables.
2. **Forward migrations** (`web/drizzle/`, zero `BEGIN`/`COMMIT`/`ROLLBACK` statements):
   `0001_game_factory_tables.sql` → `0002_audio_assets.sql` → `0003_admin_rbac_audit.sql` → `0004_analytics_daily_rollups.sql` → `0005_user_preferences.sql` → `0006_game_analytics.sql` → `0007_moderation_factcheck.sql` → `0008_daily_quest_packages.sql` → `0009_reports_system_health.sql` → `0010_user_preferences_frequency.sql` → `0011_daily_quest_answers.sql`.
3. **DO NOT** run `0003`, `0006`, or `0011` manually outside `wrangler d1 migrations apply` (confirmed non-idempotent `ALTER TABLE ADD COLUMN`: duplicate column error on raw rerun).
4. **Post-apply verification (staging D1):**
   ```powershell
   wrangler d1 execute jewish-history-quest-staging-db --env staging --remote --command="SELECT COUNT(*) AS tables FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'd1_%' AND name NOT LIKE '_cf_%';"
   wrangler d1 execute jewish-history-quest-staging-db --env staging --remote --command="PRAGMA foreign_key_check;"
   ```
   Expected: `tables = 47` (plus Wrangler metadata tables filtered out), `foreign_key_check = []`.

---

## 6. Proposed Cloudflare WAF Rate-Limiting Rules (UNCONFIGURED)

The in-app limiter (`web/src/lib/rate-limit.ts`) is **isolate-local** only. Configure manually in Cloudflare Dashboard → Security → WAF → Rate limiting rules:

| Rule Name | Path Pattern | Method | Threshold | Action |
|---|---|---|---|---|
| JHQ Auth Brute-Force | `/api/auth/login` or `/api/auth/register` | `POST` | 10 req / 1 min per IP | Managed Challenge / Block 5 min |
| JHQ Public Content Report | `/api/content/report` | `POST` | 5 req / 10 min per IP | Block 15 min |
| JHQ Analytics Ingest | `/api/analytics/visit` or `/api/analytics/game-event` | `POST` | 60 req / 1 min per IP | Block 1 min |
| JHQ Daily Quest API | `/api/daily-quest/today` | `GET`/`POST` | 30 req / 1 min per IP | Block 1 min |

*(Current Wrangler OAuth token `a4c89804e7f89b7c3ebb3d45710aeb48` has `zone: read` only — WAF rules cannot be applied via CLI.)*

---

## 7. Build, Deploy & Live Runtime Test Plan

```powershell
# Recommended: build final prod artifact on WSL/Linux CI; Windows build verified exit 0 (2.05 MB gz)
cd web
npm run typecheck
npm run test:pr-suite
node node_modules/@opennextjs/cloudflare/dist/cli/index.js build
npx wrangler deploy --env staging --dry-run   # validate config/bindings before live deploy
npx wrangler deploy --env staging             # ONLY after approval
```

### Live Staging Smoke-Test Checklist (Run Against `*.workers.dev` Only)
- [ ] **Workers runtime & D1 ping:** `GET /api/health` returns `200`, `db.ok: true`, `process.uptime()` works on `workerd`, zero secrets leaked (`Cache-Control: no-store`).
- [ ] **Schema health check:** `/admin/system-health` (as `super_admin`) reports `db.healthy: true`, `37 / 37` probed tables present (and `47` total app tables verified via SQL), `paidAiEnabled: false`, `gameFactoryServerFlagsAny: false`, `externalAutoSendEnabled: false`.
- [ ] **Auth & cookies:** Register test learner → sign in → log out → confirm `HttpOnly; SameSite=Lax; Secure` cookie flags over HTTPS; confirm cross-origin `POST` returns `403`.
- [ ] **Google OAuth & GA4 under CSP:** Verify zero browser DevTools CSP violations (`script-src` has zero `*` wildcard; `'unsafe-eval'` absent in production build via `web/next.config.ts`). Note: `'unsafe-inline'` still present (`K3`).
- [ ] **Daily Quest & concurrency:** On `/daily-quest`, test unsupported format links, EN/HE→RU fallback notice, `custom` weekday picker, `3x_week`, activate → `?preview=1` → fire 2+ concurrent answer POSTs → verify single row per `(package_id, task_id)` and single `daily_challenge_completed` event → pause → resume → cancel. *(Optional: seed 15–20 synthetic verified RU test persons/riddles first if testing full package generation on empty staging DB.)*
- [ ] **RBAC & moderation:** Confirm `moderator` gets `403` on publish; `editor` gets `403` on `verify_history` and self-approval.
- [ ] **Reports & CSV export:** Export CSV from `/admin/reports`; verify `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, UTF-8 BOM, formula neutralization, and audit log entry.
- [ ] **Safety endpoints:** `POST /api/admin/import` returns safe dry-run / `503` (zero `node:fs` / `better-sqlite3` calls); `POST /api/admin/backup` returns `executed: false`.
- [ ] **WAF rate limiting:** After Dashboard configuration, confirm burst traffic triggers Cloudflare `429`/Challenge across requests.
- [ ] **Workers logs & D1 reads:** Inspect `wrangler tail --env staging` during `/admin`, `/admin/users`, `/admin/intelligence`, `/admin/games`, `/admin/content` loads — confirm zero `workerd` errors and check D1 row-read counts.

---

## 8. Rollback & Recovery Procedure

1. **Worker code rollback (instant, zero data loss):**
   ```powershell
   wrangler deployments list --env staging
   wrangler rollback --env staging
   ```
2. **Staging D1 rollback:**
   - Migrations `0003`, `0006`, `0011` use `ALTER TABLE ADD COLUMN`; `0010` rebuilds `user_preferences`.
   - Restore to the pre-migration bookmark captured in Section 2 Step 4:
     ```powershell
     wrangler d1 time-travel restore jewish-history-quest-staging-db --bookmark=<BOOKMARK_ID> --env staging
     ```
   - Alternatively, write a forward-fix migration (`0012_*.sql`). Never run `web/drizzle-rollbacks/` scripts blindly once user rows exist.
