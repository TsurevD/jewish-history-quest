import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/game-factory/auth";
import { applyFactorySessionAction } from "@/lib/game-factory/runtime-session";
import { getRequestIdentity } from "@/lib/identity";

const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("use_hint"),
    tileIndex: z.number().int().min(0).max(20).optional(),
  }),
  z.object({
    type: z.literal("submit_answer"),
    slotId: z.string().max(40).optional(),
    guess: z.string().max(120).optional(),
    selectedOptionIndex: z.number().int().min(0).max(10).optional(),
    verdict: z.boolean().optional(),
    targetId: z.string().max(80).optional(),
    cells: z
      .array(z.object({ r: z.number().int().min(0).max(30), c: z.number().int().min(0).max(30) }))
      .max(30)
      .optional(),
    questionId: z.string().max(80).optional(),
  }),
  z.object({ type: z.literal("abandon") }),
  z.object({
    type: z.literal("rate"),
    rating: z.number().int().min(1).max(5),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid action payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  const identity = await getRequestIdentity();
  try {
    const result = await applyFactorySessionAction({
      sessionId: id,
      userId: identity.user?.id ?? null,
      guestToken: identity.guestToken,
      action: parsed.data,
    });
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    const status =
      msg === "SESSION_NOT_FOUND"
        ? 404
        : msg === "SESSION_FORBIDDEN"
          ? 403
          : msg === "SESSION_NOT_ACTIVE"
            ? 409
            : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
