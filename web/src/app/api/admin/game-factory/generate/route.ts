import { NextResponse } from "next/server";
import { z } from "zod";
import { requireGameFactoryRole } from "@/lib/game-factory/auth";
import { createAndExecuteGenerationRun } from "@/lib/game-factory/repository";

const generateSchema = z.object({
  format: z.enum(["crossword", "word_search", "logic_puzzle", "rebus"]),
  generatorId: z.string().min(3).max(80).optional(),
  theme: z.string().max(120).optional(),
  language: z.enum(["ru", "he", "en"]).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  requestedCount: z.number().int().min(1).max(5).optional(),
  seed: z.number().int().min(1).max(9999999).optional(),
  idempotencyKey: z.string().min(4).max(100).optional(),
  approvePaid: z.boolean().optional(),
});

export async function POST(req: Request) {
  const auth = await requireGameFactoryRole(req, ["admin", "editor"], {
    requireSameOrigin: true,
    auditAction: "gf_generate_denied",
    auditEntityId: "generate",
  });
  if (!auth.ok) return auth.response;

  const parsed = generateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Некорректные параметры генерации", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const headerIdem = req.headers.get("idempotency-key")?.trim();
  const idempotencyKey = headerIdem || parsed.data.idempotencyKey;

  try {
    const detail = await createAndExecuteGenerationRun({
      requestedBy: auth.identity.user.email,
      format: parsed.data.format,
      generatorId: parsed.data.generatorId,
      theme: parsed.data.theme,
      language: parsed.data.language,
      difficulty: parsed.data.difficulty as 1 | 2 | 3 | 4 | 5 | undefined,
      requestedCount: parsed.data.requestedCount,
      seed: parsed.data.seed,
      idempotencyKey,
      explicitApprovePaid: parsed.data.approvePaid,
    });
    return NextResponse.json(
      { ok: true, idempotentReplay: detail.idempotentReplay, detail },
      { status: detail.idempotentReplay ? 200 : 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "GENERATION_FAILED";
    const status =
      msg === "IDEMPOTENCY_CONFLICT" || msg === "CANDIDATE_VERSION_CONFLICT"
        ? 409
        : msg.startsWith("INVALID_IDEMPOTENCY_KEY") ||
            msg.startsWith("GENERATOR_NOT_FOUND") ||
            msg.startsWith("GENERATOR_FORMAT_MISMATCH")
          ? 400
          : msg === "PAID_INFERENCE_GATE_BLOCKED" ||
              msg === "COMMERCIAL_LICENSE_REQUIRED" ||
              msg === "NO_ALLOWED_RUNTIME_AVAILABLE"
            ? 403
            : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
