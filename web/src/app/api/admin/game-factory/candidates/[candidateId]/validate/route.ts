import { NextResponse } from "next/server";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { revalidateCandidate } from "@/lib/game-factory/repository";

export async function POST(
  req: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    requireSameOrigin: true,
    auditAction: "gf_validate_denied",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  try {
    const detail = await revalidateCandidate(candidateId, auth.identity.user.email);
    return NextResponse.json({ ok: true, detail });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    return NextResponse.json(
      { error: msg },
      { status: msg === "CANDIDATE_NOT_FOUND" ? 404 : 400 }
    );
  }
}
