import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { revokeAuthSession } from "@/lib/auth";
import { AUTH_COOKIE } from "@/lib/identity";
import { shouldUseSecureCookie, verifySameOriginRequest } from "@/lib/admin-rbac";

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE)?.value;
  if (token) {
    await revokeAuthSession(token);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
