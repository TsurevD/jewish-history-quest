import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, rubricAttempts } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { getLeaderboard } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getRequestIdentity();
  const attempts = identity.ownerKey
    ? await db
        .select({
          questionId: rubricAttempts.questionId,
          isCorrect: rubricAttempts.isCorrect,
        })
        .from(rubricAttempts)
        .where(eq(rubricAttempts.ownerKey, identity.ownerKey))
        .all()
    : [];

  const answeredIds = attempts.map((a) => a.questionId);
  const totalAnswered = attempts.length;
  const totalCorrect = attempts.filter((a) => a.isCorrect).length;

  let rank: number | null = null;
  let totalPlayers = 0;
  if (identity.user) {
    const board = await getLeaderboard("all");
    totalPlayers = board.length;
    const me = board.find((b) => b.userId === identity.user?.id);
    rank = me?.rank ?? null;
  }

  return NextResponse.json({
    isAuthenticated: Boolean(identity.user),
    displayName: identity.user?.displayName ?? null,
    answeredIds,
    totalAnswered,
    totalCorrect,
    rank,
    totalPlayers,
  });
}
