import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { createGameSession } from "@/lib/game-engine";
import {
  generateGuestToken,
  getRequestIdentity,
  GUEST_COOKIE,
} from "@/lib/identity";

const createSessionSchema = z.object({
  mode: z.enum([
    "classic",
    "detective",
    "timeline",
    "who_among_them",
    "geo",
    "pilot_quest",
    "blitz",
    "daily",
  ]),
  era: z.string().max(80).optional(),
  category: z.string().max(100).optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  count: z.number().int().min(1).max(25).optional(),
  questId: z
    .string()
    .regex(/^QUEST-\d{2}$/)
    .optional(),
  preferredFormats: z.array(z.string().max(40)).max(12).optional(),
});

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid game configuration", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const identity = await getRequestIdentity();
  const guestToken = identity.user
    ? identity.guestToken
    : identity.guestToken ?? generateGuestToken();

  try {
    const result = await createGameSession({
      config: parsed.data,
      userId: identity.user?.id ?? null,
      guestToken,
    });

    const response = NextResponse.json(result, { status: 201 });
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to start game" },
      { status: 400 }
    );
  }
}
