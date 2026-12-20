import { NextResponse } from "next/server";
import { getFactoryGameSession } from "@/lib/game-factory/runtime-session";
import { getRequestIdentity } from "@/lib/identity";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const identity = await getRequestIdentity();
  try {
    const session = await getFactoryGameSession({
      sessionId: id,
      userId: identity.user?.id ?? null,
      guestToken: identity.guestToken,
    });
    return NextResponse.json(session);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    const status =
      msg === "SESSION_NOT_FOUND" ? 404 : msg === "SESSION_FORBIDDEN" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
