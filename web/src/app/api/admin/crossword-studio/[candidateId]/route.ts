import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getCrosswordStudioCandidate } from "@/lib/crossword-studio-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireAdminPermission(request, "crossword:edit", {
    auditAction: "crossword_studio_candidate_read_denied",
    auditEntityType: "game_candidate",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  const includeAnswers = new URL(request.url).searchParams.get("answers") !== "0";
  const detail = await getCrosswordStudioCandidate(candidateId, {
    includeAnswerKey: includeAnswers,
    actor: auth.identity.user.username || auth.identity.user.email,
    actorUserId: auth.identity.user.id,
  });
  if (!detail) {
    return NextResponse.json({ error: "CANDIDATE_NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
