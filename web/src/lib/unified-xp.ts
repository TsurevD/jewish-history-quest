import { and, eq, gte, isNotNull, lt } from "drizzle-orm";
import {
  db,
  gameSessions,
  monthlyWheelAttempts,
  rubricAttempts,
  userCollection,
  userEntitlements,
} from "@/db";
import { computeWisdomRank, type WisdomRank } from "@/lib/wisdom-ranks";

export const RUBRIC_CORRECT_XP = 100;
export const CARD_XP = 50;
export const COMPLETED_GAME_XP = 40;
export const MONTHLY_WHEEL_WIN_XP = 500;

export type LeaderboardPeriod = "all" | "month";

export interface UnifiedXpBreakdown {
  sessionScore: number;
  rubricXp: number;
  cardsXp: number;
  gamesXp: number;
  bonusXp: number;
  totalXp: number;
  totalCorrect: number;
  totalAnswered: number;
  gamesCompleted: number;
  cardsCollected: number;
  accuracyPct: number;
  rank: WisdomRank;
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

export function currentYearMonthUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

export function monthBoundsUtc(yearMonth: string): { startIso: string; endIso: string } {
  const startIso = `${yearMonth}-01T00:00:00.000Z`;
  const [y, m] = yearMonth.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
  return { startIso, endIso: end.toISOString() };
}

function inPeriod(iso: string | null | undefined, period: LeaderboardPeriod, yearMonth: string): boolean {
  if (period === "all") return true;
  if (!iso) return false;
  const { startIso, endIso } = monthBoundsUtc(yearMonth);
  return iso >= startIso && iso < endIso;
}

export async function computeUnifiedXpForOwner(params: {
  userId?: string | null;
  guestToken?: string | null;
  period?: LeaderboardPeriod;
  yearMonth?: string;
}): Promise<UnifiedXpBreakdown> {
  const period = params.period ?? "all";
  const yearMonth = params.yearMonth ?? currentYearMonthUtc();
  const ownerKey = params.userId
    ? `user:${params.userId}`
    : params.guestToken
      ? `guest:${params.guestToken}`
      : null;

  const sessions = params.userId
    ? await db.select().from(gameSessions).where(eq(gameSessions.userId, params.userId)).all()
    : params.guestToken
      ? await db.select().from(gameSessions).where(eq(gameSessions.guestToken, params.guestToken)).all()
      : [];

  const completedRaw = sessions
    .filter((s) => s.status === "completed")
    .filter((s) => inPeriod(s.completedAt ?? s.startedAt, period, yearMonth))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  const seenDaily = new Set<string>();
  const completed = completedRaw.filter((s) => {
    if (s.mode !== "daily") return true;
    const key = extractDailyKey(s.configJson, s.startedAt);
    if (seenDaily.has(key)) return false;
    seenDaily.add(key);
    return true;
  });

  const answeredCountOf = (s: (typeof completed)[number]) =>
    s.currentIndex > 0 ? Math.min(s.currentIndex, s.totalQuestions) : s.totalQuestions;

  let sessionScore = completed.reduce((acc, s) => acc + s.score, 0);
  let totalCorrect = completed.reduce((acc, s) => acc + s.correctCount, 0);
  let totalAnswered = completed.reduce((acc, s) => acc + answeredCountOf(s), 0);

  const rubricRows = ownerKey
    ? await db
        .select({
          isCorrect: rubricAttempts.isCorrect,
          answeredAt: rubricAttempts.answeredAt,
        })
        .from(rubricAttempts)
        .where(eq(rubricAttempts.ownerKey, ownerKey))
        .all()
    : [];

  let rubricCorrect = 0;
  let rubricAnswered = 0;
  for (const row of rubricRows) {
    if (!inPeriod(row.answeredAt, period, yearMonth)) continue;
    rubricAnswered += 1;
    if (row.isCorrect) rubricCorrect += 1;
  }
  const rubricXp = rubricCorrect * RUBRIC_CORRECT_XP;
  totalCorrect += rubricCorrect;
  totalAnswered += rubricAnswered;

  const cards = ownerKey
    ? await db
        .select({ unlockedAt: userCollection.unlockedAt })
        .from(userCollection)
        .where(eq(userCollection.ownerKey, ownerKey))
        .all()
    : [];
  const cardsCollected = cards.filter((c) => inPeriod(c.unlockedAt, period, yearMonth)).length;

  let bonusXp = 0;
  if (ownerKey) {
    const attempts = await db
      .select({
        bonusXp: monthlyWheelAttempts.bonusXp,
        completedAt: monthlyWheelAttempts.completedAt,
        yearMonth: monthlyWheelAttempts.yearMonth,
      })
      .from(monthlyWheelAttempts)
      .where(eq(monthlyWheelAttempts.ownerKey, ownerKey))
      .all();
    for (const att of attempts) {
      if (period === "month" && att.yearMonth !== yearMonth) continue;
      bonusXp += att.bonusXp;
    }
  }

  if (params.userId && period === "all") {
    const entitlements = await db
      .select({ metadataJson: userEntitlements.metadataJson })
      .from(userEntitlements)
      .where(eq(userEntitlements.userId, params.userId))
      .all();
    for (const row of entitlements) {
      try {
        const meta = JSON.parse(row.metadataJson) as { bonusXp?: number };
        if (typeof meta.bonusXp === "number") {
          // Bonus XP is already counted from monthly_wheel_attempts; keep entitlement as prize record.
        }
      } catch {
        // ignore
      }
    }
  }

  const cardsXp = cardsCollected * CARD_XP;
  const gamesXp = completed.length * COMPLETED_GAME_XP;
  const totalXp = sessionScore + rubricXp + cardsXp + gamesXp + bonusXp;
  const accuracyPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  return {
    sessionScore,
    rubricXp,
    cardsXp,
    gamesXp,
    bonusXp,
    totalXp,
    totalCorrect,
    totalAnswered,
    gamesCompleted: completed.length,
    cardsCollected,
    accuracyPct,
    rank: computeWisdomRank(totalXp),
  };
}

export async function loadUnifiedLeaderboardStats(params: {
  period: LeaderboardPeriod;
  yearMonth?: string;
  mode?: string;
}): Promise<
  Map<
    string,
    {
      xp: number;
      score: number;
      games: number;
      correct: number;
      totalQ: number;
    }
  >
> {
  const period = params.period;
  const yearMonth = params.yearMonth ?? currentYearMonthUtc();
  const { startIso, endIso } = monthBoundsUtc(yearMonth);

  const sessionQuery =
    period === "month"
      ? db
          .select()
          .from(gameSessions)
          .where(
            and(
              eq(gameSessions.status, "completed"),
              gte(gameSessions.startedAt, startIso),
              lt(gameSessions.startedAt, endIso)
            )
          )
      : db.select().from(gameSessions).where(eq(gameSessions.status, "completed"));

  const [completedSessions, rubricRows, cardRows, bonusRows] = await Promise.all([
    sessionQuery.all(),
    db
      .select({
        userId: rubricAttempts.userId,
        isCorrect: rubricAttempts.isCorrect,
        answeredAt: rubricAttempts.answeredAt,
      })
      .from(rubricAttempts)
      .where(isNotNull(rubricAttempts.userId))
      .all(),
    db
      .select({
        userId: userCollection.userId,
        unlockedAt: userCollection.unlockedAt,
      })
      .from(userCollection)
      .where(isNotNull(userCollection.userId))
      .all(),
    db
      .select({
        userId: monthlyWheelAttempts.userId,
        bonusXp: monthlyWheelAttempts.bonusXp,
        yearMonth: monthlyWheelAttempts.yearMonth,
      })
      .from(monthlyWheelAttempts)
      .where(isNotNull(monthlyWheelAttempts.userId))
      .all(),
  ]);

  const stats = new Map<
    string,
    { xp: number; score: number; games: number; correct: number; totalQ: number; cards: number }
  >();

  const ensure = (userId: string) => {
    const cur = stats.get(userId) ?? {
      xp: 0,
      score: 0,
      games: 0,
      correct: 0,
      totalQ: 0,
      cards: 0,
    };
    stats.set(userId, cur);
    return cur;
  };

  const seenDaily = new Set<string>();
  const ordered = [...completedSessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  for (const s of ordered) {
    if (!s.userId) continue;
    if (params.mode && params.mode !== "all" && s.mode !== params.mode) continue;
    if (s.mode === "daily") {
      const dailyKey = `${s.userId}:${extractDailyKey(s.configJson, s.startedAt)}`;
      if (seenDaily.has(dailyKey)) continue;
      seenDaily.add(dailyKey);
    }
    const answeredQ =
      s.currentIndex > 0 ? Math.min(s.currentIndex, s.totalQuestions) : s.totalQuestions;
    const cur = ensure(s.userId);
    cur.score += s.score;
    cur.games += 1;
    cur.correct += s.correctCount;
    cur.totalQ += answeredQ;
  }

  if (!params.mode || params.mode === "all") {
    for (const att of rubricRows) {
      if (!att.userId) continue;
      if (!inPeriod(att.answeredAt, period, yearMonth)) continue;
      const cur = ensure(att.userId);
      cur.totalQ += 1;
      if (att.isCorrect) {
        cur.correct += 1;
        cur.score += RUBRIC_CORRECT_XP;
      }
    }

    for (const card of cardRows) {
      if (!card.userId) continue;
      if (!inPeriod(card.unlockedAt, period, yearMonth)) continue;
      ensure(card.userId).cards += 1;
    }

    for (const bonus of bonusRows) {
      if (!bonus.userId) continue;
      if (period === "month" && bonus.yearMonth !== yearMonth) continue;
      const cur = ensure(bonus.userId);
      cur.score += bonus.bonusXp;
    }
  }

  const out = new Map<
    string,
    { xp: number; score: number; games: number; correct: number; totalQ: number }
  >();
  for (const [userId, st] of stats) {
    const xp = st.score + st.cards * CARD_XP + st.games * COMPLETED_GAME_XP;
    out.set(userId, {
      xp,
      score: st.score,
      games: st.games,
      correct: st.correct,
      totalQ: st.totalQ,
    });
  }
  return out;
}
