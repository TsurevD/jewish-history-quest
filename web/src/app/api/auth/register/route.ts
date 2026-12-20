import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, or } from "drizzle-orm";
import { db, users } from "@/db";
import {
  createAuthSession,
  hashPassword,
  migrateGuestProgressToUser,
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

const registerSchema = z.object({
  email: z.string().email("Некорректный email").max(120),
  username: z
    .string()
    .min(3, "Минимум 3 символа")
    .max(30)
    .regex(/^[a-zA-Z0-9_-]+$/, "Только латиница, цифры, _ и -"),
  displayName: z.string().min(2, "Минимум 2 символа").max(60),
  password: z.string().min(8, "Пароль должен содержать минимум 8 символов").max(100),
});

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const rl = checkRateLimit(RATE_LIMIT_POLICIES.authRegister, deriveRateLimitSubject(request));
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Проверьте корректность полей", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const username = parsed.data.username.trim().toLowerCase();
  const displayName = parsed.data.displayName.trim();

  const conflict = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, email), eq(users.username, username)))
    .get();

  if (conflict) {
    return NextResponse.json(
      { error: "Пользователь с таким email или логином уже существует" },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();
  await db
    .insert(users)
    .values({
      id: userId,
      email,
      username,
      displayName,
      passwordHash: hashPassword(parsed.data.password),
      role: "player",
      preferredLocale: "ru",
      createdAt: now,
      updatedAt: now,
    })
    .run();

  const identity = await getRequestIdentity();
  await migrateGuestProgressToUser(identity.guestToken, userId);

  const session = await createAuthSession(userId);
  await trackEvent({ eventName: "user_registered", userId });

  const response = NextResponse.json(
    {
      user: { id: userId, email, username, displayName, role: "player" },
    },
    { status: 201 }
  );

  response.cookies.set(AUTH_COOKIE, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  return response;
}
