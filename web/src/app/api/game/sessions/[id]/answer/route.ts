import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { submitGameAnswer } from "@/lib/game-engine";
import { getRequestIdentity } from "@/lib/identity";

const answerSchema = z.object({
  questionIndex: z.number().int().min(0).max(50),
  selectedOptionIndex: z.number().int().min(0).max(3).optional(),
  orderedPersonIds: z.array(z.string().regex(/^JCWC-\d{4}$/)).max(6).optional(),
  hintsUsed: z.number().int().min(0).max(3).optional(),
  timeMs: z.number().int().min(0).max(600000).optional(),
  timedOut: z.boolean().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid answer payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const identity = await getRequestIdentity();

  try {
    const result = await submitGameAnswer({
      sessionId: id,
      questionIndex: parsed.data.questionIndex,
      selectedOptionIndex: parsed.data.selectedOptionIndex,
      orderedPersonIds: parsed.data.orderedPersonIds,
      hintsUsed: parsed.data.hintsUsed,
      timeMs: parsed.data.timeMs,
      timedOut: parsed.data.timedOut,
      userId: identity.user?.id ?? null,
      guestToken: identity.guestToken,
    });
    return NextResponse.json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : "UNKNOWN";
    if (code === "SESSION_NOT_FOUND" || code === "QUESTION_NOT_FOUND") {
      return NextResponse.json({ error: code }, { status: 404 });
    }
    if (code === "SESSION_FORBIDDEN") {
      return NextResponse.json({ error: code }, { status: 403 });
    }
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
