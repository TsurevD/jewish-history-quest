import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  deriveRateLimitSubject,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { getRequestIdentity } from "@/lib/identity";
import { submitContentReport, type ReportReason } from "@/lib/moderation-factcheck-service";

export const dynamic = "force-dynamic";

const ALLOWED_REASONS = new Set<ReportReason>([
  "factual_error",
  "typo",
  "translation",
  "broken_media",
  "inappropriate",
  "duplicate",
  "other",
]);

export async function POST(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason ?? "CSRF_REJECTED" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const reasonRaw = typeof body.reason === "string" ? body.reason : "other";
  const reason: ReportReason = ALLOWED_REASONS.has(reasonRaw as ReportReason)
    ? (reasonRaw as ReportReason)
    : "other";

  const identity = await getRequestIdentity();
  const rl = checkRateLimit(
    RATE_LIMIT_POLICIES.contentReport,
    deriveRateLimitSubject(request, identity.user?.id ?? null)
  );
  if (!rl.allowed) return rateLimitExceededResponse(rl);
  try {
    const result = await submitContentReport({
      entityType: typeof body.entityType === "string" ? body.entityType : "",
      entityId: typeof body.entityId === "string" ? body.entityId : "",
      reason,
      message: typeof body.message === "string" ? body.message : "",
      reporterUserId: identity.user?.id ?? null,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "REPORT_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
