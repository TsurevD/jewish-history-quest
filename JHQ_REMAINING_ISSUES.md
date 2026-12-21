# JHQ — Remaining Issues & Blockers

**Date:** 2026-12-20  
Consolidated resolution/status for Section 6 checks and external blockers.

---

| # | Issue | Type | Current Status | Safe Resolution / Next Action |
|---|---|---|---|---|
| **1** | **Staging infrastructure not yet authorized** | External Blocker | **BLOCKED** | User confirms Gates 1–6 once (creates isolated `jewish-history-quest-staging-db`, `env.staging`, secrets, `0001`–`0011`, deploy, live tests). |
| **2** | **Cloudflare WAF global rate-limiting rules** | Security Blocker (prod) | **UNCONFIGURED** | `wrangler whoami` confirmed current OAuth token lacks WAF write scope (`zone: read` only). Apply the 4 proposed WAF rules manually in Cloudflare Dashboard (`JHQ_STAGING_DEPLOYMENT_RUNBOOK.md` §5). |
| **3** | **`platform.test.ts:14` / `quiz_night_klezmer.json` missing `tie_breaker`** | Known Legacy Mismatch | **INTENTIONALLY UNCHANGED** | Verified `game-factory-e2e.test.ts:187-210` **explicitly asserts** that the Quiz Validator blocks `quiz_night_klezmer.json` (`status === "failed"`, `blockingErrors.length > 10`) pending audio rights & schema completion. Do not blindly mutate it; handle in a dedicated content PR that updates both dataset and test contract. |
| **4** | **Legacy `/crossword` client-bundle answer exposure (`M9`)** | Deferred Architectural | **UNCHANGED BY DESIGN** | Requires separate authorization to enable `GF_SERVER_MODE_CROSSWORD` and migrate away from static `ClassicCrosswordGame.tsx`. |
| **5** | **RU-only verified historical corpus (EN/HE)** | Content Gap | **DISCLOSED IN UI/API** | Confirmed zero EN/HE riddle files exist in `data/`. Daily Quest stores preference and explicitly discloses `RU` fallback (`deliveryMeta.languageFallbackUsed`). |
| **6** | **CSP `'unsafe-inline'` & live OAuth/GA4 verification** | Runtime Hardening | **PENDING STAGING** | Current CSP has zero `*` in `script-src`; verify Google OAuth & GA4 live on staging before tightening with nonces. |
| **7** | **No `triggers.crons` for `analytics_daily_rollups`** | Ops Improvement | **DEFERRED** | Measure D1 read/write usage on staging first, then add scheduled Worker cron via separate config approval. |
| **8** | **OpenNext Windows warning & `better-sqlite3` externalized stubs** | Runtime Verification | **BUILD PASS / LIVE PENDING** | `handler.mjs` is `2.06 MB` gz (`importCoreDatasets count=0`). Confirm zero runtime errors on staging `workerd`, and consider building final prod artifact in WSL/Linux CI. |
| **9** | **Default `npm test` lacks temp DB isolation for 3 legacy files** | Test Hygiene | **DOCUMENTED** | Use `npm run test:pr-suite` (`50/50` isolated). Legacy `game-factory-e2e` and `game-factory-persistence` passed `10/10` when `JHQ_DB_PATH` points to `os.tmpdir()`. |
| **10** | **Leading-wildcard `LIKE '%term%'` topic search** | Perf Watch | **MONITOR** | Fine at ~12k riddles; consider FTS5 or topic tag table if catalog grows 10×. |
| **11** | **Secondary English labels in RU admin tables (`L4`)** | Polish | **LOW** | Headings/KPIs/buttons/empty states localized; table column headers can be translated in a cosmetic follow-up. |
| **12** | **Non-idempotent `ALTER TABLE` in `0003`/`0006`/`0011` (`L7`)** | Migration Safety | **DOCUMENTED** | Always run via `wrangler d1 migrations apply` (never manual SQL reruns). |
