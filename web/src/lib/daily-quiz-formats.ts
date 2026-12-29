// Browser-safe daily quiz format catalog.

export const DAILY_QUIZ_TASK_COUNT = 10;

export const DAILY_QUIZ_FORMATS = [
  { id: "classic", aliases: ["quiz", "classic"], labelRu: "Классическая викторина" },
  { id: "who_among_them", aliases: ["who_among_them"], labelRu: "Кто из них?" },
  { id: "geo", aliases: ["geo"], labelRu: "География" },
  { id: "timeline", aliases: ["timeline"], labelRu: "Хронология" },
  { id: "detective", aliases: ["detective"], labelRu: "Исторический детектив" },
  { id: "blitz", aliases: ["blitz"], labelRu: "Блиц" },
  { id: "photo-quiz", aliases: ["photo-quiz", "photo_quiz"], labelRu: "Фото-квиз" },
  { id: "parasha", aliases: ["parasha"], labelRu: "Недельная глава" },
] as const;

export type DailyQuizFormatId = (typeof DAILY_QUIZ_FORMATS)[number]["id"];

export const DEFAULT_DAILY_QUIZ_FORMATS: DailyQuizFormatId[] = [
  "classic",
  "who_among_them",
  "geo",
  "detective",
  "timeline",
  "blitz",
];

const ALIAS_TO_ID = new Map<string, DailyQuizFormatId>();
for (const format of DAILY_QUIZ_FORMATS) {
  for (const alias of format.aliases) {
    ALIAS_TO_ID.set(alias, format.id);
  }
}

export function normalizeDailyQuizFormats(raw: unknown): DailyQuizFormatId[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: DailyQuizFormatId[] = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const id = ALIAS_TO_ID.get(item.trim());
    if (id && !out.includes(id)) out.push(id);
  }
  return out.length > 0 ? out : [...DEFAULT_DAILY_QUIZ_FORMATS];
}

export function dailyQuizFormatLabel(id: string): string {
  return DAILY_QUIZ_FORMATS.find((f) => f.id === id)?.labelRu ?? id;
}
