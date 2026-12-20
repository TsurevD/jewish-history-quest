import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getContentIntelligenceOverview } from "@/lib/content-intelligence-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "content:view", {
    auditAction: "content_intelligence_read_denied",
    auditEntityType: "content_intelligence",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const userId = new URL(request.url).searchParams.get("userId") ?? undefined;
  const data = await getContentIntelligenceOverview({ userId });
  return NextResponse.json(data);
}
