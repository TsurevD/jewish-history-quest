# JHQ — Git Release Plan

**Status:** **PLAN ONLY — ZERO FILES STAGED OR COMMITTED**  
**Current Branch:** `main` (`96de660`)  
**Working Tree Audit (`git status --porcelain=v1`):** `667` compact entries (`80` modified, `587` untracked); `-uall` expands to **`1,531` individual files**.

---

## 1. Complete File Classification Summary (`-uall`)

| Bucket | File Count | Release Inclusion | Notes |
|---|---:|---|---|
| `web_src` | 221 | **INCLUDE** (split by logical PR below) | App routes, API routes, lib services, UI components |
| `web_config_or_misc` | 14 | **INCLUDE (selective)** | `next.config.ts`, `package.json`, `package-lock.json`, `open-next.config.ts`, `drizzle.config.ts`, `scripts/seed.ts`, `scripts/export-d1-sql.ts`, `drizzle-rollbacks/*`, `worker-configuration.d.ts`, `wrangler.jsonc` (exclude `tsconfig.tsbuildinfo`!) |
| `migrations_0001_0009` | 9 | **INCLUDE** | Ordered Drizzle SQL migrations `0001`–`0009` |
| `phase1_remediation` | 1 | **INCLUDE** | `web/drizzle/0010_user_preferences_frequency.sql` |
| `phase3_remediation` | 1 | **INCLUDE** | `web/drizzle/0011_daily_quest_answers.sql` |
| `tests` | 22 | **INCLUDE (verify `platform.test.ts` diff first)** | 13 PR/Phase 3 suites + 9 unit/GF suites |
| `release_docs` | 4 | **INCLUDE (optional docs commit)** | Prior audit & Phase 1–3 reports + 5 new final release docs |
| `root_docs_or_other` | 25 | **EXCLUDE / separate PR** | `.github/workflows/web-ci.yml`, `docs/game-factory/*`, `docs/*.docx`, `docs/MONETIZATION_PLAN.md`, `crossword-prototype.html`, `scripts/finmodel.py`, `scripts/session_matchmaker.*` |
| `unrelated_data` | 2 | **EXCLUDE** | `data/candidates_wikidata.json`, `data/quizzes/quiz_night_cuisine.json` |
| `media_assets` | 1,005 | **EXCLUDE** | Binary portraits/audio/illustrations under `media/` and `web/public/` (commit separately via dedicated media PR or LFS) |
| `scratch_or_build` | 227 | **EXCLUDE** | `web/var/*`, `web/.next*`, `web/.open-next/`, `_*.py`, logs |

---

## 2. Proposed Logical Commit Sequence (Do NOT Run `git add .`)

| # | Commit Title | Exact Scope / Files | Dependencies | Risk |
|---|---|---|---|---|
| 1 | `chore(db): add D1 migration chain 0001-0011 and Drizzle config` | `web/drizzle/0001_*.sql` .. `0011_*.sql`, `web/drizzle-rollbacks/*`, `web/drizzle.config.ts`, `web/src/db/schema.ts`, `web/src/db/index.ts`, `web/scripts/export-d1-sql.ts` | None | Medium (schema foundation) |
| 2 | `feat(cf): add OpenNext Cloudflare Workers configuration` | `web/open-next.config.ts`, `web/wrangler.jsonc` *(prod only; staging added later on approval)*, `web/worker-configuration.d.ts`, `web/next.config.ts` (CSP + headers), `web/package.json`, `web/package-lock.json` | #1 | Medium (runtime config) |
| 3 | `feat(game-factory): add dual-runtime tx layer, generators, adapters and APIs` | `web/src/lib/game-factory/*`, `web/src/app/api/admin/game-factory/*`, `web/src/app/api/game/factory/*`, `web/src/app/admin/game-factory/*` | #1, #2 | Medium (`GF_SERVER_MODE_*` stays OFF) |
| 4 | `feat(admin): PR 1 foundation, RBAC, CSRF, rate-limit, audit redaction and i18n` | `web/src/lib/admin-rbac.ts`, `web/src/lib/admin-foundation-service.ts`, `web/src/lib/admin-i18n*.ts`, `web/src/lib/rate-limit.ts`, `web/src/lib/auth.ts`, `web/src/lib/d1-safe-import.ts`, `web/src/app/admin/layout.tsx`, `web/src/app/admin/team/*`, `web/src/app/admin/audit/*`, `web/src/app/api/admin/team/*`, `web/src/app/api/admin/audit/*`, `web/src/app/api/admin/import/route.ts`, `web/src/app/api/admin/backup/route.ts`, hardened legacy CSRF routes (`game/sessions`, `quiz-night`, `wheel`, `auth/*`) | #1, #2 | High (security core) |
| 5 | `feat(analytics): PR 2-3 rollups, executive dashboard, users and intelligence` | `web/src/lib/analytics-rollups.ts`, `web/src/lib/executive-dashboard-service.ts`, `web/src/lib/cohort-retention.ts`, `web/src/lib/knowledge-intelligence.ts`, `web/src/lib/users-intelligence-service.ts`, corresponding `/admin`, `/admin/users`, `/admin/intelligence`, and `/api/admin/*` + `/api/analytics/*` routes/components | #1, #4 | Medium |
| 6 | `feat(content): PR 4-5 game analytics, server rubric grader and content intelligence` | `web/src/lib/rubric-grader.ts`, `web/src/app/api/rubrics/answer/route.ts`, `web/src/lib/game-analytics-service.ts`, `web/src/lib/content-intelligence-service.ts`, corresponding `/admin/games`, `/admin/content` routes/components | #4, #5 | Medium |
| 7 | `feat(editorial): PR 6-7 Crossword Studio, Moderation and Fact Checking` | `web/src/lib/crossword-studio-service.ts`, `web/src/lib/moderation-factcheck-service.ts`, corresponding `/admin/crossword-studio`, `/admin/moderation`, `/admin/fact-checking`, `/api/content/report`, and `/api/admin/*` routes/components | #3, #4 | Medium (strict separation of duties) |
| 8 | `feat(daily-quest): PR 8A-8C My Daily Quest, Game Director, atomic answers and notifications` | `web/src/lib/daily-quest-constants.ts`, `web/src/lib/daily-quest-schedule.ts`, `web/src/lib/daily-quest-prefs-service.ts`, `web/src/lib/personal-game-director.ts`, `web/src/lib/admin-subscriptions-service.ts`, `/daily-quest`, `/api/daily-quest/*`, `/admin/daily-challenge`, `/admin/notifications`, `DailyQuest*Client.tsx`, `AdminDailyChallengeClient.tsx`, `AdminNotificationsClient.tsx` | #1, #4, #5 | Medium |
| 9 | `feat(ops): PR 9 reports export, system health and 37-table readiness check` | `web/src/lib/reports-system-health-service.ts`, `/admin/reports`, `/admin/system-health`, `/api/admin/reports`, `/api/admin/analytics/export`, `/api/health` | #1, #4 | Low |
| 10 | `test: add isolated PR 1-9 and Phase 1-3 test suites` | `web/tests/*.test.ts` (excluding `platform.test.ts` until `quiz_night_klezmer.json` decision is made) | #1–#9 | Low |
| 11 | `docs: add audit, remediation, release readiness, runbook and git plan` | `JHQ_*.md` (9 reports) | #1–#10 | Low |

---

## 3. Explicit Exclusions (Must NOT Be Bundled in Release Commits)

- `data/candidates_wikidata.json` & `data/quizzes/quiz_night_cuisine.json` (unrelated data edits)
- `media/**` and `web/public/**` binary assets (`1,005` files — separate PR or asset store)
- `web/var/**`, `web/.next*`, `web/.open-next/`, `web/tsconfig.tsbuildinfo`, `_*.py`, `*.log` (`227` scratch/build files)
- `docs/Jewish_History_Quest_Presentation.docx`, `scripts/finmodel.py`, `scripts/session_matchmaker.*`
- Batches 33–40 JSON datasets (already committed at `30af62e`..`96de660`)

## 4. Safe Staging Reminder

When authorized to commit, stage explicitly by path (never `git add .` or `git add -A`) and review `git diff --cached --stat` before each commit.
