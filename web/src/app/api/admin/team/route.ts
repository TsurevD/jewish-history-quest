import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getTeamOverviewData } from "@/lib/admin-foundation-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, ["team:manage", "users:view"], {
    auditAction: "team_read_denied",
    auditEntityType: "team",
    auditEntityId: "directory",
  });
  if (!auth.ok) return auth.response;

  const data = await getTeamOverviewData();
  return NextResponse.json(data);
}
