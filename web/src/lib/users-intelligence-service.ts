// ============================================================================
// JHQ USERS & INTELLIGENCE SERVICE (PR 3)
// Strictly uses indexed queries & minimal PII projections (no passwordHash,
// no tokenHash, masked email in directory). Excludes client-trusted
// `rubric_attempts` from ALL knowledge-level and accuracy calculations.
// ============================================================================

import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import {
  db,
  gameAnswers,
  gameSessions,
  persons,
  riddles,
  userCollection,
  userPreferences,
  users,
} from "@/db";
import { addUtcDays, utcDayKey } from "@/lib/analytics-rollups";
import {
  computeCohortRetention,
  utcWeekStartMonday,
  type ActorActivityHistory,
} from "@/lib/cohort-retention";
import {
  classifyUserSegments,
  computeDailyStreaks,
  evaluateKnowledgeLevel,
  JHQ_CATEGORIES,
  JHQ_EPOCHS,
  KNOWLEDGE_GATES,
  maskEmail,
  USER_SEGMENT_DEFINITIONS,
  type KnowledgeEvaluation,
  type KnowledgeLevelSlug,
  type TrustedAnswerSample,
  type UserSegmentSlug,
} from "@/lib/knowledge-intelligence";

function safeParseArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const MAX_DIRECTORY_SCAN_USERS = 250; // Bounds D1 row reads per directory call

export interface ExplicitPreferencesSnapshot {
  configured: boolean;
  preferredFormats: string[];
  preferredEpochs: string[];
  preferredCategories: string[];
  preferredTopics: string[];
  dailyTaskVolume: number;
  difficultyPreference: number | null;
  preferredLanguage: string;
  frequency: string;
  deliveryTimeUtc: string | null;
  timezone: string;
  repeatMode: string;
  notificationChannels: string[];
  subscriptionStatus: string;
}

function mapPrefsRow(row?: typeof userPreferences.$inferSelect | null): ExplicitPreferencesSnapshot {
  if (!row) {
    return {
      configured: false,
      preferredFormats: [],
      preferredEpochs: [],
      preferredCategories: [],
      preferredTopics: [],
      dailyTaskVolume: 10,
      difficultyPreference: null,
      preferredLanguage: "ru",
      frequency: "daily",
      deliveryTimeUtc: null,
      timezone: "UTC",
      repeatMode: "no_repeats",
      notificationChannels: [],
      subscriptionStatus: "not_configured",
    };
  }
  return {
    configured: row.subscriptionStatus !== "not_configured",
    preferredFormats: safeParseArray(row.preferredFormatsJson),
    preferredEpochs: safeParseArray(row.preferredEpochsJson),
    preferredCategories: safeParseArray(row.preferredCategoriesJson),
    preferredTopics: safeParseArray(row.preferredTopicsJson),
    dailyTaskVolume: row.dailyTaskVolume,
    difficultyPreference: row.difficultyPreference ?? null,
    preferredLanguage: row.preferredLanguage,
    frequency: row.frequency,
    deliveryTimeUtc: row.deliveryTimeUtc ?? null,
    timezone: row.timezone,
    repeatMode: row.repeatMode,
    notificationChannels: safeParseArray(row.notificationChannelsJson),
    subscriptionStatus: row.subscriptionStatus,
  };
}

export interface UserDirectoryRow {
  id: string;
  displayName: string;
  username: string;
  maskedEmail: string;
  role: string;
  status: string;
  locale: string;
  registeredAt: string;
  lastActivityAt: string | null;
  gamesPlayed: number;
  gamesCompleted: number;
  questionsAnswered: number;
  accuracyPct: number | null;
  knowledgeLevel: KnowledgeLevelSlug;
  knowledgeMasteryPct: number | null;
  preferredFormats: string[];
  explicitFormatsConfigured: boolean;
  favoriteEpoch: string | null;
  primarySegment: UserSegmentSlug;
  segments: UserSegmentSlug[];
  currentStreak: number;
}

export interface UserDirectoryFilters {
  q?: string;
  status?: string;
  segment?: string;
  knowledgeLevel?: string;
  format?: string;
  epoch?: string;
  locale?: string;
  regFrom?: string;
  regTo?: string;
  limit?: number;
  offset?: number;
}

async function loadPersonMetaMap(personIds: string[]) {
  const uniqueIds = [...new Set(personIds.filter(Boolean))];
  const map = new Map<string, { era: string; category: string; difficulty: number }>();
  if (uniqueIds.length === 0) return map;

  // Batch in chunks of 100 to stay well under SQLite variable limits
  for (let i = 0; i < uniqueIds.length; i += 100) {
    const chunk = uniqueIds.slice(i, i + 100);
    const rows = await db
      .select({
        id: persons.id,
        era: persons.era,
        primaryCategory: persons.primaryCategory,
        quizDifficulty: persons.quizDifficulty,
      })
      .from(persons)
      .where(inArray(persons.id, chunk))
      .all();
    for (const r of rows) {
      map.set(r.id, {
        era: r.era,
        category: r.primaryCategory,
        difficulty: r.quizDifficulty,
      });
    }
  }
  return map;
}

export async function getUsersDirectory(filters: UserDirectoryFilters = {}) {
  const refDay = utcDayKey();
  const day7Ago = addUtcDays(refDay, -6);
  const day14Ago = addUtcDays(refDay, -13);
  const limit = Math.max(1, Math.min(100, filters.limit ?? 50));
  const offset = Math.max(0, filters.offset ?? 0);

  const userConds = [];
  if (filters.regFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.regFrom)) {
    userConds.push(gte(users.createdAt, `${filters.regFrom}T00:00:00.000Z`));
  }
  if (filters.regTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.regTo)) {
    userConds.push(lte(users.createdAt, `${filters.regTo}T23:59:59.999Z`));
  }
  if (filters.locale?.trim()) {
    userConds.push(eq(users.preferredLocale, filters.locale.trim()));
  }

  const [{ count: totalAccountsCount }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(users)
    .all();

  const userRows =
    userConds.length > 0
      ? await db
          .select({
            id: users.id,
            email: users.email,
            username: users.username,
            displayName: users.displayName,
            role: users.role,
            status: users.status,
            preferredLocale: users.preferredLocale,
            lastActiveAt: users.lastActiveAt,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(and(...userConds))
          .orderBy(desc(users.createdAt))
          .limit(MAX_DIRECTORY_SCAN_USERS)
          .all()
      : await db
          .select({
            id: users.id,
            email: users.email,
            username: users.username,
            displayName: users.displayName,
            role: users.role,
            status: users.status,
            preferredLocale: users.preferredLocale,
            lastActiveAt: users.lastActiveAt,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.createdAt))
          .limit(MAX_DIRECTORY_SCAN_USERS)
          .all();

  const userIds = userRows.map((u) => u.id);
  const prefsMap = new Map<string, ExplicitPreferencesSnapshot>();
  const sessionsByUser = new Map<
    string,
    Array<{ id: string; mode: string; status: string; startedAt: string; completedAt: string | null }>
  >();
  const answersBySession = new Map<
    string,
    Array<{ questionId: string; personId: string | null; isCorrect: boolean; answeredAt: string }>
  >();
  let allPersonIds: string[] = [];

  if (userIds.length > 0) {
    try {
      const prefRows = await db
        .select()
        .from(userPreferences)
        .where(inArray(userPreferences.userId, userIds))
        .all();
      for (const p of prefRows) {
        prefsMap.set(p.userId, mapPrefsRow(p));
      }
    } catch {
      // Pre-0005 graceful fallback
    }

    const sessRows = await db
      .select({
        id: gameSessions.id,
        userId: gameSessions.userId,
        mode: gameSessions.mode,
        status: gameSessions.status,
        startedAt: gameSessions.startedAt,
        completedAt: gameSessions.completedAt,
      })
      .from(gameSessions)
      .where(inArray(gameSessions.userId, userIds))
      .all();

    for (const s of sessRows) {
      if (!s.userId) continue;
      const list = sessionsByUser.get(s.userId) ?? [];
      list.push(s);
      sessionsByUser.set(s.userId, list);
    }

    const sessionIds = sessRows.map((s) => s.id);
    for (let i = 0; i < sessionIds.length; i += 100) {
      const chunk = sessionIds.slice(i, i + 100);
      const ansRows = await db
        .select({
          sessionId: gameAnswers.sessionId,
          questionId: gameAnswers.questionId,
          personId: gameAnswers.personId,
          isCorrect: gameAnswers.isCorrect,
          answeredAt: gameAnswers.answeredAt,
        })
        .from(gameAnswers)
        .where(inArray(gameAnswers.sessionId, chunk))
        .all();
      for (const a of ansRows) {
        const list = answersBySession.get(a.sessionId) ?? [];
        list.push(a);
        answersBySession.set(a.sessionId, list);
        if (a.personId) allPersonIds.push(a.personId);
      }
    }
  }

  const personMetaMap = await loadPersonMetaMap(allPersonIds);
  const qLower = (filters.q ?? "").trim().toLowerCase();

  const built: UserDirectoryRow[] = userRows.map((u) => {
    const sess = sessionsByUser.get(u.id) ?? [];
    const prefs = mapPrefsRow(null);
    const actualPrefs = prefsMap.get(u.id) ?? prefs;
    const activeDays = new Set<string>();
    const modeCounts = new Map<string, number>();
    let lastActivityAt: string | null = u.lastActiveAt ?? null;
    let gamesCompleted = 0;
    let sessionsLast14 = 0;
    const trustedAnswers: TrustedAnswerSample[] = [];
    const eraCounts = new Map<string, number>();

    for (const s of sess) {
      const d = utcDayKey(s.startedAt);
      activeDays.add(d);
      modeCounts.set(s.mode, (modeCounts.get(s.mode) ?? 0) + 1);
      if (s.status === "completed") gamesCompleted += 1;
      if (d >= day14Ago) sessionsLast14 += 1;
      if (!lastActivityAt || s.startedAt > lastActivityAt) lastActivityAt = s.startedAt;
      if (s.completedAt && (!lastActivityAt || s.completedAt > lastActivityAt)) {
        lastActivityAt = s.completedAt;
      }

      const ansList = answersBySession.get(s.id) ?? [];
      for (const a of ansList) {
        const meta = a.personId ? personMetaMap.get(a.personId) : undefined;
        if (meta?.era) eraCounts.set(meta.era, (eraCounts.get(meta.era) ?? 0) + 1);
        trustedAnswers.push({
          questionId: a.questionId,
          isCorrect: Boolean(a.isCorrect),
          difficulty: meta?.difficulty ?? null,
          era: meta?.era ?? null,
          category: meta?.category ?? null,
          answeredAt: a.answeredAt,
        });
      }
    }

    const knowledge = evaluateKnowledgeLevel(trustedAnswers);
    const activeDaysLast7 = [...activeDays].filter((d) => d >= day7Ago && d <= refDay).length;
    const segs = classifyUserSegments({
      registeredDay: utcDayKey(u.createdAt),
      lastActiveDay: lastActivityAt ? utcDayKey(lastActivityAt) : null,
      activeDaysLast7,
      sessionsLast14,
      totalSessionsStarted: sess.length,
      uniqueTrustedQuestions: knowledge.uniqueQuestions,
      epochsCovered: knowledge.epochsCovered,
      knowledgeLevel: knowledge.level,
      refDay,
    });

    const streaks = computeDailyStreaks(activeDays, refDay);
    const inferredFormats = [...modeCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([m]) => m);
    const favoriteEpoch =
      [...eraCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      id: u.id,
      displayName: u.displayName,
      username: u.username,
      maskedEmail: maskEmail(u.email),
      role: u.role,
      status: u.status || "active",
      locale: u.preferredLocale,
      registeredAt: u.createdAt,
      lastActivityAt,
      gamesPlayed: sess.length,
      gamesCompleted,
      questionsAnswered: trustedAnswers.length,
      accuracyPct: knowledge.rawAccuracyPct,
      knowledgeLevel: knowledge.level,
      knowledgeMasteryPct: knowledge.weightedMasteryPct,
      preferredFormats:
        actualPrefs.preferredFormats.length > 0 ? actualPrefs.preferredFormats : inferredFormats,
      explicitFormatsConfigured: actualPrefs.preferredFormats.length > 0,
      favoriteEpoch,
      primarySegment: segs.primary,
      segments: segs.all,
      currentStreak: streaks.currentStreak,
    };
  });

  // Apply post-aggregation filters
  const filtered = built.filter((row) => {
    if (qLower) {
      const hay = `${row.id} ${row.displayName} ${row.username} ${row.maskedEmail}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    if (filters.status && filters.status !== "all" && row.status !== filters.status) return false;
    if (
      filters.segment &&
      filters.segment !== "all" &&
      !row.segments.includes(filters.segment as UserSegmentSlug)
    ) {
      return false;
    }
    if (
      filters.knowledgeLevel &&
      filters.knowledgeLevel !== "all" &&
      row.knowledgeLevel !== filters.knowledgeLevel
    ) {
      return false;
    }
    if (
      filters.format &&
      filters.format !== "all" &&
      !row.preferredFormats.includes(filters.format)
    ) {
      return false;
    }
    if (filters.epoch && filters.epoch !== "all" && row.favoriteEpoch !== filters.epoch) {
      return false;
    }
    return true;
  });

  return {
    meta: {
      totalAccounts: totalAccountsCount,
      scannedUsers: userRows.length,
      cappedAt: MAX_DIRECTORY_SCAN_USERS,
      filteredTotal: filtered.length,
      limit,
      offset,
      refDay,
      rubricAttemptsExcluded: true,
      estimatedRowsRead:
        userRows.length +
        prefsMap.size +
        [...sessionsByUser.values()].reduce((s, l) => s + l.length, 0) +
        [...answersBySession.values()].reduce((s, l) => s + l.length, 0) +
        personMetaMap.size,
    },
    items: filtered.slice(offset, offset + limit),
    facets: {
      epochs: [...JHQ_EPOCHS],
      categories: [...JHQ_CATEGORIES],
      segments: USER_SEGMENT_DEFINITIONS,
    },
  };
}

export async function getIndividualUserProfile(userId: string) {
  const refDay = utcDayKey();
  const day7Ago = addUtcDays(refDay, -6);
  const day14Ago = addUtcDays(refDay, -13);

  const user = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      displayName: users.displayName,
      role: users.role,
      status: users.status,
      preferredLocale: users.preferredLocale,
      lastActiveAt: users.lastActiveAt,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .get();

  if (!user) return null;

  let prefRow: typeof userPreferences.$inferSelect | undefined;
  try {
    prefRow = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .get();
  } catch {
    prefRow = undefined;
  }

  const sessRows = await db
    .select({
      id: gameSessions.id,
      mode: gameSessions.mode,
      status: gameSessions.status,
      score: gameSessions.score,
      maxScore: gameSessions.maxScore,
      correctCount: gameSessions.correctCount,
      totalQuestions: gameSessions.totalQuestions,
      startedAt: gameSessions.startedAt,
      completedAt: gameSessions.completedAt,
    })
    .from(gameSessions)
    .where(eq(gameSessions.userId, userId))
    .orderBy(desc(gameSessions.startedAt))
    .limit(200)
    .all();

  const sessionIds = sessRows.map((s) => s.id);
  const rawAnswers: Array<{
    sessionId: string;
    questionId: string;
    personId: string | null;
    isCorrect: boolean;
    pointsAwarded: number;
    timeMs: number;
    answeredAt: string;
  }> = [];

  for (let i = 0; i < sessionIds.length; i += 100) {
    const chunk = sessionIds.slice(i, i + 100);
    const ans = await db
      .select({
        sessionId: gameAnswers.sessionId,
        questionId: gameAnswers.questionId,
        personId: gameAnswers.personId,
        isCorrect: gameAnswers.isCorrect,
        pointsAwarded: gameAnswers.pointsAwarded,
        timeMs: gameAnswers.timeMs,
        answeredAt: gameAnswers.answeredAt,
      })
      .from(gameAnswers)
      .where(inArray(gameAnswers.sessionId, chunk))
      .all();
    rawAnswers.push(...ans);
  }

  const [{ count: collectionCount }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(userCollection)
    .where(eq(userCollection.userId, userId))
    .all();

  const personMetaMap = await loadPersonMetaMap(
    rawAnswers.map((a) => a.personId ?? "").filter(Boolean)
  );

  // Build trusted answer samples + epoch/category/month stats
  const trustedAnswers: TrustedAnswerSample[] = [];
  const epochStats = new Map<string, { total: number; correct: number }>();
  const catStats = new Map<string, { total: number; correct: number }>();
  const monthlyStats = new Map<string, { total: number; correct: number }>();
  const diffStats = new Map<number, { total: number; correct: number }>();

  for (const a of rawAnswers) {
    const meta = a.personId ? personMetaMap.get(a.personId) : undefined;
    trustedAnswers.push({
      questionId: a.questionId,
      isCorrect: Boolean(a.isCorrect),
      difficulty: meta?.difficulty ?? null,
      era: meta?.era ?? null,
      category: meta?.category ?? null,
      answeredAt: a.answeredAt,
    });
    if (meta?.era) {
      const e = epochStats.get(meta.era) ?? { total: 0, correct: 0 };
      e.total += 1;
      if (a.isCorrect) e.correct += 1;
      epochStats.set(meta.era, e);
    }
    if (meta?.category) {
      const c = catStats.get(meta.category) ?? { total: 0, correct: 0 };
      c.total += 1;
      if (a.isCorrect) c.correct += 1;
      catStats.set(meta.category, c);
    }
    if (meta?.difficulty) {
      const d = diffStats.get(meta.difficulty) ?? { total: 0, correct: 0 };
      d.total += 1;
      if (a.isCorrect) d.correct += 1;
      diffStats.set(meta.difficulty, d);
    }
    const month = a.answeredAt.slice(0, 7);
    const m = monthlyStats.get(month) ?? { total: 0, correct: 0 };
    m.total += 1;
    if (a.isCorrect) m.correct += 1;
    monthlyStats.set(month, m);
  }

  const knowledge: KnowledgeEvaluation = evaluateKnowledgeLevel(trustedAnswers);

  // Per-format behavioral breakdown
  const formatMap = new Map<
    string,
    { started: number; completed: number; abandoned: number; correct: number; totalQ: number }
  >();
  const activeDays = new Set<string>();
  let completedDurationSum = 0;
  let completedDurationCount = 0;
  let sessionsLast14 = 0;
  let lastActivityAt: string | null = user.lastActiveAt ?? null;
  let totalPoints = 0;

  for (const s of sessRows) {
    const day = utcDayKey(s.startedAt);
    activeDays.add(day);
    if (day >= day14Ago) sessionsLast14 += 1;
    if (!lastActivityAt || s.startedAt > lastActivityAt) lastActivityAt = s.startedAt;
    if (s.completedAt && (!lastActivityAt || s.completedAt > lastActivityAt)) {
      lastActivityAt = s.completedAt;
    }
    totalPoints += s.score;

    const entry = formatMap.get(s.mode) ?? {
      started: 0,
      completed: 0,
      abandoned: 0,
      correct: 0,
      totalQ: 0,
    };
    entry.started += 1;
    if (s.status === "completed") {
      entry.completed += 1;
      if (s.completedAt) {
        const ms = new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime();
        if (Number.isFinite(ms) && ms > 0 && ms <= 4 * 60 * 60 * 1000) {
          completedDurationSum += ms;
          completedDurationCount += 1;
        }
      }
    } else if (s.status === "abandoned") {
      entry.abandoned += 1;
    }
    entry.correct += s.correctCount;
    entry.totalQ += s.totalQuestions;
    formatMap.set(s.mode, entry);
  }

  const activeDaysLast7 = [...activeDays].filter((d) => d >= day7Ago && d <= refDay).length;
  const streaks = computeDailyStreaks(activeDays, refDay);
  const segments = classifyUserSegments({
    registeredDay: utcDayKey(user.createdAt),
    lastActiveDay: lastActivityAt ? utcDayKey(lastActivityAt) : null,
    activeDaysLast7,
    sessionsLast14,
    totalSessionsStarted: sessRows.length,
    uniqueTrustedQuestions: knowledge.uniqueQuestions,
    epochsCovered: knowledge.epochsCovered,
    knowledgeLevel: knowledge.level,
    refDay,
  });

  const topicBreakdown = [...catStats.entries()]
    .map(([category, v]) => ({
      category,
      total: v.total,
      correct: v.correct,
      accuracyPct: v.total > 0 ? round1((v.correct / v.total) * 100) : null,
    }))
    .sort((a, b) => b.total - a.total);

  const epochBreakdown = JHQ_EPOCHS.map((era) => {
    const v = epochStats.get(era) ?? { total: 0, correct: 0 };
    return {
      era,
      total: v.total,
      correct: v.correct,
      accuracyPct: v.total > 0 ? round1((v.correct / v.total) * 100) : null,
    };
  });

  const sufficientEpochs = epochBreakdown.filter((e) => e.total >= 3 && e.accuracyPct !== null);
  const strongestTopics = [...sufficientEpochs]
    .sort((a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0))
    .slice(0, 3);
  const strongestSet = new Set(strongestTopics.map((e) => e.era));
  const weakestTopics = [...sufficientEpochs]
    .filter((e) => !strongestSet.has(e.era) || (e.accuracyPct ?? 100) < 60)
    .sort((a, b) => (a.accuracyPct ?? 0) - (b.accuracyPct ?? 0))
    .slice(0, 3);

  const cohortDay = utcDayKey(user.createdAt);
  const retention = computeCohortRetention(
    [{ actorKey: user.id, cohortDay, activeDays }],
    refDay
  );

  // Simple milestone achievements derived strictly from verified DB data
  const completedTotal = sessRows.filter((s) => s.status === "completed").length;
  const achievements = [
    { id: "first_game", earned: sessRows.length >= 1, value: sessRows.length, target: 1 },
    { id: "games_5", earned: completedTotal >= 5, value: completedTotal, target: 5 },
    { id: "streak_3", earned: streaks.bestStreak >= 3, value: streaks.bestStreak, target: 3 },
    { id: "cards_10", earned: collectionCount >= 10, value: collectionCount, target: 10 },
    {
      id: "epochs_4",
      earned: knowledge.epochsCovered >= 4,
      value: knowledge.epochsCovered,
      target: 4,
    },
  ];

  const daysRegistered = Math.max(
    1,
    Math.floor((Date.now() - new Date(user.createdAt).getTime()) / 86_400_000) + 1
  );
  const sessionsPerWeek = round1((sessRows.length / daysRegistered) * 7);

  return {
    basic: {
      id: user.id,
      displayName: user.displayName,
      username: user.username,
      maskedEmail: maskEmail(user.email),
      role: user.role,
      status: user.status || "active",
      locale: user.preferredLocale,
      registeredAt: user.createdAt,
      lastActivityAt,
      primarySegment: segments.primary,
      segments: segments.all,
    },
    learning: {
      knowledge,
      gates: KNOWLEDGE_GATES,
      epochBreakdown,
      topicBreakdown,
      strongestTopics,
      weakestTopics,
      difficultyProgression: [1, 2, 3, 4, 5].map((d) => {
        const v = diffStats.get(d) ?? { total: 0, correct: 0 };
        return {
          difficulty: d,
          total: v.total,
          accuracyPct: v.total > 0 ? round1((v.correct / v.total) * 100) : null,
        };
      }),
      monthlyProgress: [...monthlyStats.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([month, v]) => ({
          month,
          total: v.total,
          accuracyPct: v.total > 0 ? round1((v.correct / v.total) * 100) : null,
        })),
      rubricAttemptsExcluded: true,
    },
    preferences: {
      explicit: mapPrefsRow(prefRow),
      inferredModes: [...formatMap.entries()]
        .map(([mode, v]) => ({
          mode,
          started: v.started,
          completed: v.completed,
          abandoned: v.abandoned,
          completionRatePct: v.started > 0 ? round1((v.completed / v.started) * 100) : null,
          accuracyPct: v.totalQ > 0 ? round1((v.correct / v.totalQ) * 100) : null,
        }))
        .sort((a, b) => b.started - a.started),
    },
    activity: {
      gamesPlayed: sessRows.length,
      gamesCompleted: completedTotal,
      dailyChallengesCompleted: sessRows.filter(
        (s) => s.mode === "daily" && s.status === "completed"
      ).length,
      questionsAnswered: rawAnswers.length,
      incorrectAnswers: rawAnswers.filter((a) => !a.isCorrect).length,
      totalScorePoints: totalPoints,
      collectionCardsUnlocked: collectionCount,
      currentStreak: streaks.currentStreak,
      bestStreak: streaks.bestStreak,
      achievements,
      recentSessions: sessRows.slice(0, 20),
    },
    engagement: {
      sessionsPerWeek,
      avgSessionDurationSec:
        completedDurationCount > 0
          ? round1(completedDurationSum / completedDurationCount / 1000)
          : null,
      activeDaysCount: activeDays.size,
      cohortWeekStart: utcWeekStartMonday(cohortDay),
      retention: retention.overall,
    },
  };
}

export async function getIntelligenceOverview() {
  const refDay = utcDayKey();
  const day7Ago = addUtcDays(refDay, -6);
  const day14Ago = addUtcDays(refDay, -13);

  // Bounded content inventory by epoch & category & difficulty (indexed GROUP BY)
  const [
    riddleDiffByEra,
    personCountsByEra,
    personCountsByCat,
    userRows,
    recentSessions,
  ] = await Promise.all([
    db
      .select({
        era: persons.era,
        difficulty: riddles.difficulty,
        count: sql<number>`count(*)`,
      })
      .from(riddles)
      .innerJoin(persons, eq(riddles.personId, persons.id))
      .where(eq(riddles.publicationStatus, "published"))
      .groupBy(persons.era, riddles.difficulty)
      .all(),

    db
      .select({
        era: persons.era,
        count: sql<number>`count(*)`,
      })
      .from(persons)
      .where(eq(persons.publicationStatus, "published"))
      .groupBy(persons.era)
      .all(),

    db
      .select({
        category: persons.primaryCategory,
        count: sql<number>`count(*)`,
      })
      .from(persons)
      .where(eq(persons.publicationStatus, "published"))
      .groupBy(persons.primaryCategory)
      .all(),

    db
      .select({
        id: users.id,
        createdAt: users.createdAt,
        lastActiveAt: users.lastActiveAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(500)
      .all(),

    // Bounded recent session sample (max 2000 rows, indexed by started_at)
    db
      .select({
        id: gameSessions.id,
        userId: gameSessions.userId,
        guestToken: gameSessions.guestToken,
        mode: gameSessions.mode,
        status: gameSessions.status,
        startedAt: gameSessions.startedAt,
      })
      .from(gameSessions)
      .orderBy(desc(gameSessions.startedAt))
      .limit(2000)
      .all(),
  ]);

  let prefRows: Array<typeof userPreferences.$inferSelect> = [];
  try {
    prefRows = await db.select().from(userPreferences).limit(500).all();
  } catch {
    prefRows = [];
  }

  const sessionIds = recentSessions.map((s) => s.id);
  const answerRows: Array<{
    sessionId: string;
    questionId: string;
    personId: string | null;
    isCorrect: boolean;
    answeredAt: string;
  }> = [];

  for (let i = 0; i < sessionIds.length; i += 100) {
    const chunk = sessionIds.slice(i, i + 100);
    const rows = await db
      .select({
        sessionId: gameAnswers.sessionId,
        questionId: gameAnswers.questionId,
        personId: gameAnswers.personId,
        isCorrect: gameAnswers.isCorrect,
        answeredAt: gameAnswers.answeredAt,
      })
      .from(gameAnswers)
      .where(inArray(gameAnswers.sessionId, chunk))
      .all();
    answerRows.push(...rows);
  }

  const personMetaMap = await loadPersonMetaMap(
    answerRows.map((a) => a.personId ?? "").filter(Boolean)
  );
  const sessionById = new Map(recentSessions.map((s) => [s.id, s]));

  // Group answers by registered user for 5-tier knowledge distribution
  const answersByUser = new Map<string, TrustedAnswerSample[]>();
  const epochPerf = new Map<string, { answered: number; correct: number }>();
  const catPerf = new Map<string, { answered: number; correct: number }>();
  const monthlyPerf = new Map<string, { answered: number; correct: number }>();

  for (const a of answerRows) {
    const meta = a.personId ? personMetaMap.get(a.personId) : undefined;
    const sess = sessionById.get(a.sessionId);
    if (sess?.userId) {
      const list = answersByUser.get(sess.userId) ?? [];
      list.push({
        questionId: a.questionId,
        isCorrect: Boolean(a.isCorrect),
        difficulty: meta?.difficulty ?? null,
        era: meta?.era ?? null,
        category: meta?.category ?? null,
        answeredAt: a.answeredAt,
      });
      answersByUser.set(sess.userId, list);
    }

    if (meta?.era) {
      const e = epochPerf.get(meta.era) ?? { answered: 0, correct: 0 };
      e.answered += 1;
      if (a.isCorrect) e.correct += 1;
      epochPerf.set(meta.era, e);
    }
    if (meta?.category) {
      const c = catPerf.get(meta.category) ?? { answered: 0, correct: 0 };
      c.answered += 1;
      if (a.isCorrect) c.correct += 1;
      catPerf.set(meta.category, c);
    }
    const month = a.answeredAt.slice(0, 7);
    const m = monthlyPerf.get(month) ?? { answered: 0, correct: 0 };
    m.answered += 1;
    if (a.isCorrect) m.correct += 1;
    monthlyPerf.set(month, m);
  }

  // Knowledge distribution & segment counts across registered users
  const levelCounts: Record<KnowledgeLevelSlug, number> = {
    beginner: 0,
    explorer: 0,
    student: 0,
    historian: 0,
    expert: 0,
    insufficient_data: 0,
  };
  const segmentCounts: Record<UserSegmentSlug, number> = {
    new_user: 0,
    active_player: 0,
    daily_player: 0,
    casual_player: 0,
    learning_enthusiast: 0,
    high_knowledge: 0,
    at_risk: 0,
    dormant: 0,
  };

  const userSessionsMap = new Map<string, typeof recentSessions>();
  for (const s of recentSessions) {
    if (!s.userId) continue;
    const l = userSessionsMap.get(s.userId) ?? [];
    l.push(s);
    userSessionsMap.set(s.userId, l);
  }

  const cohortActors: ActorActivityHistory[] = [];
  for (const u of userRows) {
    const uAns = answersByUser.get(u.id) ?? [];
    const evalResult = evaluateKnowledgeLevel(uAns);
    levelCounts[evalResult.level] += 1;

    const uSess = userSessionsMap.get(u.id) ?? [];
    const activeDays = new Set<string>();
    let sessionsLast14 = 0;
    let lastActiveDay: string | null = u.lastActiveAt ? utcDayKey(u.lastActiveAt) : null;
    for (const s of uSess) {
      const d = utcDayKey(s.startedAt);
      activeDays.add(d);
      if (d >= day14Ago) sessionsLast14 += 1;
      if (!lastActiveDay || d > lastActiveDay) lastActiveDay = d;
    }

    const activeDaysLast7 = [...activeDays].filter((d) => d >= day7Ago && d <= refDay).length;
    const segs = classifyUserSegments({
      registeredDay: utcDayKey(u.createdAt),
      lastActiveDay,
      activeDaysLast7,
      sessionsLast14,
      totalSessionsStarted: uSess.length,
      uniqueTrustedQuestions: evalResult.uniqueQuestions,
      epochsCovered: evalResult.epochsCovered,
      knowledgeLevel: evalResult.level,
      refDay,
    });
    for (const seg of segs.all) segmentCounts[seg] += 1;

    const regDay = utcDayKey(u.createdAt);
    activeDays.add(regDay);
    cohortActors.push({ actorKey: u.id, cohortDay: regDay, activeDays });
  }

  // 6-Epoch Heatmap
  const personsByEraMap = new Map(personCountsByEra.map((r) => [r.era, r.count]));
  const diffMatrix = new Map<string, Record<number, number>>();
  for (const r of riddleDiffByEra) {
    const obj = diffMatrix.get(r.era) ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    obj[r.difficulty] = r.count;
    diffMatrix.set(r.era, obj);
  }
  const epochHeatmap = JHQ_EPOCHS.map((era) => {
    const mix = diffMatrix.get(era) ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const availableRiddles = Object.values(mix).reduce((s, n) => s + n, 0);
    const perf = epochPerf.get(era) ?? { answered: 0, correct: 0 };
    return {
      era,
      availablePersons: personsByEraMap.get(era) ?? 0,
      availableRiddles,
      answered: perf.answered,
      correct: perf.correct,
      accuracyPct: perf.answered > 0 ? round1((perf.correct / perf.answered) * 100) : null,
      difficultyMix: mix,
    };
  });

  // 8-Category Topic Intelligence
  const personsByCatMap = new Map(personCountsByCat.map((r) => [r.category, r.count]));
  const topicIntelligence = JHQ_CATEGORIES.map((category) => {
    const perf = catPerf.get(category) ?? { answered: 0, correct: 0 };
    return {
      category,
      availablePersons: personsByCatMap.get(category) ?? 0,
      answered: perf.answered,
      correct: perf.correct,
      accuracyPct: perf.answered > 0 ? round1((perf.correct / perf.answered) * 100) : null,
    };
  });

  // Explicit preferences vs inferred behavioral format interest
  const explicitFormatCounts = new Map<string, number>();
  const explicitEpochCounts = new Map<string, number>();
  for (const p of prefRows) {
    if (p.subscriptionStatus === "not_configured") continue;
    for (const f of safeParseArray(p.preferredFormatsJson)) {
      explicitFormatCounts.set(f, (explicitFormatCounts.get(f) ?? 0) + 1);
    }
    for (const e of safeParseArray(p.preferredEpochsJson)) {
      explicitEpochCounts.set(e, (explicitEpochCounts.get(e) ?? 0) + 1);
    }
  }
  const inferredModeCounts = new Map<string, number>();
  for (const s of recentSessions) {
    inferredModeCounts.set(s.mode, (inferredModeCounts.get(s.mode) ?? 0) + 1);
  }

  const retention = computeCohortRetention(cohortActors, refDay);

  return {
    meta: {
      refDay,
      usersAnalyzed: userRows.length,
      sessionsSampled: recentSessions.length,
      answersSampled: answerRows.length,
      rubricAttemptsExcluded: true,
      explicitPrefsCount: prefRows.filter((p) => p.subscriptionStatus !== "not_configured").length,
      estimatedRowsRead:
        riddleDiffByEra.length +
        personCountsByEra.length +
        personCountsByCat.length +
        userRows.length +
        recentSessions.length +
        answerRows.length +
        personMetaMap.size +
        prefRows.length,
    },
    knowledge: {
      distribution: levelCounts,
      gates: KNOWLEDGE_GATES,
      note: "proposed_initial_thresholds_not_verified_educational_standards",
    },
    epochHeatmap,
    topicIntelligence,
    preferencesComparison: {
      explicitFormats: [...explicitFormatCounts.entries()]
        .map(([format, count]) => ({ format, count }))
        .sort((a, b) => b.count - a.count),
      explicitEpochs: [...explicitEpochCounts.entries()]
        .map(([era, count]) => ({ era, count }))
        .sort((a, b) => b.count - a.count),
      inferredModes: [...inferredModeCounts.entries()]
        .map(([mode, sessions]) => ({ mode, sessions }))
        .sort((a, b) => b.sessions - a.sessions),
    },
    monthlyProgression: [...monthlyPerf.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({
        month,
        answered: v.answered,
        accuracyPct: v.answered > 0 ? round1((v.correct / v.answered) * 100) : null,
      })),
    segments: USER_SEGMENT_DEFINITIONS.map((def) => ({
      ...def,
      count: segmentCounts[def.slug],
    })),
    retention,
  };
}
