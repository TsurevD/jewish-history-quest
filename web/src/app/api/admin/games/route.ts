import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getGameAnalyticsOverview } from "@/lib/game-analytics-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "games:analytics", {
    auditAction: "game_analytics_read_denied",
    auditEntityType: "game_analytics",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const data = await getGameAnalyticsOverview();
  return NextResponse.json(data);
}
