import { asc, eq, isNotNull, sql } from "drizzle-orm";
import { db, gameSessions, rubricAttempts, userCollection, users } from "@/db";

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  totalCorrect: number;
  totalAnswered: number;
  totalScore: number;
  gamesCompleted: number;
  accuracyPct: number;
  cardsCollected: number;
}

function extractDailyKey(configJson: string, startedAt: string): string {
  try {
    const parsed = JSON.parse(configJson) as { dailyDate?: string };
    if (parsed.dailyDate) return parsed.dailyDate;
  } catch {
    // ignore malformed json
  }
  return startedAt.slice(0, 10);
}

export async function getLeaderboard(mode?: string): Promise<LeaderboardEntry[]> {
  const [allUsers, completedSessions, cardCounts, allRubricAttempts] = await Promise.all([
    db.select().from(users).all(),
    db
      .select()
      .from(gameSessions)
      .where(eq(gameSessions.status, "completed"))
      .orderBy(asc(gameSessions.startedAt))
      .all(),
    db
      .select({
        userId: userCollection.userId,
        count: sql<number>`count(*)`,
      })
      .from(userCollection)
      .groupBy(userCollection.userId)
      .all(),
    db
      .select({
        userId: rubricAttempts.userId,
        isCorrect: rubricAttempts.isCorrect,
      })
      .from(rubricAttempts)
      .where(isNotNull(rubricAttempts.userId))
      .all(),
  ]);

  const cardsByUser = new Map<string, number>();
  for (const row of cardCounts) {
    if (row.userId) cardsByUser.set(row.userId, row.count);
  }

  const statsByUser = new Map<
    string,
    { score: number; games: number; correct: number; totalQ: number }
  >();
  const seenDailyByUser = new Set<string>();

  for (const s of completedSessions) {
    if (!s.userId) continue;
    if (mode && mode !== "all" && s.mode !== mode) continue;
    if (s.mode === "daily") {
      const dailyKey = `${s.userId}:${extractDailyKey(s.configJson, s.startedAt)}`;
      if (seenDailyByUser.has(dailyKey)) continue;
      seenDailyByUser.add(dailyKey);
    }
    const answeredQ =
      s.currentIndex > 0 ? Math.min(s.currentIndex, s.totalQuestions) : s.totalQuestions;
    const cur = statsByUser.get(s.userId) ?? {
      score: 0,
      games: 0,
      correct: 0,
      totalQ: 0,
    };
    cur.score += s.score;
    cur.games += 1;
    cur.correct += s.correctCount;
    cur.totalQ += answeredQ;
    statsByUser.set(s.userId, cur);
  }

  // Include unique answered questions from rubrics, weekly Parasha, Photo Quiz & Klezmer
  if (!mode || mode === "all") {
    for (const att of allRubricAttempts) {
      if (!att.userId) continue;
      const cur = statsByUser.get(att.userId) ?? {
        score: 0,
        games: 0,
        correct: 0,
        totalQ: 0,
      };
      cur.totalQ += 1;
      if (att.isCorrect) {
        cur.correct += 1;
        cur.score += 100;
      }
      statsByUser.set(att.userId, cur);
    }
  }

  const rows: Omit<LeaderboardEntry, "rank">[] = [];
  for (const u of allUsers) {
    const st = statsByUser.get(u.id);
    if (!st || (st.games === 0 && st.totalQ === 0)) continue;
    rows.push({
      userId: u.id,
      username: u.username,
      displayName: u.displayName,
      totalCorrect: st.correct,
      totalAnswered: st.totalQ,
      totalScore: st.score,
      gamesCompleted: st.games,
      accuracyPct: Math.round((st.correct / Math.max(1, st.totalQ)) * 100),
      cardsCollected: cardsByUser.get(u.id) ?? 0,
    });
  }

  // Primary ranking: number of correctly answered questions (totalCorrect), then score, then accuracy
  rows.sort(
    (a, b) =>
      b.totalCorrect - a.totalCorrect ||
      b.totalScore - a.totalScore ||
      b.accuracyPct - a.accuracyPct ||
      b.cardsCollected - a.cardsCollected
  );

  return rows.slice(0, 100).map((r, idx) => ({ ...r, rank: idx + 1 }));
}
