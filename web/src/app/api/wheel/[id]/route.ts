import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { applyWheelAction, getWheelGame } from "@/lib/wheel-game";
import { getRequestIdentity } from "@/lib/identity";

export const dynamic = "force-dynamic";

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("spin") }),
  z.object({ type: z.literal("letter"), letter: z.string().min(1).max(2) }),
  z.object({ type: z.literal("open"), position: z.number().int().min(0).max(40) }),
  z.object({ type: z.literal("word"), word: z.string().min(1).max(60) }),
  z.object({ type: z.literal("next") }),
]);

function errorResponse(err: unknown) {
  const code = err instanceof Error ? err.message : "UNKNOWN";
  const status =
    code === "SESSION_NOT_FOUND" ? 404 : code === "SESSION_FORBIDDEN" ? 403 : code === "PHASE_MISMATCH" ? 409 : 400;
  return NextResponse.json({ error: code }, { status });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const identity = await getRequestIdentity();
  try {
    return NextResponse.json(
      await getWheelGame({ sessionId: id, userId: identity.user?.id ?? null, guestToken: identity.guestToken })
    );
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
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
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid action payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const identity = await getRequestIdentity();
  try {
    const result = await applyWheelAction({
      sessionId: id,
      userId: identity.user?.id ?? null,
      guestToken: identity.guestToken,
      action: parsed.data,
    });
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
