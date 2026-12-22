import { NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/admin-rbac";
import { createWheelGame } from "@/lib/wheel-game";
import { generateGuestToken, getRequestIdentity, GUEST_COOKIE } from "@/lib/identity";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }
  const identity = await getRequestIdentity();
  const guestToken = identity.user ? identity.guestToken : identity.guestToken ?? generateGuestToken();

  let monthlyHard = false;
  try {
    const body = (await request.json().catch(() => null)) as { monthlyHard?: boolean } | null;
    monthlyHard = Boolean(body?.monthlyHard);
  } catch {
    monthlyHard = false;
  }

  try {
    const state = await createWheelGame({
      userId: identity.user?.id ?? null,
      guestToken,
      monthlyHard,
    });
    const response = NextResponse.json(state, { status: 201 });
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
