# JHQ — Production Readiness Assessment

**Date:** 2026-12-20  
**Decision:** **NOT READY** (Production untouched; staging gate pending)

---

## Mandatory Criteria Before Production Approval

| Criterion | Current State | Required for Production |
|---|---|---|
| Local code, RBAC, CSRF, CSP, atomic answers | **READY** | Verified (93/93 isolated tests, 12 commits) |
| OpenNext Workers bundle | **BUILD READY** (`2.06 MB` gz) | Must run live on staging `workerd` + D1 first |
| Dedicated staging D1 + live smoke tests | **PENDING** | Execute Gates 1–6 and verify zero log errors |
| Production D1 Time Travel bookmark | **PENDING** | Capture `wrangler d1 time-travel info` before any prod migration |
| Production `JHQ_ADMIN_PASSWORD` (≥12 chars) | **UNVERIFIED** | Confirm strong secret set in prod Worker |
| Cloudflare WAF edge rate-limiting rules | **UNCONFIGURED** | Add rules manually in Cloudflare Dashboard (current OAuth token has `zone: read` only) |
| Google OAuth & GA4 under live CSP | **PENDING** | Verify zero console CSP violations on staging |
| `GF_SERVER_MODE_*`, `AI_ALLOW_PAID_INFERENCE`, auto-send | **OFF** | Keep OFF on initial production launch |
| Prod migrations `0001`–`0011` | **NOT APPLIED** | Apply strictly via `wrangler d1 migrations apply` after separate explicit prod approval |
| Rollback plan | **DOCUMENTED** | Worker `wrangler rollback` + D1 Time Travel restore (see `JHQ_STAGING_DEPLOYMENT_RUNBOOK.md`) |

Production D1 (`jewish-history-quest-db` / `34b6d489-ea5e-422c-aa71-9a6d5bc285b4`) and `jewishquiz.gtags.link` have **NOT** been modified in any way.
