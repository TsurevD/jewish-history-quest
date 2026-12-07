import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createAuthSession,
  findUserByLogin,
  migrateGuestProgressToUser,
  verifyPassword,
} from "@/lib/auth";
import { AUTH_COOKIE, getRequestIdentity } from "@/lib/identity";
import { trackEvent } from "@/lib/analytics";

const loginSchema = z.object({
  login: z.string().min(2).max(120),
  password: z.string().min(1).max(100),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Введите логин и пароль" }, { status: 400 });
  }

  const user = findUserByLogin(parsed.data.login);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json(
      { error: "Неверный логин или пароль" },
      { status: 401 }
    );
  }

  const identity = await getRequestIdentity();
  migrateGuestProgressToUser(identity.guestToken, user.id);

  const session = createAuthSession(user.id);
  trackEvent({ eventName: "user_logged_in", userId: user.id });

  const response = NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    },
  });

  response.cookies.set(AUTH_COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return response;
}
