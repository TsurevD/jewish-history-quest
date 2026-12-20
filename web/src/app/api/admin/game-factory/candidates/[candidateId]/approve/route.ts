import { NextResponse } from "next/server";
import { z } from "zod";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { transitionCandidateStatus } from "@/lib/game-factory/repository";

const approveSchema = z.object({
  note: z.string().max(500).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    requireSameOrigin: true,
    auditAction: "gf_approve_denied",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  const rawBody = await req.json().catch(() => ({}));
  const parsed = approveSchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid approve payload" }, { status: 400 });
  }

  try {
    const detail = await transitionCandidateStatus(
      candidateId,
      "approve",
      auth.identity.user.email,
      parsed.data.note
    );
    return NextResponse.json({
      ok: true,
      candidateId,
      editorialStatus: "approved",
      detail,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    const status =
      msg === "CANDIDATE_NOT_FOUND"
        ? 404
        : msg.includes("VALIDATION_REQUIRED") || msg === "CANNOT_APPROVE_REJECTED_DIRECTLY"
          ? 409
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
