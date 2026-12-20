# Jewish History Quest (JHQ) — P0 Remediation Report (Phase 1: H1 + H6)

**Date:** 2026-12-20  
**Scope:** Authorized Phase 1 remediation of P0 findings **`H1`** (Daily Quest `frequency` `CHECK` constraint mismatch) and **`H6`** (Git release baseline & isolated staging configuration preparation).  
**Out of Scope (untouched):** `H2`, `H3`, `H4`, `H5`, `M1`–`M10`, `L1`–`L7`, Batches 33–40, production deployment, commits, pushes, and remote Cloudflare operations.

> [!IMPORTANT]
> **Explicit safety confirmation:** Zero production Cloudflare D1 writes, zero remote migrations (`0001`–`0010`), zero Cloudflare resource creations, zero Workers/Pages deployments, zero secret changes, zero `GF_SERVER_MODE_*` flags enabled, zero `AI_ALLOW_PAID_INFERENCE` flags enabled, zero notification deliveries, and **zero git commits/pushes/resets** occurred during this phase. Production configuration ([`web/wrangler.jsonc`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/wrangler.jsonc)) was **not** modified.

---

## 1. H1 Root Cause

Full repository scan of all `.sql`, `.ts`, and `.tsx` files under `web/` confirmed a direct constraint mismatch between the database layer and the PR 8A application layer:

| Layer | File & Line | Previous State |
|---|---|---|
| Migration DDL | [`web/drizzle/0005_user_preferences.sql:17`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/drizzle/0005_user_preferences.sql#L17) | `CHECK (frequency IN ('daily', 'weekdays', 'weekends', 'weekly', 'custom'))` |
| Local SQLite bootstrap | [`web/src/db/index.ts:729`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/db/index.ts#L729) | `CHECK (frequency IN ('daily', 'weekdays', 'weekends', 'weekly', 'custom'))` |
| Drizzle schema | [`web/src/db/schema.ts:884`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/db/schema.ts#L884) | No `check()` declared (text column only) |
| App constant allowlist | [`web/src/lib/daily-quest-constants.ts:44`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/daily-quest-constants.ts#L44) | `["daily", "weekdays", "weekends", "3x_week"]` (missing `weekly` & `custom`, had `3x_week`) |
| Preferences service | [`web/src/lib/daily-quest-prefs-service.ts:200-203`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/daily-quest-prefs-service.ts#L200-L203) | Used `ALLOWED_FREQUENCIES`, and **silently ignored invalid values** (falling back to `existing.frequency` instead of rejecting!) |
| User-facing selector | [`web/src/components/DailyQuestBuilderClient.tsx:27-32`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/components/DailyQuestBuilderClient.tsx#L27-L32) | Labels for `daily`, `weekdays`, `weekends`, `3x_week` only (missing `weekly` & `custom`) |

**Impact:** Selecting *"3 раза в неделю"* (`'3x_week'`) in `/daily-quest` passed TypeScript and API validation but crashed on write with `SQLITE_CONSTRAINT: CHECK constraint failed: frequency` on both local SQLite and Cloudflare D1. Conversely, any pre-existing `'weekly'` or `'custom'` DB row could be loaded only as a default fallback because `FREQ_SET` omitted them. Prior PR 8A tests missed this because they only tested `'weekdays'`.

*Note on non-frequency matches:* `ExecutiveDashboardClient.tsx`, `executive-dashboard-service.ts`, and `HistoricalMapView.tsx` also contain the literal `"custom"`, strictly for date-range / map presets — unrelated to `user_preferences.frequency`.

---

## 2. Canonical Frequency Vocabulary

`'3x_week'` (three sessions per week) and `'weekly'` (one session per week) are **semantically distinct** schedules, and `'custom'` preserves user-defined cadence support from `0005`. None were removed.

| Canonical Value | Meaning | RU UI Label | Preserved From |
|---|---|---|---|
| `daily` | Every day | Ежедневно | `0005` + PR 8A UI |
| `weekdays` | Monday–Friday | По будням | `0005` + PR 8A UI |
| `weekends` | Saturday–Sunday | По выходным | `0005` + PR 8A UI |
| `3x_week` | 3 times per week | 3 раза в неделю | PR 8A UI (distinct from `weekly`) |
| `weekly` | Once per week | Раз в неделю | `0005` (distinct from `3x_week`) |
| `custom` | Custom schedule | Своё расписание | `0005` |

### Local Files Updated for H1 Alignment
1. [`web/drizzle/0010_user_preferences_frequency.sql`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/drizzle/0010_user_preferences_frequency.sql) *(new forward migration; `0005` untouched)*
2. [`web/src/lib/daily-quest-constants.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/daily-quest-constants.ts#L44-L51) — canonical 6-value `ALLOWED_FREQUENCIES`
3. [`web/src/lib/daily-quest-prefs-service.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/daily-quest-prefs-service.ts#L200-L206) — throws `INVALID_FREQUENCY` (HTTP `400`) when an explicitly provided `frequency` is invalid; preserves `existing.frequency` when `frequency` is omitted (`undefined`)
4. [`web/src/components/DailyQuestBuilderClient.tsx`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/components/DailyQuestBuilderClient.tsx#L27-L34) — RU labels for all 6 canonical values
5. [`web/src/db/schema.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/db/schema.ts#L892-L898) — added matching `check("chk_user_pref_frequency", ...)`
6. [`web/src/db/index.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/db/index.ts#L718-L789) — updated `CHECK` for fresh DBs + safe in-place rebuild when local DB DDL still lacks `'3x_week'`
7. [`web/tests/daily-quest-prefs.test.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/tests/daily-quest-prefs.test.ts) — expanded isolated H1 test coverage

---

## 3. Migration Recommendation & Compatibility Assessment

- **`0005_user_preferences.sql` was NOT modified** because migration state on remote environments is unconfirmed and previously deployed migration files must remain immutable.
- **Forward migration `0010_user_preferences_frequency.sql`** handles the SQLite limitation (no `ALTER TABLE ... ALTER CONSTRAINT`) using the safe atomic rebuild pattern:
  1. `CREATE TABLE IF NOT EXISTS user_preferences_v2 (...)` with identical columns, defaults, `REFERENCES users(id) ON DELETE CASCADE`, and canonical 6-value `CHECK`.
  2. Explicit column-list `INSERT INTO user_preferences_v2 (...) SELECT ... FROM user_preferences;` (preserves 100% of existing rows).
  3. `DROP TABLE user_preferences;` *(verified via full-repo scan: **zero** other tables have foreign keys referencing `user_preferences`)*.
  4. `ALTER TABLE user_preferences_v2 RENAME TO user_preferences;`
  5. `CREATE INDEX IF NOT EXISTS idx_user_pref_status ON user_preferences(subscription_status);`
- **Cloudflare D1 compatibility:** No `BEGIN` / `COMMIT` wrappers (D1 wraps each migration file atomically).
- **Order:** `0001 → 0002 → 0003 → 0004 → 0005 → 0006 → 0007 → 0008 → 0009 → 0010`.
- **Rollback note:** `0010` widens a `CHECK` constraint; downgrading would fail if any row already stores `'3x_week'`. Restore pre-migration D1 Time Travel bookmark or apply a forward-fix migration.

---

## 4. Tests Executed & Isolation Evidence

Every executed test was independently verified to create a fresh `os.tmpdir()` directory, set `process.env.JHQ_DB_PATH` + `JHQ_FORCE_SQLITE=1` **before** dynamically importing `../src/db` (zero writes to `web/var/jhq.db`, `web/var/jhq.test.db`, or D1).

| Check | Command Scope | Result |
|---|---|---|
| TypeScript | `node node_modules/typescript/bin/tsc --noEmit` | **`TSC_EXIT=0` (0 errors)** |
| `tests/daily-quest-prefs.test.ts` *(3 tests)* | 1) existing lifecycle test; 2) all 6 canonical frequencies persist/reload + partial update preservation + `'3x_week'` lifecycle + service `INVALID_FREQUENCY` rejection (`hourly`, `""`, `null`, `42`, `twice_daily`) + SQL `CHECK` rejection; 3) `0005` → `0010` forward migration test proving legacy `'weekly'`/`'custom'` rows survive, pre-`0010` rejects `'3x_week'`, post-`0010` accepts `'3x_week'`, invalid rejected, `idx_user_pref_status` recreated, zero `BEGIN/COMMIT` | **3 / 3 PASSED** |
| `tests/personal-game-director.test.ts` | Isolated `os.tmpdir()` DB | **1 / 1 PASSED** |
| `tests/admin-subscriptions.test.ts` | Isolated `os.tmpdir()` DB | **1 / 1 PASSED** |
| `tests/reports-system-health.test.ts` | Isolated `os.tmpdir()` DB (incl. D1-safe migration scan covering `0001`–`0010`) | **3 / 3 PASSED** |
| **Total executed** | | **8 / 8 PASSED (`TEST_EXIT=0`)** |

*Non-isolated tests (`admin-rbac`, `executive-dashboard`, `users-intelligence`, `game-analytics`, `content-intelligence`, `game-factory-e2e`, `game-factory-persistence`, `platform`) were intentionally NOT executed against persistent `web/var/jhq.test.db`.*

---

## 5. H6 Git Inventory (Read-Only)

- **Current branch / HEAD:** `main` at `96de660` (*Add Batches 39-40*).
- **Working tree totals:** **`657`** entries = **`78` modified** (`15,697` insertions, `6,471` deletions) + **`579` untracked**.
- **Nothing was reset, cleaned, stashed, or committed.**

| Area | Files / Count | Classification | Risk |
|---|---|---|---|
| **PR 1–9 Admin Shell, RBAC, Security & Auth** | Modified: `api/auth/{login,logout,register,google,google/callback}`, `api/admin/content/status`, `api/admin/ai-models/**`, `api/admin/analytics/export`, `api/admin/backup`, `api/admin/import`, `lib/{auth,identity,admin-service}`, `app/admin/{page,models/page}`. Untracked: `app/admin/{layout,team,audit,[section]}`, `api/admin/{team,audit,search}`, `components/{AdminShell,AdminTeamClient,AdminAuditClient,AdminI18nProvider}`, `lib/{admin-rbac,admin-i18n,admin-i18n-server,admin-foundation-service}`, `drizzle/0003_*`, `tests/admin-rbac.test.ts` | PR 1 | Medium (mixed with pre-existing modified files) |
| **PR 2–3 Executive, Users & Intelligence** | Untracked: `drizzle/{0004,0005}_*`, `lib/{analytics-rollups,cohort-retention,executive-dashboard-service,knowledge-intelligence,users-intelligence-service}`, `app/admin/{users,intelligence}`, `api/admin/{executive,users,intelligence}`, `api/analytics/visit`, `components/{AnalyticsConsentBeacon,ExecutiveDashboardClient,AdminUsersClient,AdminUserProfileClient,AdminIntelligenceClient}`, `tests/{executive-dashboard,users-intelligence}.test.ts` | PR 2–3 | Low |
| **PR 4–5 Game Analytics, Grading & Content** | Modified: `api/rubrics/answer`, `components/{PhotoQuizClient,RubricQuizClient,TrueFalseGameClient}`, `lib/{use-rubric-progress,game-engine}`. Untracked: `drizzle/0006_*`, `lib/{rubric-grader,game-analytics-service,content-intelligence-service}`, `app/admin/{games,content}`, `api/admin/{games,content/route.ts}`, `api/analytics/game-event`, `components/{AdminGamesClient,AdminContentClient}`, `tests/{game-analytics,content-intelligence}.test.ts` | PR 4–5 | Low |
| **PR 6–7 Crossword Studio, Moderation & Fact Check** | Untracked: `drizzle/0007_*`, `lib/{crossword-studio-service,moderation-factcheck-service}`, `app/admin/{crossword-studio,moderation,fact-checking}`, `api/admin/{crossword-studio,moderation,fact-checking}`, `api/content/report`, `components/{AdminCrosswordStudioClient,AdminModerationClient,AdminFactCheckingClient}`, `tests/{crossword-studio,moderation-factcheck}.test.ts` | PR 6–7 | Low |
| **PR 8A–C My Daily Quest & Subscriptions + H1 Fix** | Modified: `app/profile/page.tsx`, `components/Navbar.tsx`, `db/{schema,index}.ts`. Untracked: `drizzle/{0008,0010}_*`, `lib/{daily-quest-constants,daily-quest-prefs-service,personal-game-director,admin-subscriptions-service}`, `app/daily-quest`, `app/admin/{daily-challenge,notifications}`, `api/daily-quest/{preferences,subscription,today}`, `api/admin/{daily-challenge,notifications}`, `components/{DailyQuestBuilderClient,DailyQuestRunnerClient,AdminDailyChallengeClient,AdminNotificationsClient}`, `tests/{daily-quest-prefs,personal-game-director,admin-subscriptions}.test.ts` | PR 8A–C + H1 | Low (self-contained) |
| **PR 9 Reports & System Health** | Modified: `api/health/route.ts`. Untracked: `drizzle/0009_*`, `lib/reports-system-health-service.ts`, `app/admin/{reports,system-health}`, `api/admin/{reports,system-health}`, `components/{AdminReportsClient,AdminSystemHealthClient}`, `tests/reports-system-health.test.ts` | PR 9 | Low |
| **Pre-existing Game Factory & Static Puzzles** | Untracked: `drizzle/{0001,0002}_*`, `drizzle-rollbacks/{0001,0002}.down.sql`, `lib/game-factory/`, `lib/{crossword-data,detective-rebus-data,satire-data,truth-satire-data,ttl-cache,visual-mysteries-*,word-puzzles-data}`, `app/crossword`, `app/admin/game-factory`, `api/admin/game-factory`, `api/game/factory`, `components/{ClassicCrosswordGame,DetectiveInvestigationGame,DocumentarySatireGame,EditorialCaricatureSvg,GameFactoryAdminClient,RebusGame,TafzoretGame,TashbetzHigayonGame,TruthOrSatireGame,VisualClueMysteryGame}`, `tests/{crossword,game-factory-*,parasha-quiz,play-unique-images,word-puzzles}.test.ts`, `docs/game-factory/`, `docs/jhq_game_factory_docs/` | Pre-PR 1 Game Factory & puzzles | Medium (3 known legacy test failures) |
| **Cloudflare / Build / CI Config** | Modified: `web/package{,-lock}.json`, `web/tsconfig.json`, `web/next-env.d.ts`, `web/tsconfig.tsbuildinfo`. Untracked: `.github/workflows/web-ci.yml`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `web/drizzle.config.ts`, `web/worker-configuration.d.ts`, `web/scripts/export-d1-sql.ts` | Infra / CI | **High** (prod DB ID present; CI excludes PR 1–9 tests) |
| **Media Assets (Unrelated to PR 1–9)** | `web/public/media/derived` (**331** files), `web/public/media/originals` (**108** files) | Media / assets | Medium (large binary diff; commit separately or verify LFS/R2 strategy) |
| **Unrelated User Work / Scratch / Build Dirs** | Modified: `data/candidates_wikidata.json`, `docs/ANALYTICS_TRACKING_AND_BASELINE.md`, `web/scripts/seed.ts`, `web/src/app/{about-jcwc,collection,explore,globals.css,layout,map,page,parasha,personalities,play,rubrics,sitemap}*`, `web/tests/platform.test.ts`. Untracked: `_build_batch30_part2.py`, `_check_*.py`, `_validate_batch30_part2.py`, `crossword-prototype.html`, `data/quizzes/quiz_night_cuisine.json`, `docs/Jewish_History_Quest_Presentation.docx`, `docs/MONETIZATION_PLAN.md`, `scripts/{finmodel.py,session_matchmaker.{py,ts}}`, `web/.next-pr2/`, `web/.next-pr3/` | Unrelated / Scratch | **High** (do NOT blindly `git add .` — `.next-pr*`, `tsconfig.tsbuildinfo`, and `_*.py` should NOT enter release commits) |
| **Audit / Remediation Docs** | `JHQ_PRODUCTION_READINESS_AUDIT.md`, `JHQ_P0_REMEDIATION_REPORT.md` | Governance docs | Low |

---

## 6. Proposed Commit Sequence *(NOT executed — awaiting authorization)*

Create a release branch from `96de660` (e.g., `release/jhq-pr1-pr9-staging`) without touching unrelated files:

1. **`chore(infra): add OpenNext, Wrangler baseline, Drizzle config & CI workflow`** — `web/wrangler.jsonc`, `web/open-next.config.ts`, `web/drizzle.config.ts`, `web/worker-configuration.d.ts`, `web/package{,-lock}.json`, `.github/workflows/web-ci.yml`. *(Exclude `web/.next-pr*`, `web/tsconfig.tsbuildinfo`, `web/next-env.d.ts`.)*
2. **`feat(game-factory): add migrations 0001-0002, Game Factory engine & static puzzles`** — `drizzle/0001–0002`, `drizzle-rollbacks/`, `lib/game-factory/`, static puzzle modules/pages/tests.
3. **`feat(admin-pr1): RBAC, security S1-S5, Admin shell, Team & Audit (migration 0003)`** — PR 1 files only.
4. **`feat(analytics-pr2-pr3): rollups, executive dashboard, user intelligence (migrations 0004-0005)`** — PR 2–3 files only.
5. **`feat(games-content-pr4-pr5): game analytics, server rubric grading & content capacity (migration 0006)`** — PR 4–5 files only.
6. **`feat(studio-mod-pr6-pr7): Crossword Studio, moderation & fact checking (migration 0007)`** — PR 6–7 files only.
7. **`feat(daily-quest-pr8-h1): subscription builder, Game Director, admin subs & H1 frequency migration (0008, 0010)`** — PR 8A–C + H1 fix files only.
8. **`feat(ops-pr9): formula-safe CSV exports & uncached system health (migration 0009)`** — PR 9 files only.
9. **`docs(audit): add PR 0-9 production readiness audit and P0 remediation report`** — markdown reports.
10. **Tag baseline:** `git tag -a pre-staging-pr1-pr9 -m "Clean local baseline before staging deploy"`
11. *(Separate track — do NOT mix into release branch)* Review & handle `web/public/media/**` (439 files), `data/candidates_wikidata.json`, `data/quizzes/quiz_night_cuisine.json`, and scratch scripts separately.

---

## 7. Proposed Isolated Staging Configuration *(NOT applied to `web/wrangler.jsonc`)*

To keep `web/wrangler.jsonc` 100% unmodified in Phase 1, below is the proposed `env.staging` block for explicit approval before applying:

```jsonc
{
  "env": {
    "staging": {
      "name": "jewish-history-quest-staging",
      "workers_dev": true,
      "routes": [],
      "vars": {
        "JHQ_ENV": "staging",
        "AI_ALLOW_PAID_INFERENCE": "0",
        "GF_SERVER_MODE_CROSSWORD": "0",
        "GF_SERVER_MODE_QUIZ": "0",
        "GF_SERVER_MODE_WORD_SEARCH": "0",
        "GF_SERVER_MODE_REBUS": "0",
        "GF_SERVER_MODE_LOGIC_PUZZLE": "0",
        "GF_SERVER_MODE_DETECTIVE": "0",
        "GF_SERVER_MODE_PHOTO_QUIZ": "0",
        "GF_SERVER_MODE_MUSIC_QUIZ": "0",
        "GF_SERVER_MODE_SATIRE": "0",
        "GF_SERVER_MODE_TRUTH_OR_SATIRE": "0"
      },
      "d1_databases": [
        {
          "binding": "DB",
          "database_name": "jewish-history-quest-staging-db",
          "database_id": "<STAGING_D1_DATABASE_ID_REQUIRED>",
          "migrations_dir": "drizzle"
        }
      ]
    }
  }
}
```

**Isolation Guarantees:**
- Uses a distinct Worker name (`jewish-history-quest-staging`) and empty `routes: []` (cannot hijack `jewishquiz.gtags.link/*`).
- Uses a separate D1 binding pointing ONLY to `<STAGING_D1_DATABASE_ID_REQUIRED>` — **never** reuses production ID `34b6d489-ea5e-422c-aa71-9a6d5bc285b4`.
- All `GF_SERVER_MODE_*` and `AI_ALLOW_PAID_INFERENCE` flags explicitly `"0"`.
- No secrets copied from production; staging uses its own `wrangler secret put ... --env staging`.
- **Documented staging commands (for later authorized execution only):**
  ```powershell
  # 1. Create isolated staging DB (requires explicit user authorization)
  #    wrangler d1 create jewish-history-quest-staging-db
  # 2. Replace <STAGING_D1_DATABASE_ID_REQUIRED> in web/wrangler.jsonc
  # 3. Apply migrations 0001..0010 to staging ONLY
  #    wrangler d1 migrations apply jewish-history-quest-staging-db --env staging --remote
  # 4. Configure staging-only secrets (never reuse prod values)
  #    wrangler secret put JHQ_ADMIN_PASSWORD --env staging
  # 5. Build & deploy staging Worker
  #    npm run build; npx opennextjs-cloudflare build; npx wrangler deploy --env staging
  ```

---

## 8. Missing Cloudflare Prerequisites

1. **Staging D1 database creation & UUID:** `jewish-history-quest-staging-db` does not exist yet (`<STAGING_D1_DATABASE_ID_REQUIRED>`).
2. **Staging secrets:** Dedicated `JHQ_ADMIN_PASSWORD` (≥ 12 chars), optional staging `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` with staging callback URI.
3. **Production D1 migration state & quota verification:** Confirm D1 daily row-read budget (`code: 7500` free-tier cap hit during PR 1 read-only check) and capture a pre-migration Time Travel bookmark before any remote op.
4. **Cloudflare WAF / Rate Limiting rules** (needed before Phase 2/prod for `H4`).

---

## 9. Remaining Blockers (Not Started — Awaiting Phase 2 Authorization)

- **Before Staging:** User approval to commit the clean H6 release baseline + create the isolated Cloudflare staging D1 database & apply `env.staging` config.
- **Before Production (`P1`):** `H2` (Personal Game Director `LIMIT 2500` / D1 read amplification), `H3` (Workers-incompatible `/api/admin/import`), `H4` (API rate limiting), `H5` (CSRF on 8 legacy mutating routes), `M3` (stub `/api/admin/backup`), `M4` (Crossword Studio `fact_checker` gate & anti-self-approval).
- **Recommended (`P2` / `P3`):** `M1`, `M2`, `M5`–`M10`, `L1`–`L7`, CI expansion (`.github/workflows/web-ci.yml` to run PR 1–9 tests with isolated temp DBs), and rollback scripts for `0003`–`0010` (note: only `0001`–`0002` currently have `.down.sql` files).

---

## 10. Safety Verification Statement

No production Cloudflare D1 writes, no remote migrations, no Worker/Pages deployments, no Cloudflare resource creations, no secret/env changes, no `GF_SERVER_MODE_*` or `AI_ALLOW_PAID_INFERENCE` enablements, no notification sends, no git commits/pushes/resets, and no modifications to `web/wrangler.jsonc` or `web/drizzle/0005_user_preferences.sql` were executed.
