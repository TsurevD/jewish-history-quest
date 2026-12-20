import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  deriveRateLimitSubject,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { getRequestIdentity } from "@/lib/identity";
import {
  getOrCreateDailyPackageDetailed,
  openDailyPackage,
  submitDailyPackageAnswer,
} from "@/lib/personal-game-director";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await getRequestIdentity();
  if (!identity.user) {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  }
  const rlGet = checkRateLimit(
    RATE_LIMIT_POLICIES.dailyQuestToday,
    deriveRateLimitSubject(request, identity.user.id)
  );
  if (!rlGet.allowed) return rateLimitExceededResponse(rlGet);
  const url = new URL(request.url);
  const dayUtc = url.searchParams.get("day") ?? undefined;
  const forceGenerate = url.searchParams.get("preview") === "1";
  const safeDay = dayUtc && /^\d{4}-\d{2}-\d{2}$/.test(dayUtc) ? dayUtc : undefined;
  const outcome = await getOrCreateDailyPackageDetailed(identity.user.id, {
    dayUtc: safeDay,
    forceGenerate,
  });
  if (outcome.kind === "inactive") {
    return NextResponse.json({ package: null, reason: outcome.reason });
  }
  if (outcome.kind === "not_scheduled") {
    return NextResponse.json({
      package: null,
      reason: outcome.reason,
      schedule: outcome.schedule,
    });
  }
  return NextResponse.json({ package: outcome.package });
}

export async function POST(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason ?? "CSRF_REJECTED" }, { status: 403 });
  }

  const identity = await getRequestIdentity();
  if (!identity.user) {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  }
  const rlGet = checkRateLimit(
    RATE_LIMIT_POLICIES.dailyQuestToday,
    deriveRateLimitSubject(request, identity.user.id)
  );
  if (!rlGet.allowed) return rateLimitExceededResponse(rlGet);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });

  const action = body.action;
  try {
    if (action === "open") {
      const packageId = typeof body.packageId === "string" ? body.packageId : "";
      const pkg = await openDailyPackage(identity.user.id, packageId);
      return NextResponse.json({ package: pkg });
    }
    if (action === "answer") {
      const packageId = typeof body.packageId === "string" ? body.packageId : "";
      const taskId = typeof body.taskId === "string" ? body.taskId : "";
      const selectedIndex = Number(body.selectedIndex);
      const res = await submitDailyPackageAnswer(
        identity.user.id,
        packageId,
        taskId,
        selectedIndex
      );
      return NextResponse.json(res);
    }
    return NextResponse.json({ error: "INVALID_ACTION" }, { status: 400 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "DAILY_QUEST_ERROR";
    const status = code === "PACKAGE_NOT_FOUND" || code === "TASK_NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: code }, { status });
  }
}
