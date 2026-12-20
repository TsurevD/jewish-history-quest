import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { revalidateCrosswordCandidate } from "@/lib/crossword-studio-service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireAdminPermission(request, "crossword:edit", {
    requireSameOrigin: true,
    auditAction: "crossword_studio_validate_denied",
    auditEntityType: "game_candidate",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  try {
    const result = await revalidateCrosswordCandidate(
      candidateId,
      auth.identity.user.username || auth.identity.user.email,
      auth.identity.user.id
    );
    return NextResponse.json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : "VALIDATION_ERROR";
    const status = code === "CANDIDATE_NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ error: code }, { status });
  }
}
