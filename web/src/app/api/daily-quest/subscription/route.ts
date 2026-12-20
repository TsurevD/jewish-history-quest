import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { getRequestIdentity } from "@/lib/identity";
import { transitionDailyQuestSubscription } from "@/lib/daily-quest-prefs-service";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = new Set(["activate", "pause", "resume", "cancel"]);

export async function POST(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason ?? "CSRF_REJECTED" }, { status: 403 });
  }

  const identity = await getRequestIdentity();
  if (!identity.user) {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "";
  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json({ error: "INVALID_ACTION" }, { status: 400 });
  }

  try {
    const updated = await transitionDailyQuestSubscription(
      identity.user.id,
      action as "activate" | "pause" | "resume" | "cancel"
    );
    return NextResponse.json(updated);
  } catch (err) {
    const code = err instanceof Error ? err.message : "SUBSCRIPTION_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
