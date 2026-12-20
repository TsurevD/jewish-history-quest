import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { shouldUseSecureCookie, verifySameOriginRequest } from "@/lib/admin-rbac";
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  deriveRateLimitSubject,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { recordConsentedVisit } from "@/lib/analytics-rollups";

const ANON_VISITOR_COOKIE = "jhq_anon";

const visitSchema = z.object({
  consent: z.boolean(),
});

/**
 * Privacy-safe, consent-gated first-party anonymous visit endpoint.
 * - Rejects cross-site requests (CSRF guard).
 * - Honors `DNT: 1` and explicit `consent !== true` with zero DB writes.
 * - Stores NO IP address, NO user-agent, NO email, NO browser fingerprint.
 * - Deduplicates to at most 1 row per anonymous visitor per UTC day.
 */
export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const rl = checkRateLimit(RATE_LIMIT_POLICIES.analyticsVisit, deriveRateLimitSubject(request));
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  if (request.headers.get("dnt") === "1") {
    return new NextResponse(null, { status: 204 });
  }

  const parsed = visitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.consent !== true) {
    return new NextResponse(null, { status: 204 });
  }

  const cookieStore = await cookies();
  let anonToken = cookieStore.get(ANON_VISITOR_COOKIE)?.value ?? "";
  let needsCookie = false;
  if (!/^[a-f0-9]{24,64}$/.test(anonToken)) {
    anonToken = crypto.randomBytes(16).toString("hex");
    needsCookie = true;
  }

  try {
    const result = await recordConsentedVisit({ anonToken });
    const res = NextResponse.json({ ok: true, counted: result.counted, dayUtc: result.dayUtc });
    if (needsCookie) {
      res.cookies.set(ANON_VISITOR_COOKIE, anonToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: shouldUseSecureCookie(request),
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch {
    // Never break user-facing browsing if rollup tables are not migrated yet.
    return new NextResponse(null, { status: 204 });
  }
}
