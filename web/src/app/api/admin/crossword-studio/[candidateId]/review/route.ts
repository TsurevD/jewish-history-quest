import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { reviewCrosswordCandidate } from "@/lib/crossword-studio-service";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = new Set([
  "approve",
  "reject",
  "revise",
  "verify_history",
  "publish",
]);

const FORBIDDEN_ERROR_CODES = new Set([
  "SELF_APPROVAL_FORBIDDEN",
  "SELF_VERIFICATION_FORBIDDEN",
  "HUMAN_VERIFICATION_REQUIRED",
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const actionRaw = typeof body?.action === "string" ? body.action.trim() : "";
  if (!ALLOWED_ACTIONS.has(actionRaw)) {
    return NextResponse.json({ error: "INVALID_ACTION" }, { status: 400 });
  }
  const action = actionRaw as "approve" | "reject" | "revise" | "verify_history" | "publish";
  const requiredPerm =
    action === "publish"
      ? "game_factory:publish"
      : action === "verify_history"
        ? "factcheck:verify"
        : "game_factory:review";

  const auth = await requireAdminPermission(request, requiredPerm, {
    requireSameOrigin: true,
    auditAction: `crossword_studio_${action}_denied`,
    auditEntityType: "game_candidate",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  try {
    const note = typeof body?.note === "string" ? body.note.slice(0, 500) : undefined;
    const result = await reviewCrosswordCandidate(
      candidateId,
      action,
      auth.identity.user.username || auth.identity.user.email,
      note,
      auth.identity.user.id
    );
    return NextResponse.json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : "REVIEW_ERROR";
    const status =
      code === "CANDIDATE_NOT_FOUND"
        ? 404
        : FORBIDDEN_ERROR_CODES.has(code)
          ? 403
          : 400;
    return NextResponse.json({ error: code }, { status });
  }
}
