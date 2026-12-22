import { db, userCollection, users } from "@/db";
import { sql } from "drizzle-orm";
import { computeWisdomRank } from "@/lib/wisdom-ranks";
import {
  currentYearMonthUtc,
  loadUnifiedLeaderboardStats,
  type LeaderboardPeriod,
} from "@/lib/unified-xp";

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  totalCorrect: number;
  totalAnswered: number;
  totalScore: number;
  unifiedXp: number;
  gamesCompleted: number;
  accuracyPct: number;
  cardsCollected: number;
  wisdomLevel: number;
  wisdomTitle: string;
  wisdomTitleHe: string;
}

export async function getLeaderboard(
  mode?: string,
  period: LeaderboardPeriod = "all"
): Promise<LeaderboardEntry[]> {
  const yearMonth = currentYearMonthUtc();
  const [allUsers, statsByUser, cardCounts] = await Promise.all([
    db.select().from(users).all(),
    loadUnifiedLeaderboardStats({ period, yearMonth, mode }),
    db
      .select({
        userId: userCollection.userId,
        count: sql<number>`count(*)`,
      })
      .from(userCollection)
      .groupBy(userCollection.userId)
      .all(),
  ]);

  const cardsByUser = new Map<string, number>();
  for (const row of cardCounts) {
    if (row.userId) cardsByUser.set(row.userId, row.count);
  }

  const rows: Omit<LeaderboardEntry, "rank">[] = [];
  for (const u of allUsers) {
    const st = statsByUser.get(u.id);
    if (!st || (st.games === 0 && st.totalQ === 0 && st.xp === 0)) continue;
    const accuracyPct = Math.round((st.correct / Math.max(1, st.totalQ)) * 100);
    const wisdom = computeWisdomRank(st.xp);
    rows.push({
      userId: u.id,
      username: u.username,
      displayName: u.displayName,
      totalCorrect: st.correct,
      totalAnswered: st.totalQ,
      totalScore: st.score,
      unifiedXp: st.xp,
      gamesCompleted: st.games,
      accuracyPct,
      cardsCollected: cardsByUser.get(u.id) ?? 0,
      wisdomLevel: wisdom.level,
      wisdomTitle: wisdom.title,
      wisdomTitleHe: wisdom.titleHe,
    });
  }

  rows.sort(
    (a, b) =>
      b.unifiedXp - a.unifiedXp ||
      b.accuracyPct - a.accuracyPct ||
      b.totalCorrect - a.totalCorrect ||
      b.cardsCollected - a.cardsCollected
  );

  return rows.slice(0, 100).map((r, idx) => ({ ...r, rank: idx + 1 }));
}
