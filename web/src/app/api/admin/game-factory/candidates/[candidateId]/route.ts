import { NextResponse } from "next/server";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { getCandidateDetail } from "@/lib/game-factory/repository";

export async function GET(
  req: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    auditAction: "gf_candidate_read_denied",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  // Defaults strictly to false; explicit opt-in is logged to content_audit_logs.
  const includeAnswerKey = new URL(req.url).searchParams.get("includeAnswerKey") === "1";
  const detail = await getCandidateDetail(candidateId, {
    includeAnswerKey,
    actor: auth.identity.user.email,
  });
  if (!detail) {
    return NextResponse.json({ error: "Кандидат не найден" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
