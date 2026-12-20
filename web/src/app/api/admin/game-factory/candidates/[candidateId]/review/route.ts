import { NextResponse } from "next/server";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";

/**
 * Deprecated per Product Owner Decision D4.
 * File preserved to avoid deleting prototype files; enforces RBAC and directs
 * callers to the dedicated /approve, /reject, and /revise endpoints.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    requireSameOrigin: true,
    auditAction: "gf_deprecated_review_denied",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      error: "DEPRECATED_ENDPOINT",
      message:
        "Use dedicated endpoints: /approve, /reject, or /revise (Decision D4).",
    },
    { status: 410 }
  );
}
