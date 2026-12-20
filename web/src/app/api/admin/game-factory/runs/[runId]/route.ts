import { NextResponse } from "next/server";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { getRunDetail } from "@/lib/game-factory/repository";

export async function GET(
  req: Request,
  context: { params: Promise<{ runId: string }> }
) {
  const { runId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    auditAction: "gf_run_read_denied",
    auditEntityId: runId,
  });
  if (!auth.ok) return auth.response;

  const detail = await getRunDetail(runId);
  if (!detail) {
    return NextResponse.json({ error: "Run не найден" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
