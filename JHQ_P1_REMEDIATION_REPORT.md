# Jewish History Quest (JHQ) — Phase 2 Remediation Report (P1: H2–H5, M3, M4)

**Date:** 2026-12-20  
**Scope:** Authorized local remediation of **`H2`**, **`H3`**, **`H4`**, **`H5`**, **`M3`**, and **`M4`**.  
**Out of Scope (untouched):** `M1`, `M2`, `M5`–`M10`, `L1`–`L7`, git commits/pushes/tags, staging D1 creation, production deployment, Batches 33–40, and unrelated user files.

> [!IMPORTANT]
> **Explicit safety confirmation:** Zero production Cloudflare D1 writes, zero remote migrations (`0001`–`0010`), zero Cloudflare resource creations, zero Workers/Pages deployments, zero secret changes, zero `GF_SERVER_MODE_*` flags enabled, zero `AI_ALLOW_PAID_INFERENCE` flags enabled, zero notification deliveries, and **zero git commits/pushes/resets** occurred. All tests ran strictly against fresh disposable databases under `os.tmpdir()` (`JHQ_DB_PATH` + `JHQ_FORCE_SQLITE=1` set before dynamic `import()`). Never touched `web/var/jhq.db` or `web/var/jhq.test.db`.

---

## 1. Findings & Root Causes Summary

| ID | Root Cause | Fix Status | Primary Files Changed |
|---|---|---|---|
| **H2** | [`personal-game-director.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/personal-game-director.ts) executed `LIMIT 2500` without `ORDER BY` or SQL era/category/difficulty filters + `LIMIT 2000` answered-history load, hiding 74–79% of prod content and inflating transfer/reads | **FIXED locally & verified** | `web/src/lib/personal-game-director.ts` |
| **H3** | [`api/admin/import/route.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/import/route.ts) imported `src/lib/importer.ts` (`node:fs` + `better-sqlite3` + `REPO_ROOT`), incompatible with Cloudflare Workers runtime | **FIXED locally & verified** *(commit mode safely gated OFF → `503`)* | `web/src/lib/d1-safe-import.ts`, `web/src/app/api/admin/import/route.ts` |
| **H4** | Zero rate limiting across authentication and public write/telemetry endpoints | **FIXED locally (isolate defense-in-depth) + Cloudflare WAF spec marked `UNCONFIGURED`** | `web/src/lib/rate-limit.ts`, 6 API routes |
| **H5** | Eight legacy mutating routes omitted `verifySameOriginRequest(request)` CSRF protection | **FIXED locally & verified** | 8 legacy route handlers |
| **M3** | [`api/admin/backup/route.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/backup/route.ts) returned misleading `"Recorded D1 Time Travel checkpoint"` without running any backup | **FIXED locally & verified** | `web/src/app/api/admin/backup/route.ts` |
| **M4** | Crossword Studio accepted 5-char placeholder citations, allowed authors to self-approve/self-verify, and allowed publishing without `human_verified_at` | **FIXED locally & verified** | `web/src/lib/crossword-studio-service.ts`, `web/src/app/api/admin/crossword-studio/[candidateId]/review/route.ts` |

---

## 2. H2 — Personal Game Director Query & Truncation Remediation

### Before vs After Behavior

| Metric | Before | After |
|---|---|---|
| Candidate SQL filters | `riddles.publication_status`, `persons.publication_status`, `persons.verification_status` only | Added SQL `IN` for `era` (≤6 params), `primary_category` (≤8 params), `difficulty BETWEEN d-1 AND d+1` (2 params), SQL `NOT EXISTS` for `daily_challenge_exclusions` (0 dynamic params), and SQL `NOT EXISTS` for `game_answers`/`game_sessions` repeat policy (1–2 params) |
| Bound parameters | 3 static params (no user filter pushdown) | **Max ≤ 18 bound params** (well below D1's 100-param per-statement ceiling) |
| Reachability past row 2,500 | **NO** — `LIMIT 2500` without `ORDER BY` silently dropped tail epochs/categories | **YES** — `COUNT(*)` + deterministic daily cursor `SHA-256(userId:dayUtc) % totalEligible` wrapping cleanly via `cursor = (cursor + batch.length) % totalEligible` |
| Rows transferred to JS per package | Up to **2,500** full riddle rows + **2,000** `game_answers` rows + 200 prior packages | Scalar `COUNT(*)` + bounded windows (`40..80` rows, max 6 windows) + bounded `LIMIT 100` missed boost + `LIMIT 120` prior packages |
| Empirical test (`3,100` eligible rows, tail epoch `XXI век` > row 2,600) | Would return `0` / false shortfall | Returned **10/10** tail items, `totalEligible: 498`, **`scannedRows <= 80`** (broad pool: `totalEligible: 3,098`, **`scannedRows <= 80`**) |

### `EXPLAIN QUERY PLAN` Evidence (disposable SQLite w/ migrations `0001`–`0010`)
Verified via `scratch/h2_eqp.cjs`:
- `daily_challenge_exclusions` subquery: `SEARCH e USING INDEX uq_dq_excl_entity (entity_type=? AND entity_id=?)`
- `game_answers` subquery: `SEARCH ga USING INDEX idx_game_answers_qid (question_id=?)`
- `game_sessions` join: `SEARCH gs USING INDEX sqlite_autoindex_game_sessions_1 (id=?)`
- `persons` join: `SEARCH p USING INDEX sqlite_autoindex_persons_1 (id=?)`
- **Honest D1 read-cost caveat:** On SQLite/D1, the `COUNT(*)` query still evaluates rows matching the base table filter (using `idx_riddles_pub_status` / `idx_persons_ver_pub` on production schemas where those legacy indexes exist; our minimal scratch DDL omitted legacy `idx_riddles_pub_status` so SQLite reported `SCAN r`). Thus **JS transfer and tail truncation are provably eliminated**, while exact D1 billed row reads on `COUNT(*)` must be measured on staging D1 before making hard quota guarantees.

*Also preserved:* `UNIQUE(user_id, day_utc)` + `onConflictDoNothing()`, concurrent double-call idempotency (verified via `Promise.all`), strict `Подтверждено` filter, active exclusions, package snapshots, and answer-key secrecy (`SECRET_C` / `SECRET_EXPL` absent from public output).

---

## 3. H3 — Cloudflare Workers Import Compatibility

- Removed the `import { importCoreDatasets } from "@/lib/importer"` dependency from [`web/src/app/api/admin/import/route.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/import/route.ts). Local CLI scripts (`web/scripts/seed.ts`) retain `importer.ts` unchanged.
- Created pure Workers-safe [`web/src/lib/d1-safe-import.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/d1-safe-import.ts) (Zod schemas, `MAX_IMPORT_BYTES = 512 KiB`, `MAX_IMPORT_CHUNK_ROWS = 50`, duplicate ID checks, `correctOptionIndex` bounds check, recursive prototype-pollution key rejection `__proto__`/`constructor`/`prototype`, forced `publicationStatus: "draft"`).
- **All-or-nothing validation:** `mode: "dry_run"` (default) validates without DB writes; any error returns HTTP `422` with zero writes. `mode: "commit"` returns HTTP `503 HTTP_IMPORT_COMMIT_DISABLED` with Wrangler D1 CLI instructions (`export-d1-sql.ts` → staging clone check → `wrangler d1 execute`), avoiding unsafe HTTP bulk writes.
- **Static dependency graph evidence (`scratch/dep_check_import.cjs`):** 7 reachable local modules (`import/route.ts`, `admin-rbac.ts`, `db/index.ts`, `db/schema.ts`, `identity.ts`, `d1-safe-import.ts`, `daily-quest-constants.ts`). Zero imports of `node:fs`, `better-sqlite3`, or `lib/importer` in `import/route.ts` or `d1-safe-import.ts`. *(Shared `web/src/db/index.ts` retains its pre-existing lazy `createRequire` fallback inside local-only `getSqlite()` — NOT executed on Cloudflare D1; Workers runtime compatibility must still be confirmed via `opennextjs-cloudflare build` + staging deploy.)*

---

## 4. H4 — Layered Rate Limiting Design & Status

Implemented [`web/src/lib/rate-limit.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/rate-limit.ts):
- Bounded per-isolate fixed-window map (`MAX_BUCKETS = 2048` with expired eviction — never leaks memory).
- Subject derivation uses `userId` (authenticated) or SHA-256 hash of Cloudflare edge-injected **`cf-connecting-ip`** (ignores spoofable `X-Forwarded-For` / custom headers; zero raw IPs stored).
- Fails open safely on unexpected errors; returns HTTP `429` with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Scope: isolate_best_effort`.

| Endpoint | Policy Key | Limit / Window | Subject | Status |
|---|---|---|---|---|
| `POST /api/auth/login` | `authLogin` | 10 / 5 min | Hashed `cf-connecting-ip` | Isolate active; **WAF UNCONFIGURED** |
| `POST /api/auth/register` | `authRegister` | 5 / 15 min | Hashed `cf-connecting-ip` | Isolate active; **WAF UNCONFIGURED** |
| `POST /api/content/report` | `contentReport` | 10 / 10 min | `userId` or hashed IP | Isolate active; **WAF UNCONFIGURED** |
| `POST /api/analytics/visit` | `analyticsVisit` | 20 / 1 min | Hashed `cf-connecting-ip` | Isolate active; **WAF UNCONFIGURED** |
| `POST /api/analytics/game-event` | `analyticsGameEvent` | 60 / 1 min | Hashed `cf-connecting-ip` | Isolate active; **WAF UNCONFIGURED** |
| `GET/POST /api/daily-quest/today` | `dailyQuestToday` | 30 / 1 min | Authenticated `userId` | Isolate active; **WAF UNCONFIGURED** |

### Required External Cloudflare WAF Rate Limiting Proposal (`UNCONFIGURED` — zero remote resources created)
- Rule 1 (Auth brute-force): `POST /api/auth/login` & `/api/auth/register` → 10 req / 1 min per IP → Managed Challenge / Block 10 min.
- Rule 2 (Public reports/telemetry): `POST /api/content/report`, `/api/analytics/*` → 30 req / 1 min per IP → Block 5 min.
- Rule 3 (Legacy game writes): `POST /api/game/sessions*`, `/api/quiz-night/rooms/*/join`, `/api/wheel*` → 60 req / 1 min per IP. *(Note: these legacy routes now have CSRF; global WAF rate limiting remains needed across multi-isolate edge traffic.)*

---

## 5. H5 — Legacy Route CSRF Verification (8 / 8 Routes)

Applied existing [`verifySameOriginRequest(request)`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/admin-rbac.ts#L510-L544) strictly to mutating handlers (read-only `GET` untouched; PR 1–9 CSRF policy unchanged):

| Route | Mutating Method(s) | Auth / Guest Context | `GET` Untouched | CSRF Guard |
|---|---|---|---|---|
| `/api/game/sessions` | `POST` | User or guest cookie | N/A | `verifySameOriginRequest` (`403`) |
| `/api/game/sessions/[id]/answer` | `POST` | User or guest cookie | N/A | `verifySameOriginRequest` (`403`) |
| `/api/quiz-night/rooms` | `POST` | Host (`admin`/`editor`) | N/A | `verifySameOriginRequest` (`403`) |
| `/api/quiz-night/rooms/[code]` | `PATCH` | Host cookie or user | `GET` untouched | `verifySameOriginRequest` (`403`) |
| `/api/quiz-night/rooms/[code]/join` | `POST` | Anonymous team join | N/A | `verifySameOriginRequest` (`403`) |
| `/api/quiz-night/rooms/[code]/submit` | `POST` | Team cookie | N/A | `verifySameOriginRequest` (`403`) |
| `/api/wheel` | `POST` | User or guest cookie | N/A | `verifySameOriginRequest` (`403`) |
| `/api/wheel/[id]` | `POST` | User or guest cookie | `GET` untouched | `verifySameOriginRequest` (`403`) |

*Verified behaviors in `tests/p1-remediation.test.ts`:* same-origin (`200`/ok), cross-origin (`403`), `Origin: null` (`403`), malformed `Origin` (`403`), `Sec-Fetch-Site: cross-site` (`403`). Requests omitting `Origin` without `cross-site` continue to follow the unchanged PR 1 `verifySameOriginRequest` rule (`SameSite=Lax` defense).

---

## 6. M3 — Honest Backup Endpoint

[`web/src/app/api/admin/backup/route.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/backup/route.ts) no longer claims a checkpoint was recorded. It enforces `system:backup` RBAC + CSRF, logs `backup_instructions_requested` (not `backup`), returns `Cache-Control: no-store`, and clearly reports `executed: false`, `verifiedBackupCreated: false`, `status: "manual_operator_required"`, plus exact operator commands (`wrangler d1 time-travel info`, `restore`, `export`). Zero secrets or raw errors exposed.

---

## 7. M4 — Crossword Studio Governance & Separation of Duties

Updated [`web/src/lib/crossword-studio-service.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/lib/crossword-studio-service.ts) and [`web/src/app/api/admin/crossword-studio/[candidateId]/review/route.ts`](file:///c:/Users/tsure/Desktop/My%20projects/%D0%95%D0%B2%D1%80%D0%B5%D0%B8%20%D0%BA%D0%B2%D0%B5%D1%81%D1%82/web/src/app/api/admin/crossword-studio/%5BcandidateId%5D/review/route.ts):

1. **Placeholder citation rejection (`isValidHistoricalCitation`):** Blocks `test`, `todo`, `tbd`, `n/a`, `none`, `dummy`, `placeholder`, `abcde`, `12345`, `source`, `citation`, repeated single chars, `< 12` chars (unless paired with `JCWC-XXXX`/`TERM-*`), and single-token non-URL strings.
2. **Author provenance tracking:** `saveCrosswordDraft` records `author_actor` + `author_user_id` and resets `human_verified_at: null` on every new version (any edit invalidates prior fact-check approval).
3. **No self-approval:** `action: "approve"` (`game_factory:review`) rejects author (`SELF_APPROVAL_FORBIDDEN` → HTTP `403`).
4. **Independent `fact_checker` step (`action: "verify_history"`):** Requires `factcheck:verify` permission, blocks author (`SELF_VERIFICATION_FORBIDDEN` → HTTP `403`), requires ≥1 valid non-placeholder citation, records `human_verified_at`, `human_verified_by`, `human_verified_by_user_id`, leaves `publication_status` untouched.
5. **Strict publish gate (`action: "publish"`):** Requires `game_factory:publish` AND `human_verified_at !== null` (`HUMAN_VERIFICATION_REQUIRED` → HTTP `403`) AND `verifier !== author` AND valid non-placeholder sources AND passing technical grid validation. AI confidence never grants verification.

---

## 8. Tests Executed & Isolation Proof

All executed suites create fresh `os.tmpdir()` directories and set `JHQ_DB_PATH` + `JHQ_FORCE_SQLITE=1` **before** dynamic `await import("../src/db")`. Zero writes to `web/var/jhq.db`, `web/var/jhq.test.db`, or D1.

| Check | Result |
|---|---|
| `node node_modules/typescript/bin/tsc --noEmit` | **`TSC_EXIT=0` (0 errors)** |
| `tests/p1-remediation.test.ts` (`H2`, `H3`, `H4`, `H5`, `M3`, `M4`) | **6 / 6 PASSED** (1.81s) |
| `tests/crossword-studio.test.ts` | **4 / 4 PASSED** |
| `tests/moderation-factcheck.test.ts` | **3 / 3 PASSED** |
| `tests/daily-quest-prefs.test.ts` (incl. `H1` + `0010`) | **3 / 3 PASSED** |
| `tests/personal-game-director.test.ts` *(caught & fixed cursor wrap bug!)* | **1 / 1 PASSED** |
| `tests/admin-subscriptions.test.ts` | **1 / 1 PASSED** |
| `tests/reports-system-health.test.ts` | **3 / 3 PASSED** |
| **Combined isolated suite** | **21 / 21 PASSED (`0 failed`)** |

*Not executed:* Non-isolated legacy tests (`admin-rbac`, `executive-dashboard`, `users-intelligence`, `game-analytics`, `content-intelligence`, `game-factory-e2e`, `game-factory-persistence`, `platform`) and `opennextjs-cloudflare build` (note: local Node tests do NOT prove full Cloudflare Workers runtime compatibility; verify via `opennextjs-cloudflare build` on staging).

---

## 9. Remaining Blockers & Production Prerequisites

- **External Cloudflare setup (`UNCONFIGURED`):** Staging D1 database (`jewish-history-quest-staging-db`), staging secrets, and Cloudflare WAF Rate Limiting Rules (Section 4).
- **Git release baseline (`H6`):** Changes remain intentionally uncommitted pending user authorization.
- **P2 / P3 items (explicitly deferred):** `M1` (format/language/schedule parity in Daily Quest), `M2` (Daily Quest → `game_answers` integration), `M5` (atomic Daily Quest answers), `M6` (PR 7/8C UI queue parity), `M7` (isolate legacy tests + fix `quiz_night_*.json`), `M8` (`EVENT_ALIAS_MAP`), `M9` (legacy static crossword), `M10` (CSP header + synchronizer CSRF token), `L1`–`L7`.
- **Note on `M4` UI:** Backend `verify_history` action is fully implemented and enforced; adding a dedicated `verify_history` button in `AdminCrosswordStudioClient.tsx` can follow in P2 UI parity (`M6`) if desired.

## 10. Safety Confirmation

Zero production Cloudflare D1 writes, zero remote migrations, zero Cloudflare resource creations, zero Workers/Pages deployments, zero secret modifications, zero `GF_SERVER_MODE_*` or `AI_ALLOW_PAID_INFERENCE` enablements, zero notification sends, zero git commits/pushes/merges/resets, and zero edits to Batches 33–40 or unrelated files occurred.
