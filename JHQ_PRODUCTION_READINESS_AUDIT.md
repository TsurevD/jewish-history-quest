# Jewish History Quest (JHQ) — Production Readiness Audit

**Audit Date:** 2026-12-20  
**Scope:** Full independent read-only audit of PR 0 – PR 9 (User Experience, Content Production, Management Intelligence)  
**Mode:** **STRICT READ-ONLY** — zero source files, migrations, tests, git commits, databases, secrets, or infrastructure modified.  
**Auditor Role:** Principal Engineer / Application Security Auditor / DBRE / QA Lead

---

## A. Executive Summary

Jewish History Quest has a well-structured additive architecture spanning all 16 Admin Command Center modules, a standalone user-facing **My Daily Quest** experience (`/daily-quest`), server-side rubric grading, and a clean D1-compatible migration chain (`0001`–`0009`). **Zero `CRITICAL` security regressions** were found in PR 1–9: hardcoded fallback admin passwords are removed, every one of the **41** `/api/admin/**` routes enforces `requireAdminPermission`/`requireGameFactoryRole` plus CSRF on mutations, `/api/rubrics/answer` strictly rejects client-trusted `isCorrect`, and PR 8B's Personal Game Director strips `serverAnswerKeyJson` before returning public task payloads while enforcing `userId` ownership and canonical `Подтверждено` verification.

However, **6 `HIGH` findings** and **10 `MEDIUM` findings** prevent immediate production deployment. Most notably, a live **`CHECK` constraint mismatch (`'3x_week'`)** will crash `/daily-quest` preference saves on both local SQLite and Cloudflare D1; **Personal Game Director's `LIMIT 2500` unbounded join** burns ~4,700 D1 row reads per user/day and silently drops 74–79% of production content; **`/api/admin/import`** depends on `node:fs` and `better-sqlite3` and cannot execute on Cloudflare Workers; **zero rate limiting** exists across all API routes; **8 legacy mutating routes** lack CSRF origin validation; and **`wrangler.jsonc` has no staging environment** while all PR 1–9 changes remain uncommitted on `main`.

- **Strengths:** Strong RBAC & secret-redacted audit pipeline; zero client-bundle leaks after `daily-quest-constants.ts` extraction; OWASP CSV formula-injection escaping + UTF-8 BOM exports; live uncached `/api/health` ping with sanitized errors; D1-safe additive SQL (`0001`–`0009`, zero `BEGIN`/`COMMIT`).
- **Critical/High Risks:** `3x_week` DB crash (`H1`), D1 quota / `LIMIT 2500` truncation (`H2`), Workers-incompatible importer (`H3`), no rate limiting (`H4`), legacy CSRF gaps (`H5`), no staging env / uncommitted worktree (`H6`).
- **Deployment Recommendation:** Do **not** deploy to production. Fix `P0` blockers first, test migrations `0001`–`0009` on an isolated Cloudflare D1 staging clone, then complete `P1` hardening before requesting production approval.

---

## B. GO / NO-GO Decision

### **CONDITIONAL GO** *(Staging ONLY after P0 blockers `H1` and `H6` are resolved)*  
### **NO-GO for Production** *(until all `P0` + `P1` items and staging D1 migration verification pass with explicit approval)*

---

## C. Risk Register

| ID | Finding | Severity | Evidence | Impact | Required Action |
|---|---|---|---|---|---|
| **H1** | `frequency` `CHECK` constraint mismatch (`'3x_week'` rejected by DB) | **HIGH** | [`0005_user_preferences.sql:17`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/drizzle/0005_user_preferences.sql#L17) & [`db/index.ts:729`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/db/index.ts#L729) allow `('daily','weekdays','weekends','weekly','custom')`, while [`daily-quest-constants.ts:44`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/daily-quest-constants.ts#L44) exposes `'3x_week'` | Selecting "3 раза в неделю" in `/daily-quest` throws `SQLITE_CONSTRAINT` in both SQLite and D1 | Align SQL `CHECK` constraint and TS allowlist (`'3x_week'` vs `'weekly'`/`'custom'`), add negative+positive test |
| **H2** | Personal Game Director `LIMIT 2500` unscoped join & D1 read amplification | **HIGH** | [`personal-game-director.ts:186-211`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/personal-game-director.ts#L186-L211) (`LIMIT 2500`, no `ORDER BY`, no SQL filter on `era`/`category`/`difficulty`) + lines 153–168 (`LIMIT 2000` answers) | ~4,700 row reads/user/day; silently hides 74–79% of 9,636–12,000 prod riddles; false shortfalls & D1 free-tier quota exhaustion (`code: 7500` seen in PR 1) | Push `era`, `primary_category`, `difficulty`, and exclusion filters into indexed SQL queries; cap fetch tightly or use deterministic offset/bucket selection |
| **H3** | `/api/admin/import` depends on `node:fs` + `better-sqlite3` | **HIGH** | [`api/admin/import/route.ts:16`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/import/route.ts#L16) → [`importer.ts:1-60`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/importer.ts#L1-L60) (`fs.readFileSync`, `REPO_ROOT`, `getSqlite`) | Cannot execute in Cloudflare Workers production runtime | Replace with D1-compatible chunked upload / Wrangler CLI import runbook and disable server-side `fs` import in Workers |
| **H4** | Zero rate limiting across entire API surface | **HIGH** | Automated scan of all mutating API routes returned `Rate=False` on every route incl. `auth/login`, `auth/register`, `content/report`, `analytics/visit`, `analytics/game-event`, `daily-quest/today` | Brute-force credential attacks; unauthenticated D1 write/storage DoS via `/api/content/report` and `/api/analytics/*` | Add Cloudflare WAF / Rate Limiting Rules + per-user/IP throttling on auth, reporting, and telemetry endpoints |
| **H5** | Missing CSRF validation on 8 legacy mutating routes | **HIGH** | Automated scan confirmed `CSRF=False` on `/api/game/sessions`, `/api/game/sessions/[id]/answer`, `/api/quiz-night/rooms`, `/api/quiz-night/rooms/[code]`, `/join`, `/submit`, `/api/wheel`, `/api/wheel/[id]` | Relies solely on `SameSite=Lax`; weaker CSRF posture than PR 1–9 routes | Add `verifySameOriginRequest(request)` to all 8 mutating routes |
| **H6** | No staging environment, no Cron Triggers, and uncommitted PR 1–9 worktree | **HIGH** | [`wrangler.jsonc:1-37`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/wrangler.jsonc#L1-L37) has only prod DB `34b6d489-...` & no `env.staging` or `triggers.crons`; `git log -n 1` is `96de660` (all PR 1–9 uncommitted/untracked) | Cannot validate migration chain on isolated staging D1; no clean commit/tag rollback boundary; rollups never refresh automatically | Commit PR 1–9 cleanly on feature branches/tags; add `env.staging` + staging D1 ID; configure scheduled rollup refresh or manual runbook |
| **M1** | My Daily Quest UI promises formats/languages/topics/schedule not honored by generator | **MEDIUM** | [`daily-quest-constants.ts:24-39`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/daily-quest-constants.ts#L24-L39) vs [`personal-game-director.ts:185-285`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/personal-game-director.ts#L185-L285) | Choosing `crossword`/`photo-quiz`/`klezmer` still serves MCQ `riddles`; `preferredLanguage` (`en`/`he`), `preferredTopics`, `frequency`, and `deliveryTimeUtc` are saved but not enforced | Label unsupported formats/languages honestly in UI (or wire real Crossword/Photo/Audio adapters + `frequency` gate) |
| **M2** | Daily Quest answers excluded from PR 3 knowledge scoring & streaks | **MEDIUM** | `submitDailyPackageAnswer` writes only `daily_quest_packages.answers_json` + `analytics_events`, not `game_sessions`/`game_answers` | Users completing Daily Quests see no change in PR 3 Knowledge Level, streaks, or achievements | Record trusted Daily Quest answers into a `daily_quest` `game_sessions`/`game_answers` record or include them in intelligence queries |
| **M3** | `/api/admin/backup` is a misleading stub | **MEDIUM** | [`api/admin/backup/route.ts:1-33`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/backup/route.ts#L1-L33) | Returns `ok: true` with `"Recorded D1 Time Travel checkpoint"` without calling Cloudflare API or creating a real backup | Rename to read-only Time Travel instructions or integrate real Wrangler/API bookmark capture |
| **M4** | Crossword Studio allows placeholder citation & self-approval before publish | **MEDIUM** | `crossword-studio-service.ts` checks `citation.length >= 5`; `editor` holds both `crossword:edit` and `game_factory:review` ([`admin-rbac.ts:205-220`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/admin-rbac.ts#L205-L220)); `publishCandidate` does not require `human_verified_at` | An editor could enter a dummy source string, approve own draft, and submit for `content_admin` publication without `fact_checker` review | Enforce separation of duties (`reviewedBy !== author`) and require `human_verified_at` for publication |
| **M5** | Non-atomic `answersJson` read-modify-write race in Daily Quest | **MEDIUM** | `submitDailyPackageAnswer` reads, merges, and updates `daily_quest_packages.answers_json` without CAS/transaction | Simultaneous clicks on two tasks can overwrite one graded answer | Normalize into a `daily_quest_answers` row table (`UNIQUE(package_id, task_id)`) or add optimistic locking |
| **M6** | Partial UI-to-backend parity in PR 7 & PR 8C admin clients | **MEDIUM** | `AdminModerationClient.tsx` ignores `candidates`, `visuals`, `audio` returned by `listModerationQueue()`; `AdminFactCheckingClient.tsx` omits `unverifiedPersons` list; `AdminNotificationsClient.tsx` has no UI buttons for `update_status` | Staff must inspect DB/API directly for GF/media queues, unverified person IDs, and draft approval transitions | Render returned queues and status controls in the UI |
| **M7** | Incomplete test isolation & unsafe default `npm test` script | **MEDIUM** | `admin-rbac.test.ts:1-26`, `executive-dashboard.test.ts:1-30`, `users-intelligence.test.ts:1-30` statically import `../src/db` without `JHQ_DB_PATH`; [`package.json:16`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/package.json#L16) runs `tsx --test tests/*.test.ts` with no temp DB; 3 legacy failures persist | Running `npm test` touches persistent `web/var/jhq.test.db`, causing idempotency collisions (`game-factory-e2e.test.ts:277`, `game-factory-persistence.test.ts:298`) | Convert remaining tests to dynamic `import()` with `os.tmpdir()` DB and fix legacy `quiz_night_*.json` schemas (`platform.test.ts:14`) |
| **M8** | Event normalization drops PR 7/8 events into `"other"` | **MEDIUM** | [`analytics-rollups.ts:35-54`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/analytics-rollups.ts#L35-L54) omits `content_reported`, `preference_updated`, `daily_challenge_generated`, `daily_challenge_opened`, `daily_challenge_completed` | Rollup tables cannot break down Daily Quest or content-report funnels directly | Add the 5 canonical events to `EVENT_ALIAS_MAP` and rollup counters |
| **M9** | Legacy static `/crossword` ships puzzle answers in client bundle | **MEDIUM** | [`ClassicCrosswordGame.tsx:15`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/components/ClassicCrosswordGame.tsx#L15) imports `CLASSIC_CROSSWORD_PUZZLE` directly | Client-side answer inspection possible (expected while `GF_SERVER_MODE_CROSSWORD=false`) | Keep documented as legacy; migrate to Game Factory server session runtime when approved |
| **M10** | Missing `Content-Security-Policy` & permissive Origin-absent CSRF fallback | **MEDIUM** | [`next.config.ts:4-25`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/next.config.ts#L4-L25) has no CSP; [`admin-rbac.ts:513-516`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/admin-rbac.ts#L513-L516) allows requests without `Origin` and trusts `x-forwarded-host` | Reduced defense-in-depth against XSS and non-standard cross-origin clients | Add strict CSP header; consider synchronizer CSRF token for sensitive admin mutations |
| **L1** | Missing audit logs on report-preset delete & legacy analytics export | **LOW** | `api/admin/reports/route.ts` delete branch; [`api/admin/analytics/export/route.ts:1-38`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/analytics/export/route.ts#L1-L38) (also lacks `Cache-Control: no-store` / `nosniff`) | Minor audit-trail and caching inconsistency | Add `writeAuditLog` and `no-store`/`nosniff` headers |
| **L2** | Hardcoded `NODE_ENV === "production"` for cookie `secure` in rubric route | **LOW** | [`api/rubrics/answer/route.ts:124`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/rubrics/answer/route.ts#L124) | Guest cookie not set over HTTP prod preview; works on HTTPS prod | Replace with `shouldUseSecureCookie(request)` |
| **L3** | Unbounded `rubric_attempts` read on every answer submission | **LOW** | [`api/rubrics/answer/route.ts:105-109`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/rubrics/answer/route.ts#L105-L109) | Extra D1 row reads for heavy rubric players | Replace with SQL `COUNT(*)` and `SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END)` |
| **L4** | Incomplete RU localization in PR 6–9 admin screens & `AdminDashboardClient` | **LOW** | Browser check confirmed mixed English KPI/header literals under RU mode (`Active subs`, `Capacity vs Demand`, `DB Status`, `New Campaign Draft`) | Cosmetic UX polish inconsistency | Complete `COPY.ru`/`COPY.en` dictionaries |
| **L5** | Icon-only delete buttons lack `aria-label` | **LOW** | `Trash2` controls in `AdminCrosswordStudioClient` (sources), `AdminDailyChallengeClient`, `AdminReportsClient` | Screen-reader accessibility gap | Add localized `aria-label` attributes |
| **L6** | `EXPECTED_TABLES` health probe checks 23 subset tables | **LOW** | [`reports-system-health-service.ts:278-303`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/reports-system-health-service.ts#L278-L303) omits legacy tables (`quests`, `quiz_night_packs`, `visual_assets`, `auth_sessions`, `game_sessions`, `game_answers`, `rubric_attempts`, `analytics_events`, `content_audit_logs`, `ai_models`, `ai_jobs`, `ai_usage_logs`) | Dynamic `sqlite_master` check is genuine (not hardcoded), but doesn't detect a missing legacy table | Expand list to cover all core tables |
| **L7** | Residual `admin/[section]/page.tsx` placeholder & non-idempotent `ALTER TABLE` | **LOW** | [`admin/[section]/page.tsx:1-60`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/admin/%5Bsection%5D/page.tsx#L1-L60); `0003:44-51`; `0006:8` | Dead roadmap copy; raw re-run of `0003`/`0006` outside `d1_migrations` fails on duplicate column | Return 404/redirect for legacy slugs; always execute migrations via `wrangler d1 migrations apply` |
| **I1** | `admin_roles`/`admin_permissions` populated lazily at runtime | **INFO** | `0003_admin_rbac_audit.sql` contains DDL only; `ensureAdminRbacSeeded()` populates rows on first call | First cold request performs seed writes | Acceptable; document in deployment smoke-test checklist |
| **I2** | `data/all_quiz.json` has 4,000 parent entries (×3 riddles = 12,000) | **INFO** | Verified via Node read: `all_persons: 4000`, `all_quiz: 4000`, `visual_assets: 265` | Prevents confusion between 4,000 entries and 12,000 riddles | Keep wording precise in Content Intelligence UI |
| **I3** | Pre-`0003` fallback in `getRequestIdentity()` | **INFO** | [`identity.ts:59-75`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/identity.ts#L59-L75) retries without `users.status` if query throws | Safe transitional guard before `0003`; should be removed after prod migrates | Track for post-migration cleanup |
| **I4** | Next.js dev `N` overlay overlaps bottom-left sidebar avatar | **INFO** | Observed in dev preview screenshots only | Dev-only artifact; absent in production builds | None required |

---

## D. PR 0 – PR 9 Traceability Matrix

| PR | Claimed Functionality | Actual Implementation Verified | Evidence | Status |
|---|---|---|---|---|
| **PR 0** | Read-only architecture & data audit | Audit report artifact exists; baseline findings confirmed | `pr0_architecture_data_audit.md` | **VERIFIED** |
| **PR 1** | Admin shell, 8 roles, 30 perms, security S1–S5, RU/EN/HE-ready | Confirmed in `admin-rbac.ts`, `auth.ts:166-170`, `google/callback/route.ts:91-152`, `logout/route.ts`, `AdminI18nProvider.tsx:57`, 41 admin API routes checked | Static audit + RBAC route scan | **VERIFIED (with L1, M10)** |
| **PR 2** | Executive Dashboard, rollups, consent visitor tracking | Confirmed `0004_analytics_daily_rollups.sql`, `analytics-rollups.ts`, `/api/admin/executive/**`, `/api/analytics/visit`; manual rollup trigger only | Schema + code read | **VERIFIED (with H6 cron gap, M8 event map gap)** |
| **PR 3** | Users directory, profiles, 5-tier knowledge, 6-epoch heatmap, cohorts | Confirmed `0005_user_preferences.sql`, `knowledge-intelligence.ts`, `cohort-retention.ts`, `users-intelligence-service.ts`, `/admin/users`, `/admin/intelligence` | Code read + bounded queries | **VERIFIED (with H1 `0005` CHECK mismatch)** |
| **PR 4** | Game Analytics (20 formats) + server-side rubric grading | Confirmed `0006_game_analytics.sql`, `rubric-grader.ts`, `/api/rubrics/answer` (rejects `isCorrect`), `/admin/games` (table clipping fix confirmed) | Code read + prior screenshot | **VERIFIED (with L2, L3)** |
| **PR 5** | Content Intelligence, 3-way reconciliation, capacity calculator | Confirmed `content-intelligence-service.ts:84-95` strictly uses `verificationStatus = 'Подтверждено' AND publicationStatus = 'published'`; JSON verified `4000 / 265` | Code read + isolated Node check | **VERIFIED** |
| **PR 6** | Crossword Studio (GF reuse, 10 checks, CSP gen, diff, preview) | Confirmed `crossword-studio-service.ts`, 5 API routes, `AdminCrosswordStudioClient.tsx`; AI confidence decoupled from verification | Code read + `crossword-studio.test.ts` (4/4 PASS in `os.tmpdir`) | **VERIFIED (with M4 self-approval gap)** |
| **PR 7** | Moderation queue, public reports, reviewer metrics, fact-checking sources | Confirmed `0007_moderation_factcheck.sql`, `moderation-factcheck-service.ts`, `/api/content/report`, `/admin/moderation`, `/admin/fact-checking` | Code read + `moderation-factcheck.test.ts` (3/3 PASS in `os.tmpdir`) | **PARTIAL UI (M6), H4 no rate limit** |
| **PR 8A** | Standalone My Daily Quest subscription builder (`/daily-quest`) | Confirmed `daily-quest-constants.ts` (browser-safe), `daily-quest-prefs-service.ts`, `/api/daily-quest/{preferences,subscription}`, `/daily-quest` linked from `/profile` & `Navbar` | Code read + `daily-quest-prefs.test.ts` (1/1 PASS in `os.tmpdir`) | **DEFECT `H1` (`3x_week` CHECK failure) + M1** |
| **PR 8B** | Personal Game Director (idempotent, strict verified, server grading) | Confirmed `0008_daily_quest_packages.sql`, `personal-game-director.ts`, `/api/daily-quest/today`, `DailyQuestRunnerClient.tsx` | Code read + `personal-game-director.test.ts` (1/1 PASS in `os.tmpdir`) | **VERIFIED SECURITY / DEFECT `H2`, `M1`, `M2`, `M5`** |
| **PR 8C** | Admin subscription management & draft-only notifications | Confirmed `admin-subscriptions-service.ts`, `/admin/daily-challenge`, `/admin/notifications` (`auto_send_enabled = 0`) | Code read + `admin-subscriptions.test.ts` (1/1 PASS in `os.tmpdir`) | **VERIFIED (with M6 notification status UI gap)** |
| **PR 9** | Reports/Exports (7 types, CSV safety) & System Health | Confirmed `0009_reports_system_health.sql`, `reports-system-health-service.ts`, uncached `/api/health` (no raw `err.message`), `/admin/reports`, `/admin/system-health` | Code read + `reports-system-health.test.ts` (3/3 PASS in `os.tmpdir`) | **VERIFIED (with L1, L6)** |

---

## E. Security Findings Summary

### Confirmed Strengths
- **Password & Bootstrap (`auth.ts:148-190`):** Scrypt (`crypto.scryptSync` + 16B random salt + `timingSafeEqual`). Hardcoded fallback password removed; requires `JHQ_ADMIN_PASSWORD` ≥ 12 chars.
- **Session Lifecycle (`auth.ts:28-64`, `identity.ts:26-98`, `logout/route.ts:1-27`):** SHA-256 hashed opaque 32-byte tokens, 30-day expiry, `HttpOnly`, `SameSite=Lax`, `shouldUseSecureCookie(request)`, `revokeAuthSession` deletes DB row on logout, `suspended` accounts rejected at login, OAuth callback, `getRequestIdentity`, and `requireAdminPermission`.
- **Google OAuth (`google/route.ts:1-52`, `google/callback/route.ts:1-157`):** CSPRNG `state` verified against `HttpOnly` cookie, `email_verified !== true` strictly rejected, state cookie cleared after callback.
- **Admin RBAC (`admin-rbac.ts` + scan):** **41 / 41** `/api/admin/**` route handlers call `requireAdminPermission` or `requireGameFactoryRole`. **All mutating admin routes** enforce CSRF origin checks (except `crossword-studio` `mode === "check"` read-only validator, which still requires `crossword:edit`). Non-publishing roles (`editor`, `moderator`, `fact_checker`, `host`, `player`) do NOT hold `content:publish` or `game_factory:publish`.
- **Secret Redaction:** `writeAuditLog` redacts password/token/secret/key/cookie/hash keys; `sanitizeHealthSummary` strips Bearer tokens, `hf_*`, `sk-*`, and `api_key=...`; `/api/health` hides raw DB errors.

### Confirmed Vulnerabilities / Weaknesses
- **No rate limiting (`H4`)**, **8 legacy mutating endpoints missing CSRF (`H5`)**, **no CSP header & permissive Origin-absent CSRF fallback (`M10`)**, **stub `/api/admin/backup` (`M3`)**, **Crossword Studio self-approval/placeholder citation (`M4`)**, and **Workers-incompatible `/api/admin/import` (`H3`)**.

### Unverified Assumptions (Require Staging Check)
- Cloudflare Workers secret values (`JHQ_ADMIN_PASSWORD`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`), Cloudflare WAF/bot rules, and actual D1 production schema state (not queried in this read-only audit; PR 1 hit daily read cap `code: 7500`).

---

## F. Database & Migration Assessment (`0001` → `0009`)

| Migration | Statements | Destructive Ops | `BEGIN/COMMIT` | Compatibility / Risk |
|---|---|---|---|---|
| `0001_game_factory_tables.sql` | 5 `CREATE TABLE IF NOT EXISTS`, indexes, `CHECK`, partial unique indexes | None | None | Assumes legacy `ai_models(model_id)` exists (`FK`). Safe on D1. |
| `0002_audio_assets.sql` | 1 `CREATE TABLE IF NOT EXISTS`, 3 indexes | None | None | Clean, standalone. Safe on D1. |
| `0003_admin_rbac_audit.sql` | 4 `CREATE TABLE IF NOT EXISTS`, 6 `ALTER TABLE ADD COLUMN`, indexes | None | None | Assumes `users` and `content_audit_logs` exist; **`ALTER TABLE` not re-runnable outside `d1_migrations`**; tables start empty until `ensureAdminRbacSeeded()`. |
| `0004_analytics_daily_rollups.sql` | 2 `CREATE TABLE IF NOT EXISTS`, 8 indexes (6 on legacy tables) | None | None | Clean, purely additive. Indexing large prod tables briefly uses D1 write/read quota. |
| `0005_user_preferences.sql` | 1 `CREATE TABLE IF NOT EXISTS`, 5 indexes | None | None | **HIGH (`H1`):** `CHECK (frequency IN ('daily','weekdays','weekends','weekly','custom'))` conflicts with PR 8A `'3x_week'`. |
| `0006_game_analytics.sql` | 1 `ALTER TABLE ADD COLUMN`, 4 indexes | None | None | Non-idempotent `ALTER TABLE` outside `d1_migrations`; otherwise clean. |
| `0007_moderation_factcheck.sql` | 3 `CREATE TABLE IF NOT EXISTS`, 6 indexes | None | None | Clean; references `users(id)`. |
| `0008_daily_quest_packages.sql` | 4 `CREATE TABLE IF NOT EXISTS`, 5 indexes | None | None | Clean; `UNIQUE(user_id, day_utc)` enforces idempotency; `auto_send_enabled DEFAULT 0`. |
| `0009_reports_system_health.sql` | 2 `CREATE TABLE IF NOT EXISTS`, 3 indexes | None | None | Clean; references `users(id)`. |

**Schema Dependencies Verified:** `users` → (`0003`, `0005`, `0007`, `0008`, `0009`); `ai_models` → (`0001`); `persons`/`riddles`/`game_sessions`/`game_answers`/`analytics_events`/`rubric_attempts`/`user_collection` → indexes in (`0004`, `0005`, `0006`).  
**Expected 23-Table Probe:** Verified dynamically via `SELECT name FROM sqlite_master WHERE type = 'table'` in [`reports-system-health-service.ts:316-325`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/reports-system-health-service.ts#L316-L325) (NOT hardcoded), though omits legacy tables noted in `L6`.

---

## G. My Daily Quest Validation (PR 8A / 8B / 8C)

- **Subscription lifecycle (`activate | pause | resume | cancel`):** Verified in `daily-quest-prefs-service.ts` and `daily-quest-prefs.test.ts` (PASS). **Broken for `'3x_week'` (`H1`).**
- **Strict eligibility:** Confirmed `personal-game-director.ts:203-209` filters `riddles.publicationStatus = 'published'`, `persons.publicationStatus = 'published'`, `persons.verificationStatus = 'Подтверждено'` (legacy `'verified'` excluded!). Active `daily_challenge_exclusions` enforced.
- **Idempotency & concurrency:** `UNIQUE(user_id, day_utc)` + `onConflictDoNothing()` + re-fetch guarantees single package per UTC day. However, `submitDailyPackageAnswer` has a minor `answersJson` read-modify-write race (`M5`).
- **Answer-key security:** **PASS.** `serverAnswerKeyJson` is never returned in `toPublicPackage()` or `/api/daily-quest/today`; ownership (`eq(dailyQuestPackages.userId, userId)`) blocks cross-user IDOR; grading is server-authoritative.
- **Product parity gaps:** Format/language/topic/schedule prefs are stored but not fully honored (`M1`); Daily Quest answers do not feed `game_answers` (`M2`); `LIMIT 2500` unscoped join risks D1 quota & hides content (`H2`).
- **Notifications:** `auto_send_enabled = 0` permanently enforced; external channels logged as `draft_only`. Zero real sends possible.

---

## H. Analytics & Data Integrity

- **Trusted knowledge scoring:** `rubric_attempts` excluded from PR 3 knowledge levels (strictly `game_answers`); `/api/rubrics/answer` now grades server-side (rejects client `isCorrect`).
- **Cohort retention:** Separates Classic Exact-Day (`D0+N`) from Rolling On-or-After (`>=D0+N`), returning `null` for immature cohorts rather than `0%`.
- **Source reconciliation verified locally:** `data/all_persons.json` = `4,000`, `data/all_quiz.json` = `4,000` entries (12,000 riddles), `data/visual_assets.json` = `265`. Active prod D1 was NOT queried during this audit (previous PR 0 snapshot: `3,212 / 9,636 / 114`).
- **Rollup gaps:** 5 PR 7/8 events missing from `EVENT_ALIAS_MAP` (`M8`); no Cron Trigger to refresh rollups (`H6`).

---

## I. Test Evidence Classification

| Classification | Test Files | Result |
|---|---|---|
| **Executed in this audit (confirmed `os.tmpdir()` + `JHQ_DB_PATH` + dynamic `import()`)** | `crossword-studio.test.ts`, `moderation-factcheck.test.ts`, `daily-quest-prefs.test.ts`, `personal-game-director.test.ts`, `admin-subscriptions.test.ts`, `reports-system-health.test.ts` | **13 / 13 PASSED** (2.10s) |
| **Read-only static check executed in this audit** | `node node_modules/typescript/bin/tsc --noEmit` | **EXIT 0 (0 errors)** |
| **Inspected, NOT re-executed (static `import { db } from "../src/db"` lacks self-contained `JHQ_DB_PATH` isolation)** | `admin-rbac.test.ts`, `executive-dashboard.test.ts`, `users-intelligence.test.ts`, `game-analytics.test.ts`, `content-intelligence.test.ts` | Reported 24/24 PASS in prior session; **unverified in strict read-only audit** |
| **Known legacy failures (inspected; unrelated to PR 1–9)** | `game-factory-e2e.test.ts:277` (hardcoded `sess-sat-001`), `game-factory-persistence.test.ts:298` (deterministic seed `771122`), `platform.test.ts:14` (legacy `quiz_night_*.json` schema mismatch) | Confirmed non-PR-1–9 issues |
| **Missing test coverage** | `'3x_week'` frequency DB insert (would have caught `H1`!), concurrent `submitDailyPackageAnswer`, D1-scale `LIMIT 2500` pool coverage, route-level HTTP rate-limit & CSRF tests on legacy routes | **Gap documented** |

---

## J. Production Deployment Checklist *(DO NOT EXECUTE WITHOUT APPROVAL)*

1. Resolve `P0` blockers (`H1`, `H6` clean commit/tag + staging D1 setup).
2. Resolve `P1` blockers (`H2`, `H3`, `H4`, `H5`, `M3`, `M4`).
3. Verify Cloudflare Workers secrets (`JHQ_ADMIN_PASSWORD` ≥ 12 chars, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
4. Confirm Cloudflare D1 daily row-read/write quota headroom.
5. Capture recoverable **D1 Time Travel** bookmark (`wrangler d1 time-travel info jewish-history-quest-db`).
6. Clone prod D1 into isolated **staging** D1; apply `0001 → 0002 → 0003 → 0004 → 0005 → 0006 → 0007 → 0008 → 0009` via `wrangler d1 migrations apply` and run full smoke tests (incl. `'3x_week'`, `/daily-quest`, `/admin/system-health`, `/api/health`).
7. Deploy Worker with all `GF_SERVER_MODE_*` flags `false`, `AI_ALLOW_PAID_INFERENCE` disabled, and notification auto-send disabled.
8. Validate `/api/health` (`db.ok: true`), `/admin/system-health` (`23/23`+ tables), RBAC denials, and clean error logs before opening traffic.

---

## K. Rollback Plan & Limitations

- **Application rollback:** Re-deploy previous Cloudflare Worker version (`wrangler deployments list` / `wrangler rollback`). Safe immediately because all 9 migrations are purely additive and leave existing gameplay tables untouched.
- **Database rollback limitation:** Additive `CREATE TABLE` / `CREATE INDEX` / `ALTER TABLE ADD COLUMN` migrations are **NOT automatically reversible** via down-migrations in D1. To roll back schema or bad writes, either:
  1. Restore the entire D1 database to the pre-migration **Time Travel bookmark** (loses any user writes created *after* the bookmark!), **or**
  2. Apply a **forward-fix migration** (preferred when live user traffic has written new rows).

---

## L. Prioritized Final Action Plan

- **P0 (Must fix before staging):**
  - `H1`: Fix `frequency` `CHECK` constraint mismatch (`'3x_week'`) in `0005_user_preferences.sql` and `db/index.ts`.
  - `H6`: Commit PR 1–9 cleanly (tag rollback baseline) and add `env.staging` + staging D1 database to `wrangler.jsonc`.
- **P1 (Must fix before production):**
  - `H2`: Refactor `personal-game-director.ts` SQL filtering to eliminate `LIMIT 2500` silent truncation & cut D1 row reads.
  - `H3`: Replace `node:fs`/`better-sqlite3` `/api/admin/import` with D1-compatible import workflow.
  - `H4`: Add rate limiting (Cloudflare WAF/Rules + app-level checks) on auth, reporting, and telemetry endpoints.
  - `H5`: Add `verifySameOriginRequest` to the 8 legacy mutating routes.
  - `M3`: Replace stub `/api/admin/backup` messaging with honest Time Travel status or real snapshot hook.
  - `M4`: Require `fact_checker` `human_verified_at` and prevent Crossword Studio self-approval before publishing.
- **P2 (Recommended before general release):**
  - `M1`, `M2`, `M5`, `M6`, `M7`, `M8`, `M10` (CSP header + Origin guard, atomic Daily Quest answers, UI queue/status parity, `EVENT_ALIAS_MAP`, full test DB isolation, Daily Quest → `game_answers` integration, honest format/language scope labeling).
- **P3 (Future improvements):**
  - `M9` (migrate legacy static `/crossword` to GF server runtime), `L1`–`L7` (RU localization sweep, `aria-label`s, expand `EXPECTED_TABLES`, audit logs on report-config delete & legacy export, remove `admin/[section]` placeholder & pre-`0003` fallback after prod migrates).
