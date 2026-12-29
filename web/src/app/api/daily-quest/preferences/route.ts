import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { getRequestIdentity } from "@/lib/identity";
import {
  getUserDailyQuestPreferences,
  saveUserDailyQuestPreferences,
} from "@/lib/daily-quest-prefs-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getRequestIdentity();
  if (!identity.user) {
    const { getDefaultDailyQuestPreferences } = await import("@/lib/daily-quest-prefs-service");
    return NextResponse.json({
      ...getDefaultDailyQuestPreferences("guest"),
      guest: true,
    });
  }
  const prefs = await getUserDailyQuestPreferences(identity.user.id);
  return NextResponse.json(prefs);
}

export async function PUT(request: Request) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason ?? "CSRF_REJECTED" }, { status: 403 });
  }

  const identity = await getRequestIdentity();
  if (!identity.user) {
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  try {
    const saved = await saveUserDailyQuestPreferences(identity.user.id, body);
    return NextResponse.json(saved);
  } catch (err) {
    const code = err instanceof Error ? err.message : "SAVE_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
