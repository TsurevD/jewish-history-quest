import { NextResponse } from "next/server";
import { z } from "zod";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { publishCandidate } from "@/lib/game-factory/repository";

const publishSchema = z.object({
  idempotencyKey: z.string().min(4).max(100).optional(),
});

/**
 * Publish is strictly ADMIN-only per Product Owner Decision D3.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ candidateId: string }> }
) {
  const { candidateId } = await context.params;
  const auth = await requireGameFactoryRole(req, ["admin"], {
    requireSameOrigin: true,
    auditAction: "gf_publish_denied",
    auditEntityId: candidateId,
  });
  if (!auth.ok) return auth.response;

  const rawBody = await req.json().catch(() => ({}));
  const parsed = publishSchema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid publish payload" }, { status: 400 });
  }

  const headerIdem = req.headers.get("idempotency-key")?.trim();
  const idempotencyKey = headerIdem || parsed.data.idempotencyKey;

  try {
    const pub = await publishCandidate(candidateId, auth.identity.user.email, {
      idempotencyKey,
    });
    return NextResponse.json(
      { ok: true, idempotentReplay: pub.idempotentReplay, publication: pub },
      { status: pub.idempotentReplay ? 200 : 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    const status =
      msg === "CANDIDATE_NOT_FOUND"
        ? 404
        : msg.includes("REQUIRED_BEFORE_PUBLISH") ||
            msg === "BLOCKING_VALIDATION_ERRORS" ||
            msg === "PUBLICATION_CONFLICT" ||
            msg === "IDEMPOTENCY_CONFLICT" ||
            msg.startsWith("CLIENT_PAYLOAD_")
          ? 409
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
