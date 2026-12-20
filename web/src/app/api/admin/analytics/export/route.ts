import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import { getAdminOverviewData } from "@/lib/admin-service";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "reports:export", {
    auditAction: "analytics_export_denied",
    auditEntityType: "analytics_export",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const overview = await getAdminOverviewData();
  await writeAuditLog({
    actor: auth.identity.user.username || auth.identity.user.email,
    actorUserId: auth.identity.user.id,
    action: "analytics_overview_exported",
    entityType: "analytics_export",
    entityId: "overview",
    summary: "Exported legacy admin analytics overview JSON",
  });
  return new NextResponse(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        exportedBy: auth.identity.user.email,
        analytics: overview.analytics,
        contentSummary: {
          personsByStatus: overview.content.personsByStatus,
          totalRiddles: overview.content.totalRiddles,
          totalQuests: overview.content.totalQuests,
          visualsByReadiness: overview.visuals.byReadiness,
        },
      },
      null,
      2
    ),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="jhq-analytics-export.json"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    }
  );
}
