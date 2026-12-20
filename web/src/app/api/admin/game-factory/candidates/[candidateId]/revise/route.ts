import { NextResponse } from "next/server";
import { z } from "zod";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { transitionCandidateStatus } from "@/lib/game-factory/repository";

const reviseSchema = z.object({
  note: z.string().trim().min(3).max(500),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    requireSameOrigin: true,
    auditAction: "gf_revise_denied",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  const parsed = reviseSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Укажите замечания для доработки (3–500 символов)" },
      { status: 400 }
    );
  }

  try {
    const detail = await transitionCandidateStatus(
      candidateId,
      "revise",
      auth.identity.user.email,
      parsed.data.note
    );
    return NextResponse.json({
      ok: true,
      candidateId,
      editorialStatus: "needs_revision",
      detail,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    return NextResponse.json(
      { error: msg },
      { status: msg === "CANDIDATE_NOT_FOUND" ? 404 : 400 }
    );
  }
}
