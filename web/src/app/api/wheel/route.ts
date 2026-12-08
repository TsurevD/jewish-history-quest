import { NextResponse } from "next/server";
import { createWheelGame } from "@/lib/wheel-game";
import { generateGuestToken, getRequestIdentity, GUEST_COOKIE } from "@/lib/identity";

export const dynamic = "force-dynamic";

export async function POST() {
  const identity = await getRequestIdentity();
  const guestToken = identity.user ? identity.guestToken : identity.guestToken ?? generateGuestToken();

  try {
    const state = createWheelGame({ userId: identity.user?.id ?? null, guestToken });
    const response = NextResponse.json(state, { status: 201 });
    if (!identity.user && !identity.guestToken && guestToken) {
      response.cookies.set(GUEST_COOKIE, guestToken, {
        httpOnly: true,
        sameSite: "lax",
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
