# JHQ — Staging Test Results

**Date:** 2026-12-21  
**Environment:** **LIVE Cloudflare Workers + D1 Staging** (`https://jewish-history-quest-staging.tsurevdan.workers.dev`)  
**Worker Version ID:** `1f661691-e56b-473a-a76f-1275f2721046` (startup `250 ms`, upload `17,115.71 KiB` raw / `2,466.70 KiB` gz, `3,546` assets)  
**Staging D1:** `jewish-history-quest-staging-db` (`e866bd76-57c9-4496-9d54-1e909ddc4d77`, region `EEUR`)  
**Time Travel Bookmarks:**
- Pre-baseline (empty): `00000001-00000000-00005148-70602c528c035f4c7e69612666c53820`
- Post-baseline / pre-`0001`–`0011`: `00000001-00000005-00005148-09f67acc25da2307d219fecc722d5257`

**Production Isolation Confirmed:** `jewish-history-quest-db` (`34b6d489-ea5e-422c-aa71-9a6d5bc285b4`) stayed byte-for-byte identical (`57,094,144` bytes); `https://jewishquiz.gtags.link/api/health` returned `HTTP 200`.

---

## 1. Live Staging Results — **55 / 55 PASSED (`0` Failed)**

| Area | Status | Evidence |
|---|---|---|
| D1 creation & UUID isolation | **PASS** | `e866bd76-57c9-4496-9d54-1e909ddc4d77` ≠ prod `34b6d489-ea5e-422c-aa71-9a6d5bc285b4` |
| Time Travel bookmark capture | **PASS** | Pre-baseline & pre-migration bookmarks recorded above |
| Schema-only `staging_baseline_pre0001.sql` | **PASS** | `53` queries in `9.57 ms`, `24` tables, `0` prod data |
| Migrations `0001`–`0011` on remote D1 | **PASS** | All `11 / 11` applied ✅; **`47` tables, `88` indexes, `0` FK errors** |
| Worker deploy & secrets | **PASS** | `JHQ_ADMIN_PASSWORD` uploaded via CSPRNG (not echoed); `AI_ALLOW_PAID_INFERENCE="0"`, `GF_SERVER_MODE_*="0"`, `routes: []` |
| `GET /api/health` | **PASS** | `HTTP 200`, `db.ok: true`, `pingMs=18`, `uptime=0`, `Cache-Control: no-store`, zero secrets |
| Security headers & CSP | **PASS** | `default-src 'self'`, zero `*` wildcard, zero `'unsafe-eval'`, `HSTS`, `nosniff`, `SAMEORIGIN` |
| Public SSR (`12` routes) | **PASS** | `/`, `/play`, `/profile`, `/daily-quest`, `/crossword`, `/personalities`, `/map`, `/rubrics`, `/photo-quiz`, `/klezmer/quiz`, `/wheel`, `/leaderboard` → all `HTTP 200` |
| Admin SSR (`16` routes) | **PASS** | `/admin`, `team`, `audit`, `users`, `intelligence`, `games`, `content`, `crossword-studio`, `moderation`, `fact-checking`, `daily-challenge`, `notifications`, `reports`, `system-health`, `game-factory`, `models` → all `HTTP 200` |
| CSRF cross-origin block | **PASS** | `POST /api/auth/login` w/ `Origin: https://evil.example` → `HTTP 403` |
| Auth (`scryptSync` + cookies) | **PASS** | Live register/login/logout on `workerd`; `HttpOnly; SameSite=Lax; Secure` verified |
| My Daily Quest E2E (synthetic `batch_99`) | **PASS** | `PUT 3x_week + en + crossword` → `activate` → `items=5, shortfall=0, fallback=true` (zero key leak, zero draft `JCWC-9912`) → concurrent `Promise.all` answers (`completed=5/5`, `dq_answers=5`, `dq_unique=5`, exact `1` completion event per run) → `pause` → `resume` → `cancel` |
| Core classic game session | **PASS** | `POST /api/game/sessions` `201` (zero answer leak) → `answer` `200` server-graded |
| Public content report | **PASS** | `POST /api/content/report` `201` (`content_reported` recorded in D1) |
| RBAC enforcement | **PASS** | Learner → `/api/admin/system-health` `403`; moderator publish → `403` |
| `/api/admin/system-health` | **PASS** | `tables=37/37`, `missing=[]`, `paidAiEnabled: false`, `gameFactoryServerFlagsAny: false`, `externalAutoSendEnabled: false` |
| `/api/admin/backup` & `/api/admin/import` | **PASS** | `backup` → `executed: false`; `import dry_run` → `200` (Workers-safe); `import commit` → `503` |
| CSV Export (`/api/admin/reports`) | **PASS** | `HTTP 200`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, UTF-8 BOM (`true`), `377` bytes |
| Lazy RBAC seeding (`ensureAdminRbacSeeded`) | **PASS** | Verified in D1: `admin_roles=8`, `admin_permissions=30`, `audit_logs=20`, `PRAGMA foreign_key_check=[]` |

### Remaining Items Not Tested Live on Staging
- **Google OAuth callback & GA4 beacon under live CSP** (optional `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` not provisioned on staging yet; manual browser check recommended before prod).
- **Cloudflare WAF global rate-limiting rules** (manual Dashboard action — Wrangler OAuth token has `zone: read` only).
- **Additive `admin_user_roles` note discovered during live test:** Unauthenticated `GET /admin` stops in `layout.tsx` before `ensureAdminRbacSeeded()`. When bootstrapping a fresh D1 DB, promote `users.role='admin'` first, log in and visit `/api/admin/system-health` or `/admin` once (seeds the 8 roles & 30 perms), then insert additive `admin_user_roles` rows (`created_at`, not `assigned_at`).

---

## 2. Prior Local & Build-Level Verification (`2026-12-21`)
- `tsc --noEmit`: exit `0` (`0` errors).
- `test:pr-suite` (`13` files): **`50 / 50`** passed.
- Game Factory & unit suites (`8` files, fresh `os.tmpdir()` DB): **`36 / 36`** passed.
- `word-puzzles.test.ts` (tmp copy of `web/var/jhq.db`): **`7 / 7`** passed.
- `opennextjs-cloudflare build`: exit `0`, `handler.mjs` `13.60 MB` raw / `2.05 MB` gz, `importCoreDatasets=0`, `3,546` static assets.
