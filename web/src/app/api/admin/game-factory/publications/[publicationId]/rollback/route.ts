import { NextResponse } from "next/server";
import { z } from "zod";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { rollbackPublication } from "@/lib/game-factory/repository";

const rollbackSchema = z.object({
  restorePrevious: z.boolean().optional(),
  targetPublicationId: z.string().min(4).max(80).optional(),
  reason: z.string().max(500).optional(),
});

/**
 * Rollback is strictly ADMIN-only per Product Owner Decision D3.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ publicationId: string }> }
) {
  const { publicationId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin"], {
    requireSameOrigin: true,
    auditAction: "gf_rollback_denied",
    auditEntityId: publicationId,
  });
  if (!auth.ok) return auth.response;

  const rawBody = await req.json().catch(() => ({}));
  const parsed = rollbackSchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid rollback payload" }, { status: 400 });
  }

  try {
    const res = await rollbackPublication(publicationId, auth.identity.user.email, {
      restorePrevious: parsed.data.restorePrevious,
      targetPublicationId: parsed.data.targetPublicationId,
      reason: parsed.data.reason,
    });
    return NextResponse.json(res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    const status =
      msg === "PUBLICATION_NOT_FOUND" || msg === "ROLLBACK_TARGET_NOT_FOUND"
        ? 404
        : msg === "PUBLICATION_NOT_ACTIVE" ||
            msg === "PUBLICATION_CONFLICT" ||
            msg.includes("REQUIRED_BEFORE_PUBLISH") ||
            msg === "BLOCKING_VALIDATION_ERRORS"
          ? 409
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
