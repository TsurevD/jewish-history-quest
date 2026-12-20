# JHQ — Final Known Limitations

**Date:** 2026-12-20  
Every item below is a verified, honestly disclosed limitation at the end of local Phase 3 + Final Release Readiness verification.

---

## 1. Security & Runtime Limitations

| # | Limitation | Impact | Planned Resolution |
|---|---|---|---|
| **K1** | **Legacy `/crossword` ships answers in client bundle (`M9`)** | `ClassicCrosswordGame.tsx` imports `CLASSIC_CROSSWORD_PUZZLE` directly (`cell.solution`). Client-side answer inspection is possible. | Keep documented as legacy; migrate to Game Factory server runtime when `GF_SERVER_MODE_CROSSWORD` is approved. |
| **K2** | **Cloudflare WAF / global edge rate limiting is `UNCONFIGURED` (`H4`)** | Current `src/lib/rate-limit.ts` is isolate-local (resets across Workers PoPs/restarts). It mitigates single-isolate bursts, not distributed brute force. | Apply the proposed WAF rules in `JHQ_STAGING_DEPLOYMENT_RUNBOOK.md` Section 5 after authorization. |
| **K3** | **CSP retains `'unsafe-inline'` for scripts/styles (`M10`)** | Required right now for Next.js inline hydration scripts and Tailwind styles; reduces XSS defense compared to nonce-based CSP. | Test Google OAuth + GA4 on staging first; adopt middleware nonce CSP in a future hardening pass. |
| **K4** | **OpenNext `handler.mjs` contains externalized `better-sqlite3` / `node:fs` fallback stubs** | `src/db/index.ts` retains lazy `createRequire("better-sqlite3")` for local dev (`importCoreDatasets` count = `0`). Production Workers short-circuit to `env.DB` (`getCloudflareContext()`) and ignore `JHQ_FORCE_SQLITE=1` in `NODE_ENV=production`, **but live `workerd` execution has not yet been tested.** | Verify every route live on staging Worker before production release. |
| **K5** | **OpenNext build ran on Windows** | OpenNext warns Windows builds may exhibit edge-case runtime issues compared to WSL/Linux. | Build final staging/production release artifact on WSL or Linux CI (`.github/workflows/web-ci.yml`). |

---

## 2. Product & Content Limitations

| # | Limitation | Impact | Planned Resolution |
|---|---|---|---|
| **K6** | **RU-only verified historical corpus** | Daily Quest stores `en`/`he` language preferences and displays explicit fallback notice (`RU` delivered). | Ingest & human-verify EN/HE translations before claiming multilingual daily packages. |
| **K7** | **11 of 14 Daily Quest formats are standalone-only (`M1`)** | Only `quiz`, `blitz`, and `detective` have server-graded Daily Quest adapters. Remaining 11 link to standalone pages without silent substitution. | Add real adapters per format when verified pools & server grading exist. |
| **K8** | **External notifications permanently disabled (`autoSendEnabled: false`)** | Notification drafts & status transitions (`awaiting_approval`, `approved_manual_only`, `cancelled`) work, but no email/Telegram/push is sent automatically. | Integrate approved delivery provider + unsubscribe/consent audit in a future release. |
| **K9** | **Automated daily rollup cron not configured** | `wrangler.jsonc` has no `triggers.crons`; rollups rebuild via admin trigger. | Add scheduled Worker cron after staging D1 quota measurement. |
| **K10** | **Leading-wildcard `LIKE '%term%'` for `preferredTopics` (`M1`)** | `EXPLAIN QUERY PLAN` shows `SCAN r | SEARCH p` (primary key join on `persons`). Safe at ~12k riddles, may increase D1 rows read if catalog scales 10×. | Consider FTS5 index or normalized topic tag join table if needed. |
| **K11** | **Secondary English labels remain in RU admin tables (`L4`)** | Headings, KPI cards, buttons, and empty states are localized; some table column headers/dropdown options still show English literals. | Cosmetic follow-up pass. |

---

## 3. Testing & Migration Limitations

| # | Limitation | Impact | Planned Resolution |
|---|---|---|---|
| **K12** | **`tests/platform.test.ts:14` blocked by `data/quizzes/quiz_night_klezmer.json`** | `quiz_night_klezmer.json` omits `tie_breaker`; `game-factory-e2e.test.ts` Test 3 explicitly asserts the Quiz Validator blocks it. | Decide whether to add `tie_breaker` to `quiz_night_klezmer.json` or update schema in a dedicated content PR. |
| **K13** | **Default `npm test` runs `tests/*.test.ts` without temp DB override** | `game-factory-e2e`, `game-factory-persistence`, and `word-puzzles` still read/write `web/var/jhq.test.db` if `JHQ_DB_PATH` is not passed. | Use `npm run test:pr-suite` for isolated runs; wrap legacy tests with temp DB setup in a future PR. |
| **K14** | **Migrations `0003`, `0006`, `0011` contain `ALTER TABLE ADD COLUMN` (`L7`)** | Raw manual re-execution outside `d1_migrations` throws `duplicate column name`. | Always execute via `wrangler d1 migrations apply`. |
| **K15** | **Residual `web/src/app/admin/[section]/page.tsx`** | Dead roadmap fallback route (all 16 nav items are `live`, so it returns `notFound()`). | Remove in a future cleanup PR once confirmed unlinked. |
| **K16** | **Staging/Production D1 schema state not yet upgraded** | Live remote D1 lacks `0001`–`0011` until explicitly approved and applied. | Follow `JHQ_STAGING_DEPLOYMENT_RUNBOOK.md`. |
