// ============================================================================
// JHQ DAILY QUEST SCHEDULE & TIMEZONE ENGINE (Pure Browser/Workers-Safe)
// Handles IANA timezones, DST boundaries via Intl.DateTimeFormat, and all 6
// canonical frequencies: daily, weekdays, weekends, 3x_week, weekly, custom.
// ============================================================================

import type { DailyFrequency } from "@/lib/daily-quest-constants";

const WEEKDAY_MAP: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const TRIAD_PATTERNS: ReadonlyArray<ReadonlyArray<number>> = [
  [1, 3, 5], // Mon, Wed, Fri
  [2, 4, 6], // Tue, Thu, Sat
  [0, 2, 4], // Sun, Tue, Thu
  [0, 3, 5], // Sun, Wed, Fri
];

export function isValidIanaTimezone(tz: string | null | undefined): boolean {
  if (!tz || typeof tz !== "string" || tz.trim().length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(tz: string | null | undefined): string {
  return isValidIanaTimezone(tz) ? tz!.trim() : "UTC";
}

export function sanitizeCustomDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw
    .map((x) => Number(x))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  return Array.from(new Set(valid)).sort((a, b) => a - b);
}

/**
 * Computes the user's local calendar date (YYYY-MM-DD) and weekday (0=Sun..6=Sat)
 * at an exact UTC instant, accurately honoring DST transitions.
 */
export function getLocalDateInfo(
  date: Date,
  timezone: string
): { localDay: string; weekday: number; timezone: string } {
  const safeTz = normalizeTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(date);

  const byType = new Map(parts.map((p) => [p.type, p.value]));
  const year = byType.get("year") ?? "1970";
  const month = byType.get("month") ?? "01";
  const day = byType.get("day") ?? "01";
  const wdShort = byType.get("weekday") ?? "Sun";
  return {
    localDay: `${year}-${month}-${day}`,
    weekday: WEEKDAY_MAP[wdShort] ?? 0,
    timezone: safeTz,
  };
}

function stableHashInt(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getScheduledWeekdays(
  frequency: DailyFrequency,
  userId: string,
  customDays?: number[]
): number[] {
  switch (frequency) {
    case "daily":
      return [0, 1, 2, 3, 4, 5, 6];
    case "weekdays":
      return [1, 2, 3, 4, 5];
    case "weekends":
      return [0, 6];
    case "3x_week": {
      const idx = stableHashInt(`3xw:${userId}`) % TRIAD_PATTERNS.length;
      return [...TRIAD_PATTERNS[idx]];
    }
    case "weekly": {
      const day = stableHashInt(`wk:${userId}`) % 7;
      return [day];
    }
    case "custom": {
      const cleaned = sanitizeCustomDays(customDays);
      return cleaned.length > 0 ? cleaned : [1, 3, 5];
    }
  }
}

export interface ScheduleEvaluation {
  scheduledToday: boolean;
  frequency: DailyFrequency;
  timezone: string;
  userLocalDay: string;
  userWeekday: number;
  allowedWeekdays: number[];
  nextScheduledLocalDay: string;
}

export function evaluateDailySchedule(params: {
  now: Date;
  userId: string;
  frequency: DailyFrequency;
  timezone: string;
  customDays?: number[];
}): ScheduleEvaluation {
  const { localDay, weekday, timezone } = getLocalDateInfo(params.now, params.timezone);
  const allowedWeekdays = getScheduledWeekdays(params.frequency, params.userId, params.customDays);
  const scheduledToday = allowedWeekdays.includes(weekday);

  let nextScheduledLocalDay = localDay;
  if (!scheduledToday) {
    // Advance calendar days at noon UTC so ±1h DST shifts never skip a local day
    const baseNoon = new Date(`${localDay}T12:00:00.000Z`);
    for (let d = 1; d <= 7; d++) {
      const probe = new Date(baseNoon.getTime() + d * 86_400_000);
      const nextDay = probe.toISOString().slice(0, 10);
      const nextWeekday = probe.getUTCDay();
      if (allowedWeekdays.includes(nextWeekday)) {
        nextScheduledLocalDay = nextDay;
        break;
      }
    }
  }

  return {
    scheduledToday,
    frequency: params.frequency,
    timezone,
    userLocalDay: localDay,
    userWeekday: weekday,
    allowedWeekdays,
    nextScheduledLocalDay,
  };
}
