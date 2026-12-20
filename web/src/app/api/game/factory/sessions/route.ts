import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/game-factory/auth";
import { createFactoryGameSession } from "@/lib/game-factory/runtime-session";
import {
  generateGuestToken,
  getRequestIdentity,
  GUEST_COOKIE,
} from "@/lib/identity";

const createSchema = z.object({
  format: z.enum([
    "crossword",
    "satire",
    "truth_or_satire",
    "rebus",
    "word_search",
    "cryptic_crossword",
    "detective",
  ]),
  gameId: z.string().min(2).max(120).optional(),
  idempotencyKey: z.string().min(4).max(100).optional(),
});

export async function POST(req: Request) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid session configuration", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const identity = await getRequestIdentity();
  const guestToken = identity.user
    ? identity.guestToken
    : identity.guestToken ?? generateGuestToken();
  const idempotencyKey =
    req.headers.get("idempotency-key")?.trim() || parsed.data.idempotencyKey;

  try {
    const result = await createFactoryGameSession({
      format: parsed.data.format,
      gameId: parsed.data.gameId,
      userId: identity.user?.id ?? null,
      guestToken,
      idempotencyKey,
    });

    const response = NextResponse.json(result, {
      status: result.idempotentReplay ? 200 : 201,
    });
    if (!identity.user && !identity.guestToken && guestToken) {
      response.cookies.set(GUEST_COOKIE, guestToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 90,
      });
    }
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SESSION_CREATE_FAILED";
    const status = msg.startsWith("FORMAT_SERVER_MODE_DISABLED")
      ? 403
      : msg === "IDEMPOTENCY_CONFLICT"
        ? 409
        : msg.startsWith("INVALID_IDEMPOTENCY_KEY") ||
            msg.startsWith("FORMAT_NOT_SUPPORTED")
          ? 400
          : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
