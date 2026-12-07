import { NextResponse } from "next/server";
import { getRequestIdentity } from "@/lib/identity";
import { getAdminOverviewData } from "@/lib/admin-service";

export async function GET() {
  const identity = await getRequestIdentity();
  if (!identity.user || !["admin", "editor"].includes(identity.user.role)) {
    return NextResponse.json({ error: "Требуются права администратора" }, { status: 403 });
  }

  const overview = getAdminOverviewData();
  return new NextResponse(
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        exportedBy: identity.user.email,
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
      },
    }
  );
}
