import { NextResponse } from "next/server";
import { getGameFactoryQualityMetrics } from "@/lib/game-factory/analytics";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";

export async function GET(req: Request) {
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    auditAction: "gf_metrics_read_denied",
    auditEntityId: "metrics",
  });
  if (!auth.ok) return auth.response;

  const limitRaw = Number(new URL(req.url).searchParams.get("limit") ?? "5000");
  const data = await getGameFactoryQualityMetrics(
    Number.isFinite(limitRaw) ? limitRaw : 5000
  );
  return NextResponse.json(data);
}
