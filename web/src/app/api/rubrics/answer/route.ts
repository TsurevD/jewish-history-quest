import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, rubricAttempts } from "@/db";
import {
  GUEST_COOKIE,
  generateGuestToken,
  getRequestIdentity,
} from "@/lib/identity";

const bodySchema = z.object({
  rubricSlug: z.string().min(1).max(80),
  questionId: z.string().min(1).max(120),
  isCorrect: z.boolean(),
});

export async function POST(request: Request) {
  let raw: unknown = null;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid attempt payload" }, { status: 400 });
  }

  const identity = await getRequestIdentity();
  const guestToken = identity.user ? null : (identity.guestToken ?? generateGuestToken());
  const ownerKey = identity.user ? `user:${identity.user.id}` : `guest:${guestToken}`;

  const existing = await db
    .select({ id: rubricAttempts.id })
    .from(rubricAttempts)
    .where(
      and(
        eq(rubricAttempts.ownerKey, ownerKey),
        eq(rubricAttempts.questionId, parsed.data.questionId)
      )
    )
    .get();

  if (!existing) {
    await db
      .insert(rubricAttempts)
      .values({
        id: crypto.randomUUID(),
        ownerKey,
        userId: identity.user?.id ?? null,
        rubricSlug: parsed.data.rubricSlug,
        questionId: parsed.data.questionId,
        isCorrect: parsed.data.isCorrect,
        answeredAt: new Date().toISOString(),
      })
      .run();
  }

  const all = await db
    .select({ isCorrect: rubricAttempts.isCorrect })
    .from(rubricAttempts)
    .where(eq(rubricAttempts.ownerKey, ownerKey))
    .all();

  const res = NextResponse.json({
    recorded: !existing,
    isAuthenticated: Boolean(identity.user),
    totalAnswered: all.length,
    totalCorrect: all.filter((a) => a.isCorrect).length,
  });

  if (guestToken && !identity.guestToken) {
    res.cookies.set(GUEST_COOKIE, guestToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return res;
}
