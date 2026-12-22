// ============================================================================
// JHQ USER EXPERIENCE — PR 8A: MY DAILY QUEST PREFERENCES & SUBSCRIPTION
// User-facing configuration service using existing `user_preferences` table
// (Migration 0005). Kept strictly separate from `/admin`.
// ============================================================================

import crypto from "crypto";
import { eq } from "drizzle-orm";
import { analyticsEvents, db, userPreferences } from "@/db";
import {
  ALLOWED_CHANNELS,
  ALLOWED_DAILY_VOLUMES,
  ALLOWED_FREQUENCIES,
  ALLOWED_REPEAT_MODES,
  ALLOWED_SUBSCRIPTION_STATUSES,
  DAILY_QUEST_FORMATS,
  JHQ_CATEGORIES,
  JHQ_EPOCHS,
  SUPPORTED_DAILY_QUEST_FORMATS,
  type DailyFrequency,
  type DailyQuestPreferences,
  type NotificationChannel,
  type RepeatMode,
  type SubscriptionStatus,
} from "@/lib/daily-quest-constants";
import { normalizeTimezone, sanitizeCustomDays } from "@/lib/daily-quest-schedule";

export {
  ALLOWED_CHANNELS,
  ALLOWED_DAILY_VOLUMES,
  ALLOWED_FREQUENCIES,
  ALLOWED_REPEAT_MODES,
  ALLOWED_SUBSCRIPTION_STATUSES,
  DAILY_QUEST_FORMATS,
  type DailyFrequency,
  type DailyQuestPreferences,
  type NotificationChannel,
  type RepeatMode,
  type SubscriptionStatus,
};

const FORMAT_ID_SET = new Set<string>(DAILY_QUEST_FORMATS.map((f) => f.id));
const EPOCH_SET = new Set<string>(JHQ_EPOCHS);
const CATEGORY_SET = new Set<string>(JHQ_CATEGORIES);
const VOLUME_SET = new Set<number>(ALLOWED_DAILY_VOLUMES);
const FREQ_SET = new Set<string>(ALLOWED_FREQUENCIES);
const REPEAT_SET = new Set<string>(ALLOWED_REPEAT_MODES);
const CHANNEL_SET = new Set<string>(ALLOWED_CHANNELS);

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function parseStringArrayOrNums(raw: string | null | undefined): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((x) => Number(x)) : [];
  } catch {
    return [];
  }
}

export function getDefaultDailyQuestPreferences(userId: string): DailyQuestPreferences {
  return {
    userId,
    preferredFormats: ["quiz", "detective", "blitz", "geo", "who_among_them", "timeline"],
    preferredEpochs: [],
    preferredCategories: [],
    preferredTopics: [],
    dailyTaskVolume: 10,
    difficultyPreference: null,
    preferredLanguage: "ru",
    frequency: "daily",
    customDays: [1, 3, 5],
    deliveryTimeUtc: "08:00",
    timezone: "UTC",
    repeatMode: "no_repeats",
    notificationChannels: ["in_app"],
    subscriptionStatus: "not_configured",
    updatedAt: null,
  };
}

export async function getUserDailyQuestPreferences(
  userId: string
): Promise<DailyQuestPreferences> {
  const row = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .get();
  if (!row) return getDefaultDailyQuestPreferences(userId);

  const vol = VOLUME_SET.has(row.dailyTaskVolume)
    ? (row.dailyTaskVolume as 5 | 10 | 15 | 20)
    : 10;
  const lang =
    row.preferredLanguage === "en" || row.preferredLanguage === "he"
      ? row.preferredLanguage
      : "ru";
  const freq: DailyFrequency = FREQ_SET.has(row.frequency)
    ? (row.frequency as DailyFrequency)
    : "daily";
  const repeat: RepeatMode = REPEAT_SET.has(row.repeatMode)
    ? (row.repeatMode as RepeatMode)
    : "no_repeats";
  const status: SubscriptionStatus = (ALLOWED_SUBSCRIPTION_STATUSES as readonly string[]).includes(
    row.subscriptionStatus
  )
    ? (row.subscriptionStatus as SubscriptionStatus)
    : "not_configured";

  return {
    userId: row.userId,
    preferredFormats: parseStringArray(row.preferredFormatsJson),
    preferredEpochs: parseStringArray(row.preferredEpochsJson),
    preferredCategories: parseStringArray(row.preferredCategoriesJson),
    preferredTopics: parseStringArray(row.preferredTopicsJson),
    dailyTaskVolume: vol,
    difficultyPreference: row.difficultyPreference ?? null,
    preferredLanguage: lang,
    frequency: freq,
    customDays: sanitizeCustomDays(parseStringArrayOrNums(row.customDaysJson)),
    deliveryTimeUtc: row.deliveryTimeUtc ?? null,
    timezone: normalizeTimezone(row.timezone),
    repeatMode: repeat,
    notificationChannels: parseStringArray(row.notificationChannelsJson).filter((c) =>
      CHANNEL_SET.has(c)
    ) as NotificationChannel[],
    subscriptionStatus: status,
    updatedAt: row.updatedAt,
  };
}

function sanitizeTime(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return null;
  return t;
}

export async function saveUserDailyQuestPreferences(
  userId: string,
  input: Record<string, unknown>
): Promise<DailyQuestPreferences> {
  const existing = await getUserDailyQuestPreferences(userId);

  const preferredFormats = Array.isArray(input.preferredFormats)
    ? Array.from(
        new Set(
          input.preferredFormats
            .filter((x): x is string => typeof x === "string")
            .filter((x) => FORMAT_ID_SET.has(x))
        )
      )
    : existing.preferredFormats;

  const preferredEpochs = Array.isArray(input.preferredEpochs)
    ? Array.from(
        new Set(
          input.preferredEpochs
            .filter((x): x is string => typeof x === "string")
            .filter((x) => EPOCH_SET.has(x))
        )
      )
    : existing.preferredEpochs;

  const preferredCategories = Array.isArray(input.preferredCategories)
    ? Array.from(
        new Set(
          input.preferredCategories
            .filter((x): x is string => typeof x === "string")
            .filter((x) => CATEGORY_SET.has(x))
        )
      )
    : existing.preferredCategories;

  const preferredTopics = Array.isArray(input.preferredTopics)
    ? Array.from(
        new Set(
          input.preferredTopics
            .filter((x): x is string => typeof x === "string")
            .map((s) => s.trim().slice(0, 60))
            .filter(Boolean)
        )
      ).slice(0, 20)
    : existing.preferredTopics;

  const rawVol = Number(input.dailyTaskVolume ?? existing.dailyTaskVolume);
  const dailyTaskVolume = (VOLUME_SET.has(rawVol) ? rawVol : 10) as 5 | 10 | 15 | 20;

  let difficultyPreference: number | null = existing.difficultyPreference;
  if (input.difficultyPreference === null || input.difficultyPreference === "adaptive") {
    difficultyPreference = null;
  } else if (typeof input.difficultyPreference === "number") {
    const d = Math.round(input.difficultyPreference);
    difficultyPreference = d >= 1 && d <= 5 ? d : null;
  }

  const preferredLanguage: "ru" | "en" | "he" =
    input.preferredLanguage === "en" || input.preferredLanguage === "he"
      ? input.preferredLanguage
      : input.preferredLanguage === "ru"
        ? "ru"
        : existing.preferredLanguage;

  let frequency: DailyFrequency = existing.frequency;
  if (input.frequency !== undefined) {
    if (typeof input.frequency !== "string" || !FREQ_SET.has(input.frequency)) {
      throw new Error("INVALID_FREQUENCY");
    }
    frequency = input.frequency as DailyFrequency;
  }

  let customDays: number[] = existing.customDays;
  if (input.customDays !== undefined) {
    customDays = sanitizeCustomDays(input.customDays);
    if (frequency === "custom" && customDays.length === 0) {
      throw new Error("INVALID_CUSTOM_DAYS");
    }
  }

  const deliveryTimeUtc =
    input.deliveryTimeUtc === null
      ? null
      : sanitizeTime(input.deliveryTimeUtc) ?? existing.deliveryTimeUtc;

  const timezone =
    typeof input.timezone === "string" && input.timezone.trim().length > 0
      ? normalizeTimezone(input.timezone)
      : existing.timezone;

  const repeatMode: RepeatMode =
    typeof input.repeatMode === "string" && REPEAT_SET.has(input.repeatMode)
      ? (input.repeatMode as RepeatMode)
      : existing.repeatMode;

  const notificationChannels: NotificationChannel[] = Array.isArray(input.notificationChannels)
    ? (Array.from(
        new Set(
          input.notificationChannels
            .filter((x): x is string => typeof x === "string")
            .filter((x) => CHANNEL_SET.has(x))
        )
      ) as NotificationChannel[])
    : existing.notificationChannels;

  const ts = new Date().toISOString();
  const nextStatus: SubscriptionStatus =
    existing.subscriptionStatus === "not_configured"
      ? "not_configured"
      : existing.subscriptionStatus;

  const values = {
    userId,
    preferredFormatsJson: JSON.stringify(preferredFormats),
    preferredEpochsJson: JSON.stringify(preferredEpochs),
    preferredCategoriesJson: JSON.stringify(preferredCategories),
    preferredTopicsJson: JSON.stringify(preferredTopics),
    dailyTaskVolume,
    difficultyPreference,
    preferredLanguage,
    frequency,
    customDaysJson: JSON.stringify(customDays),
    deliveryTimeUtc,
    timezone,
    repeatMode,
    notificationChannelsJson: JSON.stringify(notificationChannels),
    subscriptionStatus: nextStatus,
    updatedAt: ts,
  };

  await db
    .insert(userPreferences)
    .values(values)
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: {
        preferredFormatsJson: values.preferredFormatsJson,
        preferredEpochsJson: values.preferredEpochsJson,
        preferredCategoriesJson: values.preferredCategoriesJson,
        preferredTopicsJson: values.preferredTopicsJson,
        dailyTaskVolume: values.dailyTaskVolume,
        difficultyPreference: values.difficultyPreference,
        preferredLanguage: values.preferredLanguage,
        frequency: values.frequency,
        customDaysJson: values.customDaysJson,
        deliveryTimeUtc: values.deliveryTimeUtc,
        timezone: values.timezone,
        repeatMode: values.repeatMode,
        notificationChannelsJson: values.notificationChannelsJson,
        updatedAt: values.updatedAt,
      },
    })
    .run();

  await db
    .insert(analyticsEvents)
    .values({
      id: crypto.randomUUID(),
      eventName: "preference_updated",
      userId,
      metadataJson: JSON.stringify({
        source: "daily_quest_builder",
        daily_task_volume: dailyTaskVolume,
        formats_count: preferredFormats.length,
        epochs_count: preferredEpochs.length,
        categories_count: preferredCategories.length,
        frequency,
        repeat_mode: repeatMode,
        channels: notificationChannels,
      }),
      createdAt: ts,
    })
    .run();

  return getUserDailyQuestPreferences(userId);
}

export async function transitionDailyQuestSubscription(
  userId: string,
  action: "activate" | "pause" | "resume" | "cancel"
): Promise<DailyQuestPreferences> {
  const existing = await getUserDailyQuestPreferences(userId);
  if (action === "activate") {
    if (existing.preferredFormats.length === 0) {
      throw new Error("SELECT_AT_LEAST_ONE_FORMAT");
    }
    const hasSupported = existing.preferredFormats.some((f) =>
      SUPPORTED_DAILY_QUEST_FORMATS.includes(f)
    );
    if (!hasSupported) {
      throw new Error("SELECT_AT_LEAST_ONE_SUPPORTED_FORMAT");
    }
  }
  if (action === "resume" && existing.subscriptionStatus === "not_configured") {
    throw new Error("SUBSCRIPTION_NOT_CONFIGURED");
  }

  const nextStatus: SubscriptionStatus =
    action === "activate" || action === "resume"
      ? "active"
      : action === "pause"
        ? "paused"
        : "cancelled";

  const ts = new Date().toISOString();
  await db
    .insert(userPreferences)
    .values({
      userId,
      preferredFormatsJson: JSON.stringify(existing.preferredFormats),
      preferredEpochsJson: JSON.stringify(existing.preferredEpochs),
      preferredCategoriesJson: JSON.stringify(existing.preferredCategories),
      preferredTopicsJson: JSON.stringify(existing.preferredTopics),
      dailyTaskVolume: existing.dailyTaskVolume,
      difficultyPreference: existing.difficultyPreference,
      preferredLanguage: existing.preferredLanguage,
      frequency: existing.frequency,
      customDaysJson: JSON.stringify(existing.customDays),
      deliveryTimeUtc: existing.deliveryTimeUtc,
      timezone: existing.timezone,
      repeatMode: existing.repeatMode,
      notificationChannelsJson: JSON.stringify(existing.notificationChannels),
      subscriptionStatus: nextStatus,
      updatedAt: ts,
    })
    .onConflictDoUpdate({
      target: userPreferences.userId,
      set: { subscriptionStatus: nextStatus, updatedAt: ts },
    })
    .run();

  await db
    .insert(analyticsEvents)
    .values({
      id: crypto.randomUUID(),
      eventName: "preference_updated",
      userId,
      metadataJson: JSON.stringify({
        source: "daily_quest_subscription",
        action,
        previous_status: existing.subscriptionStatus,
        next_status: nextStatus,
      }),
      createdAt: ts,
    })
    .run();

  return getUserDailyQuestPreferences(userId);
}
