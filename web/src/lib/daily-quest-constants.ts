// ============================================================================
// JHQ DAILY QUEST & TAXONOMY CONSTANTS (Browser-Safe / Pure Module)
// Zero Node.js or DB imports — safe for both Server and Client Components.
// ============================================================================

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

export const DAILY_QUEST_FORMATS = [
  { id: "quiz", labelRu: "Классическая викторина", labelEn: "Classic Quiz", dailyQuestSupported: true, standaloneHref: "/play" },
  { id: "who_among_them", labelRu: "Кто из них?", labelEn: "Who Among Them", dailyQuestSupported: true, standaloneHref: "/play" },
  { id: "geo", labelRu: "География", labelEn: "Geography", dailyQuestSupported: true, standaloneHref: "/play" },
  { id: "timeline", labelRu: "Хронология", labelEn: "Timeline", dailyQuestSupported: true, standaloneHref: "/play" },
  { id: "blitz", labelRu: "Блиц", labelEn: "Blitz", dailyQuestSupported: true, standaloneHref: "/play" },
  { id: "detective", labelRu: "Исторический детектив", labelEn: "Historical Detective", dailyQuestSupported: true, standaloneHref: "/play" },
  { id: "photo-quiz", labelRu: "Фото-квиз", labelEn: "Photo Quiz", dailyQuestSupported: true, standaloneHref: "/photo-quiz" },
  { id: "parasha", labelRu: "Недельная глава", labelEn: "Weekly Parasha", dailyQuestSupported: true, standaloneHref: "/parasha" },
  { id: "crossword", labelRu: "Кроссворд", labelEn: "Crossword", dailyQuestSupported: false, standaloneHref: "/crossword" },
  { id: "klezmer", labelRu: "Клезмер и музыка", labelEn: "Klezmer & Music", dailyQuestSupported: false, standaloneHref: "/klezmer" },
  { id: "cuisine", labelRu: "Кухня и традиции", labelEn: "Cuisine & Traditions", dailyQuestSupported: false, standaloneHref: "/cuisine" },
  { id: "cinema", labelRu: "Кино", labelEn: "Cinema", dailyQuestSupported: false, standaloneHref: "/cinema" },
  { id: "calendar", labelRu: "Календарь", labelEn: "Calendar", dailyQuestSupported: false, standaloneHref: "/calendar" },
  { id: "inventions", labelRu: "Изобретения", labelEn: "Inventions", dailyQuestSupported: false, standaloneHref: "/inventions" },
  { id: "israel", labelRu: "Израиль", labelEn: "Israel", dailyQuestSupported: false, standaloneHref: "/israel" },
  { id: "words", labelRu: "Слова и термины", labelEn: "Words & Terms", dailyQuestSupported: false, standaloneHref: "/words" },
  { id: "myths", labelRu: "Мифы и факты", labelEn: "Myths vs Facts", dailyQuestSupported: false, standaloneHref: "/myths" },
] as const;

export const SUPPORTED_DAILY_QUEST_FORMATS: readonly string[] = DAILY_QUEST_FORMATS
  .filter((f) => f.dailyQuestSupported)
  .map((f) => f.id);

export const ALLOWED_DAILY_VOLUMES = [5, 10, 15, 20] as const;
export const ALLOWED_FREQUENCIES = [
  "daily",
  "weekdays",
  "weekends",
  "3x_week",
  "weekly",
  "custom",
] as const;
export const ALLOWED_REPEAT_MODES = ["no_repeats", "allow_review", "spaced_repetition"] as const;
export const ALLOWED_CHANNELS = ["in_app", "email", "telegram", "push"] as const;
export const ALLOWED_SUBSCRIPTION_STATUSES = [
  "not_configured",
  "active",
  "paused",
  "cancelled",
] as const;

export type SubscriptionStatus = (typeof ALLOWED_SUBSCRIPTION_STATUSES)[number];
export type RepeatMode = (typeof ALLOWED_REPEAT_MODES)[number];
export type DailyFrequency = (typeof ALLOWED_FREQUENCIES)[number];
export type NotificationChannel = (typeof ALLOWED_CHANNELS)[number];

export interface DailyQuestPreferences {
  userId: string;
  preferredFormats: string[];
  preferredEpochs: string[];
  preferredCategories: string[];
  preferredTopics: string[];
  dailyTaskVolume: 5 | 10 | 15 | 20;
  difficultyPreference: number | null;
  preferredLanguage: "ru" | "en" | "he";
  frequency: DailyFrequency;
  customDays: number[]; // 0=Sun..6=Sat for frequency='custom'
  deliveryTimeUtc: string | null;
  timezone: string;
  repeatMode: RepeatMode;
  notificationChannels: NotificationChannel[];
  subscriptionStatus: SubscriptionStatus;
  updatedAt: string | null;
}
