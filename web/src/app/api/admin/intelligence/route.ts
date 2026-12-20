import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getIntelligenceOverview } from "@/lib/users-intelligence-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "intelligence:view", {
    auditAction: "intelligence_read_denied",
    auditEntityType: "intelligence",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const data = await getIntelligenceOverview();
  return NextResponse.json(data);
}
