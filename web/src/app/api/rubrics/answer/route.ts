import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, rubricAttempts } from "@/db";
import { shouldUseSecureCookie, verifySameOriginRequest } from "@/lib/admin-rbac";
import { trackEvent } from "@/lib/analytics";
import {
  GUEST_COOKIE,
  generateGuestToken,
  getRequestIdentity,
} from "@/lib/identity";
import { gradeRubricAnswer } from "@/lib/rubric-grader";

// Strictly refuses to trust client-supplied `isCorrect`.
// Clients MUST submit the actual selected option index or boolean choice.
const bodySchema = z
  .object({
    rubricSlug: z.string().min(1).max(80),
    questionId: z.string().min(1).max(120),
    selectedIndex: z.number().int().min(0).max(20).optional(),
    selectedBoolean: z.boolean().optional(),
  })
  .refine(
    (d) => d.selectedIndex !== undefined || d.selectedBoolean !== undefined,
    { message: "selectedIndex or selectedBoolean is required for server-side grading" }
  );

export async function POST(request: Request) {
  const originCheck = verifySameOriginRequest(request);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  let raw: unknown = null;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid answer payload: client-graded isCorrect is no longer accepted" },
      { status: 400 }
    );
  }

  const graded = gradeRubricAnswer({
    rubricSlug: parsed.data.rubricSlug,
    questionId: parsed.data.questionId,
    selectedIndex: parsed.data.selectedIndex ?? null,
    selectedBoolean: parsed.data.selectedBoolean ?? null,
  });

  if (!graded.ok) {
    return NextResponse.json(
      { error: graded.code },
      { status: graded.code === "QUESTION_NOT_FOUND" ? 404 : 400 }
    );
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
        isCorrect: graded.isCorrect,
        answeredAt: new Date().toISOString(),
      })
      .run();

    await trackEvent({
      eventName: "question_answered",
      userId: identity.user?.id ?? null,
      guestToken,
      mode: `rubric:${parsed.data.rubricSlug}`,
      metadata: {
        questionId: parsed.data.questionId,
        isCorrect: graded.isCorrect,
        gradedBy: "server",
      },
    });
  }

  const agg = await db
    .select({
      totalAnswered: sql<number>`COUNT(*)`,
      totalCorrect: sql<number>`COALESCE(SUM(CASE WHEN ${rubricAttempts.isCorrect} = 1 THEN 1 ELSE 0 END), 0)`,
    })
    .from(rubricAttempts)
    .where(eq(rubricAttempts.ownerKey, ownerKey))
    .get();

  const res = NextResponse.json({
    recorded: !existing,
    isCorrect: graded.isCorrect,
    gradedBy: "server",
    isAuthenticated: Boolean(identity.user),
    totalAnswered: Number(agg?.totalAnswered ?? 0),
    totalCorrect: Number(agg?.totalCorrect ?? 0),
  });

  if (guestToken && !identity.guestToken) {
    res.cookies.set(GUEST_COOKIE, guestToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request),
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  return res;
}
