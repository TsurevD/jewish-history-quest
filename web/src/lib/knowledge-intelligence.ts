// ============================================================================
// JHQ KNOWLEDGE INTELLIGENCE & SEGMENTATION ENGINE (PR 3)
// Pure, unit-testable domain logic using the verified JHQ taxonomy:
//   - 6 historical epochs (`persons.era`)
//   - 8 primary categories (`persons.primary_category`)
// STRICTLY uses server-graded `game_answers` — excludes `rubric_attempts`.
// Thresholds are proposed initial heuristics, NOT verified educational standards.
// ============================================================================

import { addUtcDays, daysBetweenInclusive } from "@/lib/analytics-rollups";

export const JHQ_EPOCHS = [
  "Древний мир",
  "Средние века",
  "Раннее Новое время",
  "XIX век",
  "XX век",
  "XXI век",
] as const;

export const JHQ_CATEGORIES = [
  "Культура и искусство",
  "Философия и гуманитарные науки",
  "Наука",
  "История и политика",
  "Экономика и бизнес",
  "Медицина",
  "Киноиндустрия",
  "Необычные и неожиданные категории",
] as const;

export type KnowledgeLevelSlug =
  | "beginner"
  | "explorer"
  | "student"
  | "historian"
  | "expert"
  | "insufficient_data";

export const KNOWLEDGE_DIFFICULTY_WEIGHTS: Readonly<Record<number, number>> = {
  1: 0.75,
  2: 1.0,
  3: 1.25,
  4: 1.6,
  5: 2.0,
};

export const KNOWLEDGE_GATES = {
  minUniqueForAnyLevel: 15,
  minEpochsForAnyLevel: 2,
  minUniqueForHistorian: 25,
  minEpochsForHistorian: 3,
  minUniqueForExpert: 40,
  minEpochsForExpert: 4,
  minAvgDifficultyForExpert: 3.0,
} as const;

export interface TrustedAnswerSample {
  questionId: string;
  isCorrect: boolean;
  difficulty: number | null; // 1..5 from persons/riddles; null -> neutral weight 1.0
  era: string | null;
  category: string | null;
  answeredAt: string;
}

export interface KnowledgeEvaluation {
  level: KnowledgeLevelSlug;
  rawAccuracyPct: number | null;
  weightedMasteryPct: number | null;
  uniqueQuestions: number;
  epochsCovered: number;
  avgDifficulty: number | null;
  cappedFrom: KnowledgeLevelSlug | null;
  cappedReason: string | null;
  evidenceSummary: {
    meetsMinVolume: boolean;
    meetsMinBreadth: boolean;
    meetsHistorianGate: boolean;
    meetsExpertGate: boolean;
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function weightForDifficulty(d: number | null): number {
  if (d !== null && d >= 1 && d <= 5) {
    return KNOWLEDGE_DIFFICULTY_WEIGHTS[Math.round(d)] ?? 1.0;
  }
  return 1.0;
}

function rawTierFromScore(score: number): Exclude<KnowledgeLevelSlug, "insufficient_data"> {
  if (score <= 20) return "beginner";
  if (score <= 40) return "explorer";
  if (score <= 60) return "student";
  if (score <= 80) return "historian";
  return "expert";
}

/**
 * Computes a difficulty-weighted, breadth-gated knowledge level from
 * deduplicated server-graded answers ONLY (`rubric_attempts` must never be passed).
 * When repeated attempts exist for the same `questionId`, the latest attempt is
 * used (reflecting current mastery while still keeping unique count honest).
 */
export function evaluateKnowledgeLevel(
  answers: TrustedAnswerSample[]
): KnowledgeEvaluation {
  const byQuestion = new Map<string, TrustedAnswerSample>();
  for (const a of answers) {
    const prev = byQuestion.get(a.questionId);
    if (!prev || a.answeredAt >= prev.answeredAt) {
      byQuestion.set(a.questionId, a);
    }
  }

  const deduped = [...byQuestion.values()];
  const uniqueQuestions = deduped.length;
  const epochSet = new Set<string>();
  let correctCount = 0;
  let weightedNum = 0;
  let weightedDen = 0;
  let diffSum = 0;
  let diffCount = 0;

  for (const a of deduped) {
    if (a.era) epochSet.add(a.era);
    const w = weightForDifficulty(a.difficulty);
    weightedDen += w;
    if (a.isCorrect) {
      correctCount += 1;
      weightedNum += w;
    }
    if (a.difficulty !== null && a.difficulty >= 1 && a.difficulty <= 5) {
      diffSum += a.difficulty;
      diffCount += 1;
    }
  }

  const epochsCovered = epochSet.size;
  const rawAccuracyPct =
    uniqueQuestions > 0 ? round1((correctCount / uniqueQuestions) * 100) : null;
  const weightedMasteryPct =
    weightedDen > 0 ? round1((weightedNum / weightedDen) * 100) : null;
  const avgDifficulty = diffCount > 0 ? round1(diffSum / diffCount) : null;

  const meetsMinVolume = uniqueQuestions >= KNOWLEDGE_GATES.minUniqueForAnyLevel;
  const meetsMinBreadth = epochsCovered >= KNOWLEDGE_GATES.minEpochsForAnyLevel;
  const meetsHistorianGate =
    uniqueQuestions >= KNOWLEDGE_GATES.minUniqueForHistorian &&
    epochsCovered >= KNOWLEDGE_GATES.minEpochsForHistorian;
  const meetsExpertGate =
    uniqueQuestions >= KNOWLEDGE_GATES.minUniqueForExpert &&
    epochsCovered >= KNOWLEDGE_GATES.minEpochsForExpert &&
    (avgDifficulty ?? 0) >= KNOWLEDGE_GATES.minAvgDifficultyForExpert;

  if (!meetsMinVolume || !meetsMinBreadth || weightedMasteryPct === null) {
    return {
      level: "insufficient_data",
      rawAccuracyPct,
      weightedMasteryPct,
      uniqueQuestions,
      epochsCovered,
      avgDifficulty,
      cappedFrom: null,
      cappedReason: !meetsMinVolume ? "min_15_unique_questions" : "min_2_epochs",
      evidenceSummary: {
        meetsMinVolume,
        meetsMinBreadth,
        meetsHistorianGate,
        meetsExpertGate,
      },
    };
  }

  const uncapped = rawTierFromScore(weightedMasteryPct);
  let level: Exclude<KnowledgeLevelSlug, "insufficient_data"> = uncapped;
  let cappedFrom: KnowledgeLevelSlug | null = null;
  let cappedReason: string | null = null;

  if (uncapped === "expert" && !meetsExpertGate) {
    cappedFrom = "expert";
    level = meetsHistorianGate ? "historian" : "student";
    cappedReason =
      uniqueQuestions < KNOWLEDGE_GATES.minUniqueForExpert
        ? "expert_requires_40_unique"
        : epochsCovered < KNOWLEDGE_GATES.minEpochsForExpert
          ? "expert_requires_4_epochs"
          : "expert_requires_avg_diff_3";
  } else if (uncapped === "historian" && !meetsHistorianGate) {
    cappedFrom = "historian";
    level = "student";
    cappedReason =
      uniqueQuestions < KNOWLEDGE_GATES.minUniqueForHistorian
        ? "historian_requires_25_unique"
        : "historian_requires_3_epochs";
  }

  return {
    level,
    rawAccuracyPct,
    weightedMasteryPct,
    uniqueQuestions,
    epochsCovered,
    avgDifficulty,
    cappedFrom,
    cappedReason,
    evidenceSummary: {
      meetsMinVolume,
      meetsMinBreadth,
      meetsHistorianGate,
      meetsExpertGate,
    },
  };
}

// ============================================================================
// 8 DOCUMENTED BEHAVIORAL USER SEGMENTS
// ============================================================================
export type UserSegmentSlug =
  | "new_user"
  | "active_player"
  | "daily_player"
  | "casual_player"
  | "learning_enthusiast"
  | "high_knowledge"
  | "at_risk"
  | "dormant";

export interface SegmentDefinition {
  slug: UserSegmentSlug;
  priority: number;
  ruleRu: string;
  ruleEn: string;
}

export const USER_SEGMENT_DEFINITIONS: readonly SegmentDefinition[] = [
  {
    slug: "daily_player",
    priority: 1,
    ruleRu: "Активность минимум 5 из последних 7 дней (UTC).",
    ruleEn: "Active on at least 5 of the last 7 UTC days.",
  },
  {
    slug: "high_knowledge",
    priority: 2,
    ruleRu: "Подтверждённый уровень знаний Historian или Expert (только server-graded).",
    ruleEn: "Confident knowledge level of Historian or Expert (server-graded only).",
  },
  {
    slug: "learning_enthusiast",
    priority: 3,
    ruleRu: "≥25 уникальных проверенных ответов в ≥3 исторических эпохах.",
    ruleEn: "≥25 unique server-graded answers across ≥3 historical epochs.",
  },
  {
    slug: "active_player",
    priority: 4,
    ruleRu: "Активность за последние 7 дней и ≥2 сессий за последние 14 дней.",
    ruleEn: "Active in the last 7 days with ≥2 sessions in the last 14 days.",
  },
  {
    slug: "new_user",
    priority: 5,
    ruleRu: "Регистрация ≤7 дней назад и <5 начатых игр.",
    ruleEn: "Registered ≤7 days ago with <5 games started.",
  },
  {
    slug: "at_risk",
    priority: 6,
    ruleRu: "Была активность ранее, но пауза 14–30 дней.",
    ruleEn: "Previously active, no activity in the last 14–30 days.",
  },
  {
    slug: "dormant",
    priority: 7,
    ruleRu: "Регистрация >30 дней назад и нет активности ≥30 дней.",
    ruleEn: "Registered >30 days ago with zero activity for ≥30 days.",
  },
  {
    slug: "casual_player",
    priority: 8,
    ruleRu: "Эпизодическая активность (остальные активные участники за 30 дней).",
    ruleEn: "Occasional participation (other active players within 30 days).",
  },
] as const;

export interface SegmentInput {
  registeredDay: string; // YYYY-MM-DD
  lastActiveDay: string | null; // YYYY-MM-DD
  activeDaysLast7: number;
  sessionsLast14: number;
  totalSessionsStarted: number;
  uniqueTrustedQuestions: number;
  epochsCovered: number;
  knowledgeLevel: KnowledgeLevelSlug;
  refDay: string; // YYYY-MM-DD
}

export function classifyUserSegments(input: SegmentInput): {
  primary: UserSegmentSlug;
  all: UserSegmentSlug[];
} {
  const daysSinceReg = Math.max(0, daysBetweenInclusive(input.registeredDay, input.refDay) - 1);
  const daysSinceActive = input.lastActiveDay
    ? Math.max(0, daysBetweenInclusive(input.lastActiveDay, input.refDay) - 1)
    : null;

  const matched: UserSegmentSlug[] = [];

  if (input.activeDaysLast7 >= 5) matched.push("daily_player");
  if (input.knowledgeLevel === "historian" || input.knowledgeLevel === "expert") {
    matched.push("high_knowledge");
  }
  if (input.uniqueTrustedQuestions >= 25 && input.epochsCovered >= 3) {
    matched.push("learning_enthusiast");
  }
  if (daysSinceActive !== null && daysSinceActive <= 7 && input.sessionsLast14 >= 2) {
    matched.push("active_player");
  }
  if (daysSinceReg <= 7 && input.totalSessionsStarted < 5) {
    matched.push("new_user");
  }
  if (daysSinceActive !== null && daysSinceActive >= 14 && daysSinceActive < 30) {
    matched.push("at_risk");
  }
  if (
    daysSinceReg > 30 &&
    (daysSinceActive === null || daysSinceActive >= 30)
  ) {
    matched.push("dormant");
  }
  if (matched.length === 0) {
    matched.push("casual_player");
  }

  // Primary segment follows documented engagement-health priority
  const priorityOrder: UserSegmentSlug[] = [
    "dormant",
    "at_risk",
    "daily_player",
    "active_player",
    "new_user",
    "high_knowledge",
    "learning_enthusiast",
    "casual_player",
  ];
  const primary = priorityOrder.find((s) => matched.includes(s)) ?? "casual_player";

  return { primary, all: matched };
}

/** Computes current & best consecutive UTC active-day streak. */
export function computeDailyStreaks(
  activeDays: Iterable<string>,
  refDay: string
): { currentStreak: number; bestStreak: number } {
  const sorted = [...new Set(activeDays)].filter((d) => d <= refDay).sort();
  if (sorted.length === 0) return { currentStreak: 0, bestStreak: 0 };

  let bestStreak = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (addUtcDays(sorted[i - 1], 1) === sorted[i]) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 1;
    }
  }

  const lastDay = sorted[sorted.length - 1];
  const yesterday = addUtcDays(refDay, -1);
  if (lastDay !== refDay && lastDay !== yesterday) {
    return { currentStreak: 0, bestStreak };
  }

  let currentStreak = 1;
  for (let i = sorted.length - 2; i >= 0; i--) {
    if (addUtcDays(sorted[i], 1) === sorted[i + 1]) {
      currentStreak += 1;
    } else {
      break;
    }
  }
  return { currentStreak, bestStreak };
}

/** Masks email addresses for minimal PII exposure in directory tables. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}
