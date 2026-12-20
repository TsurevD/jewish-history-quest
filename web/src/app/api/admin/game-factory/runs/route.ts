import { NextResponse } from "next/server";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { listFactoryOverview, listRuns } from "@/lib/game-factory/repository";

export async function GET(req: Request) {
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    auditAction: "gf_runs_read_denied",
    auditEntityId: "runs",
  });
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  if (url.searchParams.has("limit") || url.searchParams.has("offset") || url.searchParams.has("format") || url.searchParams.has("status")) {
    const limit = Number(url.searchParams.get("limit") ?? "30");
    const offset = Number(url.searchParams.get("offset") ?? "0");
    const data = await listRuns({
      format: url.searchParams.get("format") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      limit: Number.isFinite(limit) ? limit : 30,
      offset: Number.isFinite(offset) ? offset : 0,
    });
    return NextResponse.json(data);
  }

  const overview = await listFactoryOverview();
  return NextResponse.json(overview);
}
