import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { revokeAuthSession } from "@/lib/auth";
import { AUTH_COOKIE } from "@/lib/identity";

export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE)?.value;
  if (token) {
    revokeAuthSession(token);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
