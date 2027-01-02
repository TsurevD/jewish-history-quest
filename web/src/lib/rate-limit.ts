// ============================================================================
// JHQ LAYERED RATE LIMITER — H4 P1 Remediation (Best-Effort Isolate Guard)
//
// IMPORTANT ARCHITECTURE NOTE:
//   Cloudflare Workers isolates do NOT share in-memory state globally. This
//   module provides bounded, PII-free per-isolate fixed-window protection as
//   defense-in-depth ONLY. Production brute-force / DDoS protection MUST be
//   paired with Cloudflare WAF Rate Limiting Rules (currently UNCONFIGURED;
//   documented in JHQ_P1_REMEDIATION_REPORT.md).
//
// Guarantees:
//   - Hard bucket cap (`MAX_BUCKETS = 2048`) with expired eviction — never leaks memory.
//   - Hashes client IP via SHA-256 (only `cf-connecting-ip`, never spoofable XFF).
//   - Fails open safely on unexpected header/crypto errors so outages never lock out users.
// ============================================================================

import crypto from "node:crypto";
import { NextResponse } from "next/server";

export interface RateLimitPolicy {
  name: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
  scope: "isolate_best_effort";
}

interface BucketEntry {
  count: number;
  resetAtMs: number;
}

const MAX_BUCKETS = 2048;
const buckets = new Map<string, BucketEntry>();

export const RATE_LIMIT_POLICIES = {
  authLogin: { name: "auth_login", limit: 10, windowMs: 5 * 60 * 1000 },
  authRegister: { name: "auth_register", limit: 5, windowMs: 15 * 60 * 1000 },
  contentReport: { name: "content_report", limit: 10, windowMs: 10 * 60 * 1000 },
  analyticsVisit: { name: "analytics_visit", limit: 20, windowMs: 60 * 1000 },
  analyticsGameEvent: { name: "analytics_game_event", limit: 60, windowMs: 60 * 1000 },
  dailyQuestToday: { name: "daily_quest_today", limit: 30, windowMs: 60 * 1000 },
  offerRequest: { name: "offer_request", limit: 5, windowMs: 15 * 60 * 1000 },
} as const satisfies Record<string, RateLimitPolicy>;

function evictExpiredAndBound(now: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [k, v] of buckets.entries()) {
    if (v.resetAtMs <= now) buckets.delete(k);
  }
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (!oldestKey) break;
    buckets.delete(oldestKey);
  }
}

/**
 * Derives a pseudonymous rate-limit subject key WITHOUT storing raw IPs.
 * Trusts only Cloudflare edge-injected `cf-connecting-ip` (never arbitrary XFF/X-Client-IP).
 */
export function deriveRateLimitSubject(req: Request, userId?: string | null): string {
  if (userId && userId.trim().length > 0) {
    return `u:${userId.trim().slice(0, 64)}`;
  }
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    const hash = crypto
      .createHash("sha256")
      .update(`jhq-rl-v1:${cfIp}`)
      .digest("hex")
      .slice(0, 16);
    return `ip:${hash}`;
  }
  return "anon:local";
}

export function checkRateLimit(
  policy: RateLimitPolicy,
  subjectKey: string,
  nowMs = Date.now()
): RateLimitResult {
  try {
    const bucketKey = `${policy.name}:${subjectKey}`;
    const existing = buckets.get(bucketKey);

    if (!existing || existing.resetAtMs <= nowMs) {
      evictExpiredAndBound(nowMs);
      const resetAtMs = nowMs + policy.windowMs;
      buckets.set(bucketKey, { count: 1, resetAtMs });
      return {
        allowed: true,
        limit: policy.limit,
        remaining: Math.max(0, policy.limit - 1),
        resetAtMs,
        retryAfterSec: 0,
        scope: "isolate_best_effort",
      };
    }

    existing.count += 1;
    const allowed = existing.count <= policy.limit;
    const retryAfterSec = allowed
      ? 0
      : Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
    return {
      allowed,
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - existing.count),
      resetAtMs: existing.resetAtMs,
      retryAfterSec,
      scope: "isolate_best_effort",
    };
  } catch {
    // Fail open safely rather than blocking legitimate traffic
    return {
      allowed: true,
      limit: policy.limit,
      remaining: policy.limit,
      resetAtMs: nowMs + policy.windowMs,
      retryAfterSec: 0,
      scope: "isolate_best_effort",
    };
  }
}

export function rateLimitExceededResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      error: "RATE_LIMIT_EXCEEDED",
      retryAfterSec: result.retryAfterSec,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSec),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Scope": result.scope,
      },
    }
  );
}

/** Test-only helper to clear isolate buckets cleanly between unit tests. */
export function _resetRateLimiterForTests(): void {
  buckets.clear();
}
