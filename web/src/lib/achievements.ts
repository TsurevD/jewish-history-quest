import { asc, desc, eq } from "drizzle-orm";
import { db, gameAnswers, gameSessions, persons, userCollection } from "@/db";
import { CATEGORY_LIST, ERA_ORDER, RARITY_ORDER } from "@/lib/persons-repo";

export type AchievementTier = "bronze" | "silver" | "gold" | "legend";

export interface AchievementProgress {
  id: string;
  title: string;
  description: string;
  tier: AchievementTier;
  current: number;
  target: number;
  unlocked: boolean;
  progressPct: number;
}

export interface ExplorerRank {
  level: number;
  title: string;
  subtitle: string;
  xp: number;
  currentTierMinXp: number;
  nextTierXp: number | null;
  progressPct: number;
}

export interface ModePerformanceSummary {
  mode: string;
  label: string;
  gamesCompleted: number;
  totalScore: number;
  bestScore: number;
  accuracyPct: number;
}

export interface EraCollectionProgress {
  era: string;
  collected: number;
  total: number;
  pct: number;
}

export interface RecentUnlockedCard {
  personId: string;
  fullName: string;
  era: string;
  primaryCategory: string;
  rarity: string;
  unlockedAt: string;
}

export interface PlayerCabinetSummary {
  totalScore: number;
  completedGames: number;
  totalCorrect: number;
  totalQuestions: number;
  accuracyPct: number;
  bestStreak: number;
  cardsCollected: number;
  totalPublishedCards: number;
  rank: ExplorerRank;
  achievements: AchievementProgress[];
  unlockedAchievementsCount: number;
  modeStats: ModePerformanceSummary[];
  eraProgress: EraCollectionProgress[];
  rarityCounts: Record<string, number>;
  recentCards: RecentUnlockedCard[];
}

export const MODE_LABELS: Record<string, string> = {
  classic: "Классическая викторина",
  blitz: "Блиц-выживание",
  daily: "Испытание дня",
  detective: "Исторический детектив",
  timeline: "Машина времени",
  who_among_them: "Кто из них?",
  geo: "География открытий",
  pilot_quest: "Сюжетные квесты",
  wheel: "Поле чудес",
};

const RANK_LADDER: Array<{ level: number; minXp: number; title: string; subtitle: string }> = [
  {
    level: 1,
    minXp: 0,
    title: "Слушатель архива",
    subtitle: "Знакомство с историческими хрониками и первыми биографиями",
  },
  {
    level: 2,
    minXp: 600,
    title: "Искатель хроник",
    subtitle: "Уверенное ориентирование в эпохах, открытиях и источниках",
  },
  {
    level: 3,
    minXp: 1800,
    title: "Хранитель свитков",
    subtitle: "Глубокое знание редких фактов, географии и дедуктивных улик",
  },
  {
    level: 4,
    minXp: 4000,
    title: "Исследователь эпох",
    subtitle: "Мастерское сопоставление биографий от Античности до XXI века",
  },
  {
    level: 5,
    minXp: 8000,
    title: "Магистр истории",
    subtitle: "Выдающаяся коллекция карточек и победы в сложных режимах",
  },
  {
    level: 6,
    minXp: 15000,
    title: "Архивариус цивилизации",
    subtitle: "Высший исследовательский титул платформы Jewish History Quest",
  },
];

export function computeExplorerRank(xp: number): ExplorerRank {
  let idx = 0;
  for (let i = 0; i < RANK_LADDER.length; i++) {
    if (xp >= RANK_LADDER[i].minXp) idx = i;
  }
  const cur = RANK_LADDER[idx];
  const next = RANK_LADDER[idx + 1] ?? null;
  const progressPct = next
    ? Math.min(
        100,
        Math.round(((xp - cur.minXp) / Math.max(1, next.minXp - cur.minXp)) * 100)
      )
    : 100;

  return {
    level: cur.level,
    title: cur.title,
    subtitle: cur.subtitle,
    xp,
    currentTierMinXp: cur.minXp,
    nextTierXp: next ? next.minXp : null,
    progressPct,
  };
}

function buildAchievement(
  id: string,
  title: string,
  description: string,
  tier: AchievementTier,
  current: number,
  target: number
): AchievementProgress {
  const clamped = Math.max(0, current);
  const unlocked = clamped >= target;
  const progressPct = Math.min(100, Math.round((clamped / Math.max(1, target)) * 100));
  return {
    id,
    title,
    description,
    tier,
    current: clamped,
    target,
    unlocked,
    progressPct,
  };
}

export function getPlayerCabinetSummary(params: {
  userId?: string | null;
  guestToken?: string | null;
}): PlayerCabinetSummary {
  const { userId, guestToken } = params;

  const publishedPersons = db
    .select({
      id: persons.id,
      fullName: persons.fullName,
      era: persons.era,
      primaryCategory: persons.primaryCategory,
    })
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .all();

  const personMap = new Map(publishedPersons.map((p) => [p.id, p]));
  const totalByEra = new Map<string, number>();
  for (const p of publishedPersons) {
    totalByEra.set(p.era, (totalByEra.get(p.era) ?? 0) + 1);
  }

  const sessions = userId
    ? db
        .select()
        .from(gameSessions)
        .where(eq(gameSessions.userId, userId))
        .orderBy(desc(gameSessions.startedAt))
        .all()
    : guestToken
      ? db
          .select()
          .from(gameSessions)
          .where(eq(gameSessions.guestToken, guestToken))
          .orderBy(desc(gameSessions.startedAt))
          .all()
      : [];

  const ownerKey = userId
    ? `user:${userId}`
    : guestToken
      ? `guest:${guestToken}`
      : null;

  const cards = ownerKey
    ? db
        .select()
        .from(userCollection)
        .where(eq(userCollection.ownerKey, ownerKey))
        .orderBy(desc(userCollection.unlockedAt))
        .all()
    : [];

  const rawCompleted = [...sessions]
    .filter((s) => s.status === "completed")
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  // Only the first completed Daily Challenge per UTC date counts toward official score, XP & achievements
  const seenDailyDates = new Set<string>();
  const completed = rawCompleted.filter((s) => {
    if (s.mode !== "daily") return true;
    let dKey = s.startedAt.slice(0, 10);
    try {
      const cfg = JSON.parse(s.configJson) as { dailyDate?: string };
      if (cfg.dailyDate) dKey = cfg.dailyDate;
    } catch {
      // ignore
    }
    if (seenDailyDates.has(dKey)) return false;
    seenDailyDates.add(dKey);
    return true;
  });

  const answeredCountOf = (s: (typeof completed)[number]) =>
    s.currentIndex > 0 ? Math.min(s.currentIndex, s.totalQuestions) : s.totalQuestions;

  const totalScore = completed.reduce((acc, s) => acc + s.score, 0);
  const totalCorrect = completed.reduce((acc, s) => acc + s.correctCount, 0);
  const totalQuestions = completed.reduce((acc, s) => acc + answeredCountOf(s), 0);
  const accuracyPct =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  // Fetch all answers across player's sessions via JOIN (no 200-session truncation)
  const answers = userId
    ? db
        .select({
          sessionId: gameAnswers.sessionId,
          questionId: gameAnswers.questionId,
          isCorrect: gameAnswers.isCorrect,
          hintsUsed: gameAnswers.hintsUsed,
          questionIndex: gameAnswers.questionIndex,
        })
        .from(gameAnswers)
        .innerJoin(gameSessions, eq(gameAnswers.sessionId, gameSessions.id))
        .where(eq(gameSessions.userId, userId))
        .orderBy(asc(gameAnswers.answeredAt), asc(gameAnswers.questionIndex))
        .all()
    : guestToken
      ? db
          .select({
            sessionId: gameAnswers.sessionId,
            questionId: gameAnswers.questionId,
            isCorrect: gameAnswers.isCorrect,
            hintsUsed: gameAnswers.hintsUsed,
            questionIndex: gameAnswers.questionIndex,
          })
          .from(gameAnswers)
          .innerJoin(gameSessions, eq(gameAnswers.sessionId, gameSessions.id))
          .where(eq(gameSessions.guestToken, guestToken))
          .orderBy(asc(gameAnswers.answeredAt), asc(gameAnswers.questionIndex))
          .all()
      : [];

  const validSessionIds = new Set([
    ...completed.map((s) => s.id),
    ...sessions.filter((s) => s.status !== "completed").map((s) => s.id),
  ]);

  let bestStreak = 0;
  let curStreak = 0;
  let pureDetectiveWins = 0;
  let flawlessTimelines = 0;
  let completedQuestsAnswers = 0;

  for (const a of answers) {
    if (!validSessionIds.has(a.sessionId)) continue;
    if (a.isCorrect) {
      curStreak += 1;
      if (curStreak > bestStreak) bestStreak = curStreak;
      if (a.questionId.includes("DET-") && a.hintsUsed === 0) {
        pureDetectiveWins += 1;
      }
      if (a.questionId.includes("TIME-") || a.questionId.endsWith("-TIME")) {
        flawlessTimelines += 1;
      }
      if (a.questionId.startsWith("QUEST-")) {
        completedQuestsAnswers += 1;
      }
    } else {
      curStreak = 0;
    }
  }

  // Per-mode breakdown
  const modeBuckets = new Map<
    string,
    { games: number; score: number; best: number; correct: number; totalQ: number }
  >();
  for (const s of completed) {
    const cur = modeBuckets.get(s.mode) ?? {
      games: 0,
      score: 0,
      best: 0,
      correct: 0,
      totalQ: 0,
    };
    cur.games += 1;
    cur.score += s.score;
    cur.best = Math.max(cur.best, s.score);
    cur.correct += s.correctCount;
    cur.totalQ += answeredCountOf(s);
    modeBuckets.set(s.mode, cur);
  }

  const modeStats: ModePerformanceSummary[] = Object.keys(MODE_LABELS).map((mode) => {
    const b = modeBuckets.get(mode);
    return {
      mode,
      label: MODE_LABELS[mode],
      gamesCompleted: b?.games ?? 0,
      totalScore: b?.score ?? 0,
      bestScore: b?.best ?? 0,
      accuracyPct: b && b.totalQ > 0 ? Math.round((b.correct / b.totalQ) * 100) : 0,
    };
  });

  // Collection era, category & rarity coverage
  const collectedByEra = new Map<string, number>();
  const collectedCategories = new Set<string>();
  const rarityCounts: Record<string, number> = {};
  for (const r of RARITY_ORDER) rarityCounts[r] = 0;

  const recentCards: RecentUnlockedCard[] = [];
  for (const c of cards) {
    rarityCounts[c.rarity] = (rarityCounts[c.rarity] ?? 0) + 1;
    const p = personMap.get(c.personId);
    if (p) {
      collectedByEra.set(p.era, (collectedByEra.get(p.era) ?? 0) + 1);
      collectedCategories.add(p.primaryCategory);
      if (recentCards.length < 8) {
        recentCards.push({
          personId: c.personId,
          fullName: p.fullName,
          era: p.era,
          primaryCategory: p.primaryCategory,
          rarity: c.rarity,
          unlockedAt: c.unlockedAt,
        });
      }
    }
  }

  const eraProgress: EraCollectionProgress[] = ERA_ORDER.map((era) => {
    const collected = collectedByEra.get(era) ?? 0;
    const total = totalByEra.get(era) ?? 0;
    return {
      era,
      collected,
      total,
      pct: total > 0 ? Math.round((collected / total) * 100) : 0,
    };
  });

  const perfectGames = completed.filter(
    (s) => s.totalQuestions >= 5 && s.correctCount === s.totalQuestions
  ).length;
  const distinctModesPlayed = [...modeBuckets.entries()].filter(
    ([, v]) => v.games > 0
  ).length;
  const bestBlitzScore = modeBuckets.get("blitz")?.best ?? 0;
  const dailyCompleted = modeBuckets.get("daily")?.games ?? 0;
  const geoCompleted = modeBuckets.get("geo")?.games ?? 0;
  const erasCoveredCount = eraProgress.filter((e) => e.collected > 0).length;
  const categoriesCoveredCount = CATEGORY_LIST.filter((c) =>
    collectedCategories.has(c)
  ).length;
  const archivalRarities = rarityCounts["Архивная редкость"] ?? 0;

  const achievements: AchievementProgress[] = [
    buildAchievement(
      "first_game",
      "Первый шаг в архив",
      "Завершить первую игровую партию в любом режиме",
      "bronze",
      completed.length,
      1
    ),
    buildAchievement(
      "daily_chronicler",
      "Ежедневный хроникёр",
      "Пройти режим «Испытание дня»",
      "bronze",
      dailyCompleted,
      1
    ),
    buildAchievement(
      "geo_explorer",
      "Картограф диаспоры",
      "Завершить партию в режиме «География открытий»",
      "bronze",
      geoCompleted,
      1
    ),
    buildAchievement(
      "timeline_win",
      "Повелитель хронологии",
      "Безошибочно выстроить цепочку эпох в «Машине времени»",
      "bronze",
      flawlessTimelines,
      1
    ),
    buildAchievement(
      "streak_5",
      "Мастер серий",
      "Ответить верно на 5 вопросов подряд",
      "silver",
      bestStreak,
      5
    ),
    buildAchievement(
      "detective_pure",
      "Чистая дедукция",
      "Разгадать 3 дела детектива с первой же улики (без подсказок)",
      "silver",
      pureDetectiveWins,
      3
    ),
    buildAchievement(
      "quest_pilgrim",
      "Стратег сюжетных квестов",
      "Успешно разгадать 5 сюжетных исторических квестов",
      "silver",
      completedQuestsAnswers,
      5
    ),
    buildAchievement(
      "collector_10",
      "Начинающий коллекционер",
      "Открыть 10 карточек исторических личностей",
      "silver",
      cards.length,
      10
    ),
    buildAchievement(
      "veteran_10",
      "Опытный исследователь",
      "Завершить 10 игровых партий на платформе",
      "silver",
      completed.length,
      10
    ),
    buildAchievement(
      "sniper_100",
      "Снайпер фактов",
      "Завершить партию из 5+ вопросов со 100% точностью",
      "gold",
      perfectGames,
      1
    ),
    buildAchievement(
      "blitz_survivor",
      "Молниеносный ум",
      "Набрать 800+ баллов за одну партию в «Блиц-выживании»",
      "gold",
      bestBlitzScore,
      800
    ),
    buildAchievement(
      "all_rounder",
      "Универсальный эрудит",
      "Завершить партии минимум в 5 разных режимах игры",
      "gold",
      distinctModesPlayed,
      5
    ),
    buildAchievement(
      "archival_rarity",
      "Охотник за редкостями",
      "Открыть карточку высшего уровня «Архивная редкость»",
      "gold",
      archivalRarities,
      1
    ),
    buildAchievement(
      "all_eras",
      "Сквозь тысячелетия",
      "Собрать карточки личностей из всех 6 исторических эпох",
      "legend",
      erasCoveredCount,
      6
    ),
    buildAchievement(
      "all_categories",
      "Энциклопедист цивилизации",
      "Собрать карточки во всех 8 областях вклада в мировую культуру и науку",
      "legend",
      categoriesCoveredCount,
      8
    ),
    buildAchievement(
      "collector_50",
      "Куратор музея",
      "Собрать коллекцию из 50 карточек исторических личностей",
      "legend",
      cards.length,
      50
    ),
  ];

  const xp = totalScore + cards.length * 50 + completed.length * 40;
  const rank = computeExplorerRank(xp);

  return {
    totalScore,
    completedGames: completed.length,
    totalCorrect,
    totalQuestions,
    accuracyPct,
    bestStreak,
    cardsCollected: cards.length,
    totalPublishedCards: publishedPersons.length,
    rank,
    achievements,
    unlockedAchievementsCount: achievements.filter((a) => a.unlocked).length,
    modeStats,
    eraProgress,
    rarityCounts,
    recentCards,
  };
}
