import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createAuthSession,
  findUserByLogin,
  migrateGuestProgressToUser,
  verifyPassword,
} from "@/lib/auth";
import { AUTH_COOKIE, getRequestIdentity } from "@/lib/identity";
import { shouldUseSecureCookie, verifySameOriginRequest } from "@/lib/admin-rbac";
import {
  RATE_LIMIT_POLICIES,
  checkRateLimit,
  deriveRateLimitSubject,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { trackEvent } from "@/lib/analytics";

const loginSchema = z.object({
  login: z.string().min(2).max(120),
  password: z.string().min(1).max(100),
});

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const rl = checkRateLimit(RATE_LIMIT_POLICIES.authLogin, deriveRateLimitSubject(request));
  if (!rl.allowed) return rateLimitExceededResponse(rl);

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

  const user = await findUserByLogin(parsed.data.login);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return NextResponse.json(
      { error: "Неверный логин или пароль" },
      { status: 401 }
    );
  }

  if (user.status === "suspended") {
    return NextResponse.json(
      { error: "Аккаунт временно заблокирован администратором" },
      { status: 403 }
    );
  }

  const identity = await getRequestIdentity();
  await migrateGuestProgressToUser(identity.guestToken, user.id);

  const session = await createAuthSession(user.id);
  await trackEvent({ eventName: "user_logged_in", userId: user.id });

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
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return response;
}
