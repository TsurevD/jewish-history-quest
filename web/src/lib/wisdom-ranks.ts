// ============================================================================
// «Венец мудрости» (עטרת החכמה) — 10-tier rank ladder
// UI is Russian-first; Hebrew titles are shown in parentheses.
// ============================================================================

export interface WisdomRankTier {
  level: number;
  minXp: number;
  titleRu: string;
  titleHe: string;
  subtitle: string;
}

export interface WisdomRank {
  level: number;
  title: string;
  titleRu: string;
  titleHe: string;
  subtitle: string;
  xp: number;
  currentTierMinXp: number;
  nextTierXp: number | null;
  progressPct: number;
}

/**
 * Smooth motivating curve:
 * - levels 1–3 unlock quickly
 * - levels 8–10 require long-term mastery
 */
export const WISDOM_RANK_LADDER: readonly WisdomRankTier[] = [
  {
    level: 1,
    minXp: 0,
    titleRu: "Ученик",
    titleHe: "תלמיד",
    subtitle: "Первые шаги в изучении еврейской истории и культуры",
  },
  {
    level: 2,
    minXp: 200,
    titleRu: "Ищущий знания",
    titleHe: "דורש",
    subtitle: "Регулярная практика и интерес к новым темам",
  },
  {
    level: 3,
    minXp: 500,
    titleRu: "Просвещённый",
    titleHe: "משכיל",
    subtitle: "Уверенное знание ключевых эпох и имён",
  },
  {
    level: 4,
    minXp: 1000,
    titleRu: "Проницательный",
    titleHe: "נבון",
    subtitle: "Умение связывать факты, географию и биографии",
  },
  {
    level: 5,
    minXp: 1800,
    titleRu: "Исследователь",
    titleHe: "חוקר",
    subtitle: "Системная работа с источниками и редкими деталями",
  },
  {
    level: 6,
    minXp: 3000,
    titleRu: "Знаток",
    titleHe: "בקי",
    subtitle: "Широкая эрудиция сразу в нескольких форматах квиза",
  },
  {
    level: 7,
    minXp: 4800,
    titleRu: "Учёный",
    titleHe: "מלומד",
    subtitle: "Глубокое понимание традиций, науки и истории",
  },
  {
    level: 8,
    minXp: 7500,
    titleRu: "Мудрец",
    titleHe: "חכם",
    subtitle: "Устойчивое мастерство и высокая точность ответов",
  },
  {
    level: 9,
    minXp: 11000,
    titleRu: "Выдающийся мудрец",
    titleHe: "חכם מופלג",
    subtitle: "Редкий уровень долгосрочной исторической эрудиции",
  },
  {
    level: 10,
    minXp: 16000,
    titleRu: "Гений",
    titleHe: "גאון",
    subtitle: "Высший титул «Венца мудрости»",
  },
] as const;

export function formatWisdomRankTitle(tier: Pick<WisdomRankTier, "titleRu" | "titleHe">): string {
  return `${tier.titleRu} (${tier.titleHe})`;
}

export function computeWisdomRank(xp: number): WisdomRank {
  const safeXp = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < WISDOM_RANK_LADDER.length; i++) {
    if (safeXp >= WISDOM_RANK_LADDER[i].minXp) idx = i;
  }
  const cur = WISDOM_RANK_LADDER[idx];
  const next = WISDOM_RANK_LADDER[idx + 1] ?? null;
  const progressPct = next
    ? Math.min(
        100,
        Math.round(((safeXp - cur.minXp) / Math.max(1, next.minXp - cur.minXp)) * 100)
      )
    : 100;

  return {
    level: cur.level,
    title: formatWisdomRankTitle(cur),
    titleRu: cur.titleRu,
    titleHe: cur.titleHe,
    subtitle: cur.subtitle,
    xp: safeXp,
    currentTierMinXp: cur.minXp,
    nextTierXp: next ? next.minXp : null,
    progressPct,
  };
}
