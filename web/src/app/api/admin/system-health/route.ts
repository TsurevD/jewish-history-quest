import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getSystemHealthOverview } from "@/lib/reports-system-health-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "system:health", {
    auditAction: "system_health_read_denied",
    auditEntityType: "system_health",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const data = await getSystemHealthOverview();
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
