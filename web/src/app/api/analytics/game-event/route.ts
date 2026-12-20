import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  deriveRateLimitSubject,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { trackEvent } from "@/lib/analytics";
import { getRequestIdentity } from "@/lib/identity";

const ALLOWED_STATIC_FORMATS = new Set([
  "crossword",
  "cryptic_crossword",
  "word_search",
  "rebus",
  "investigation",
  "satire",
  "truth_or_satire",
  "visual_mysteries",
  "photo_quiz",
  "klezmer_quiz",
  "true_false",
  "rubric_quiz",
]);

const eventSchema = z.object({
  eventName: z.enum(["game_started", "game_completed", "game_abandoned"]),
  format: z.string().min(2).max(40),
  packId: z.string().max(80).optional(),
  durationMs: z.number().int().min(0).max(4 * 60 * 60 * 1000).optional(),
});

/**
 * Lightweight, allowlisted server-side telemetry endpoint for legacy static
 * puzzle formats (keeps existing client games unchanged while closing PR 0 blind spots).
 * Never accepts answer keys, scores, or arbitrary metadata.
 */
export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  const rl = checkRateLimit(RATE_LIMIT_POLICIES.analyticsGameEvent, deriveRateLimitSubject(request));
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  const parsed = eventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !ALLOWED_STATIC_FORMATS.has(parsed.data.format)) {
    return NextResponse.json({ error: "Invalid static game telemetry payload" }, { status: 400 });
  }

  const identity = await getRequestIdentity();
  await trackEvent({
    eventName: parsed.data.eventName,
    userId: identity.user?.id ?? null,
    guestToken: identity.guestToken,
    mode: parsed.data.format,
    metadata: {
      source: "static_telemetry",
      packId: parsed.data.packId ?? null,
      durationMs: parsed.data.durationMs ?? null,
    },
  });

  return NextResponse.json({ ok: true });
}
