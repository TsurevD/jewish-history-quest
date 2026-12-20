// ============================================================================
// JHQ GAME FACTORY — PHASE 6 VERSION-AWARE ANALYTICS & QUALITY METRICS
// Connects analytics_events with generator_id, generator_version, run_id,
// candidate_id, and game_version without altering existing table schema.
// Strips forbidden answer-key fields before writing any telemetry event.
// ============================================================================

import { desc, inArray } from "drizzle-orm";
import { analyticsEvents, db } from "@/db";
import { trackEvent } from "@/lib/analytics";
import { FORBIDDEN_CLIENT_KEYS } from "./serializer";

export type GameFactoryEventName =
  | "game_impression"
  | "game_start"
  | "question_view"
  | "hint_used"
  | "answer_submitted"
  | "game_completed"
  | "game_abandoned"
  | "game_rated";

const ALL_GF_EVENTS: GameFactoryEventName[] = [
  "game_impression",
  "game_start",
  "question_view",
  "hint_used",
  "answer_submitted",
  "game_completed",
  "game_abandoned",
  "game_rated",
];

export interface GameFactoryEventAttribution {
  format: string;
  generator_id: string;
  generator_version: string;
  game_id: string;
  game_version: number;
  run_id?: string | null;
  candidate_id?: string | null;
  difficulty?: number;
  language?: string;
}

function stripForbiddenTelemetryKeys(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(stripForbiddenTelemetryKeys);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!FORBIDDEN_CLIENT_KEYS.has(k)) {
      out[k] = stripForbiddenTelemetryKeys(v);
    }
  }
  return out;
}

export async function trackGameFactoryEvent(params: {
  eventName: GameFactoryEventName;
  attribution: GameFactoryEventAttribution;
  userId?: string | null;
  guestToken?: string | null;
  sessionId?: string | null;
  extra?: Record<string, unknown>;
}) {
  const safeExtra = stripForbiddenTelemetryKeys(params.extra ?? {}) as Record<
    string,
    unknown
  >;
  return trackEvent({
    eventName: params.eventName,
    userId: params.userId ?? null,
    guestToken: params.guestToken ?? null,
    sessionId: params.sessionId ?? null,
    mode: params.attribution.format,
    metadata: {
      generator_id: params.attribution.generator_id,
      generator_version: params.attribution.generator_version,
      game_id: params.attribution.game_id,
      game_version: params.attribution.game_version,
      run_id: params.attribution.run_id ?? null,
      candidate_id: params.attribution.candidate_id ?? null,
      difficulty: params.attribution.difficulty ?? null,
      language: params.attribution.language ?? null,
      ...safeExtra,
    },
  });
}

export interface QualityMetricBucket {
  format: string;
  generator_id: string;
  generator_version: string;
  difficulty: number | null;
  language: string | null;
  impressions: number;
  starts: number;
  completions: number;
  abandonments: number;
  answers_submitted: number;
  answers_correct: number;
  hints_used: number;
  ratings_count: number;
  start_rate: number | null;
  completion_rate: number | null;
  accuracy_rate: number | null;
  hint_rate_per_start: number | null;
  median_duration_ms: number | null;
  avg_rating: number | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : Math.round(sorted[mid]);
}

function ratio(num: number, den: number): number | null {
  if (den <= 0) return null;
  return Math.round((num / den) * 1000) / 1000;
}

/**
 * Aggregates read-only Game Factory quality metrics segmented by format,
 * generator_id, generator_version, difficulty, and language.
 */
export async function getGameFactoryQualityMetrics(limit = 5000): Promise<{
  totalEventsAnalyzed: number;
  buckets: QualityMetricBucket[];
}> {
  const rows = await db
    .select({
      eventName: analyticsEvents.eventName,
      mode: analyticsEvents.mode,
      metadataJson: analyticsEvents.metadataJson,
    })
    .from(analyticsEvents)
    .where(inArray(analyticsEvents.eventName, ALL_GF_EVENTS))
    .orderBy(desc(analyticsEvents.createdAt))
    .limit(Math.max(1, Math.min(20000, limit)))
    .all();

  const buckets = new Map<
    string,
    {
      base: Omit<
        QualityMetricBucket,
        "start_rate" | "completion_rate" | "accuracy_rate" | "hint_rate_per_start" | "median_duration_ms" | "avg_rating"
      >;
      durations: number[];
      ratings: number[];
    }
  >();

  for (const row of rows) {
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(row.metadataJson || "{}") as Record<string, unknown>;
    } catch {
      continue;
    }

    const generatorId = typeof meta.generator_id === "string" ? meta.generator_id : null;
    const generatorVersion =
      typeof meta.generator_version === "string" ? meta.generator_version : null;
    if (!generatorId || !generatorVersion) continue;

    const format = row.mode ?? "unknown";
    const difficulty = typeof meta.difficulty === "number" ? meta.difficulty : null;
    const language = typeof meta.language === "string" ? meta.language : null;
    const key = `${format}|${generatorId}|${generatorVersion}|${difficulty ?? "na"}|${language ?? "na"}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        base: {
          format,
          generator_id: generatorId,
          generator_version: generatorVersion,
          difficulty,
          language,
          impressions: 0,
          starts: 0,
          completions: 0,
          abandonments: 0,
          answers_submitted: 0,
          answers_correct: 0,
          hints_used: 0,
          ratings_count: 0,
        },
        durations: [],
        ratings: [],
      };
      buckets.set(key, bucket);
    }

    switch (row.eventName) {
      case "game_impression":
        bucket.base.impressions++;
        break;
      case "game_start":
        bucket.base.starts++;
        break;
      case "game_completed":
        bucket.base.completions++;
        if (typeof meta.duration_ms === "number" && Number.isFinite(meta.duration_ms)) {
          bucket.durations.push(meta.duration_ms);
        }
        break;
      case "game_abandoned":
        bucket.base.abandonments++;
        break;
      case "answer_submitted":
        bucket.base.answers_submitted++;
        if (meta.is_correct === true) bucket.base.answers_correct++;
        break;
      case "hint_used":
        bucket.base.hints_used++;
        break;
      case "game_rated":
        if (typeof meta.rating === "number" && meta.rating >= 1 && meta.rating <= 5) {
          bucket.base.ratings_count++;
          bucket.ratings.push(meta.rating);
        }
        break;
    }
  }

  const out: QualityMetricBucket[] = Array.from(buckets.values()).map(({ base, durations, ratings }) => ({
    ...base,
    start_rate: ratio(base.starts, base.impressions),
    completion_rate: ratio(base.completions, base.starts),
    accuracy_rate: ratio(base.answers_correct, base.answers_submitted),
    hint_rate_per_start: ratio(base.hints_used, base.starts),
    median_duration_ms: median(durations),
    avg_rating:
      ratings.length > 0
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 100) / 100
        : null,
  }));

  out.sort((a, b) => b.starts - a.starts || b.answers_submitted - a.answers_submitted);
  return { totalEventsAnalyzed: rows.length, buckets: out };
}
