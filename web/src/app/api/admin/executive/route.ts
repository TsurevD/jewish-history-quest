import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getExecutiveDashboardData } from "@/lib/executive-dashboard-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "dashboard:view", {
    auditAction: "executive_dashboard_read_denied",
    auditEntityType: "executive_dashboard",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const data = await getExecutiveDashboardData({
    range: sp.get("range"),
    from: sp.get("from"),
    to: sp.get("to"),
  });

  return NextResponse.json(data);
}
