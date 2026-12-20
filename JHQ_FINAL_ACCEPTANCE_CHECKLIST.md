# JHQ — Final Acceptance Checklist

**Date:** 2026-12-20  
Legend: `[x]` verified locally with automated/source evidence · `[ ]` requires live staging/production approval or execution.

---

## A. User Journeys

- [x] Registration & login (`scrypt` hashing, rate-limited, CSRF-protected)
- [x] Logout revokes session and clears cookie (`shouldUseSecureCookie(request)`)
- [x] Google OAuth callback checks verified email (live callback test pending staging `[ ]`)
- [x] My Daily Quest preference creation & persistence across all 6 frequencies (`daily`, `weekdays`, `weekends`, `3x_week`, `weekly`, `custom`)
- [x] Custom weekday picker (`0..6`) validated (`INVALID_CUSTOM_DAYS` when empty)
- [x] IANA timezone validation + DST-safe local day computation (`America/New_York`, `Asia/Jerusalem`)
- [x] Scheduled vs off-day handling + `?preview=1` outside schedule
- [x] Supported formats (`quiz`, `blitz`, `detective`) vs 11 standalone-only links (zero silent substitution)
- [x] RU/EN/HE language selection with honest `RU` fallback disclosure in UI & API `deliveryMeta`
- [x] SQL `preferredTopics`, epoch, category, difficulty, exclusion, and repeat filtering
- [x] Concurrent `Promise.all` answer submission atomicity (`daily_quest_answers`, single `daily_challenge_completed`)
- [x] Learning intelligence & streak integration without double-counting (`mode='daily_quest'`, `rubric_attempts` excluded)
- [x] Subscription lifecycle (`activate` → `pause` → `resume` → `cancel`)
- [x] Answer-key secrecy on server-graded games (`game_sessions`, `daily_quest`, `rubrics`, `wheel`, `game-factory`)
- [x] Legacy `/crossword` client-bundle exposure honestly documented (no false secrecy claim)
- [ ] Live mobile & desktop browser walkthrough on **staging** Worker (incl. CSP & OAuth console check)

---

## B. Admin Journeys & RBAC Matrix

- [x] All 8 roles enforced server-side (`super_admin`, `admin`, `content_admin`, `fact_checker`, `moderator`, `editor`, `host`, `player`)
- [x] `moderator`, `editor`, `fact_checker`, `host`, `player` cannot publish content (`403` + audit log)
- [x] Suspended accounts denied immediately (`403`)
- [x] Self-demotion / self-suspension blocked (`409`)
- [x] Executive Dashboard (12 KPIs, rollups, 92d cap, opt-in visitor separation)
- [x] Users Directory & Individual Profile (masked emails, explicit vs inferred prefs, trusted knowledge level)
- [x] Game Analytics (20-format catalog, server-graded rubrics, SQL `COUNT`/`SUM`)
- [x] Content Intelligence (canonical `'Подтверждено'` + `'published'` capacity calculator)
- [x] Crossword Studio (10 checks, deterministic CSP, diff, `verify_history` button, placeholder citation rejection, self-approval/self-verification blocked, `HUMAN_VERIFICATION_REQUIRED` publish gate)
- [x] Moderation queue renders reports, persons, GF candidates, visuals, and audio with real `submitDecision` actions
- [x] Fact Checking queue renders `unverifiedPersons` quick-select + primary-source verification ledger
- [x] Daily Challenge admin overview, demand vs capacity, exclusions (`aria-label`)
- [x] Notification drafts & status transitions (`awaiting_approval`, `approved_manual_only`, `cancelled`; auto-send OFF)
- [x] Reports & Exports (7 report types, CSV formula neutralization, UTF-8 BOM, `no-store`, `nosniff`, audit log on export & delete)
- [x] System Health (uncached ping, 37 expected tables dynamic check, zero secret exposure)
- [x] `/api/admin/backup` returns honest `executed: false`
- [x] `/api/admin/import` Workers-safe (`importCoreDatasets` excluded from OpenNext handler)
- [ ] Live staging browser click-through of all 16 admin sections

---

## C. Database, Build & Release Prerequisites

- [x] Migrations `0001`–`0011` verified on fresh disposable SQLite DB (`39` tables, `59` indexes, `0` FK errors)
- [x] Legacy data upgrade `0001..0005 → seed → 0006..0011` verified (`0` FK errors, rows preserved)
- [x] Zero `BEGIN`/`COMMIT`/`ROLLBACK` in any migration SQL
- [x] `tsc --noEmit` exit `0`
- [x] `next build` exit `0` (`41/41` pages)
- [x] `opennextjs-cloudflare build` exit `0` (`handler.mjs` `2.06 MB` gzipped, `3,546` assets)
- [x] 93 / 93 isolated tests passing across 22 / 23 files (`web/var/jhq.db` & `jhq.test.db` untouched)
- [x] All 5 final release documents created

---

## D. Mandatory External Approval Gates (ALL PENDING USER AUTHORIZATION)

- [ ] **Gate 1:** Approve logical Git commit sequence (`JHQ_GIT_RELEASE_PLAN.md`)
- [ ] **Gate 2:** Approve creating dedicated staging D1 (`jewish-history-quest-staging-db`)
- [ ] **Gate 3:** Approve adding `env.staging` to `web/wrangler.jsonc` with staging D1 UUID
- [ ] **Gate 4:** Approve provisioning staging Worker secrets (`JHQ_ADMIN_PASSWORD` ≥12 chars, optional OAuth)
- [ ] **Gate 5:** Approve applying migrations `0001`–`0011` to **staging D1 only**
- [ ] **Gate 6:** Approve deploying `jewish-history-quest-staging` Worker (`workers.dev`, `GF_SERVER_MODE_*=0`, `AI_ALLOW_PAID_INFERENCE=0`)
- [ ] **Gate 7:** Approve configuring Cloudflare WAF rate-limiting rules
- [ ] **Gate 8:** Separate **Production** authorization (Time Travel bookmark → `0001`–`0011` → prod deploy → smoke tests)
