import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { compareCrosswordVersions } from "@/lib/crossword-studio-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "crossword:edit", {
    auditAction: "crossword_studio_compare_denied",
    auditEntityType: "crossword_studio",
    auditEntityId: "compare",
  });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const a = url.searchParams.get("a")?.trim() ?? "";
  const b = url.searchParams.get("b")?.trim() ?? "";
  if (!a || !b) {
    return NextResponse.json({ error: "MISSING_CANDIDATE_IDS" }, { status: 400 });
  }

  try {
    const diff = await compareCrosswordVersions(a, b);
    return NextResponse.json(diff);
  } catch (err) {
    const code = err instanceof Error ? err.message : "COMPARE_ERROR";
    return NextResponse.json({ error: code }, { status: code === "CANDIDATE_NOT_FOUND" ? 404 : 400 });
  }
}
