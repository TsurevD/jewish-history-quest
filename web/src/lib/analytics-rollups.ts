// ============================================================================
// JHQ ANALYTICS — EVENT NORMALIZATION, PSEUDONYMOUS ACTIVITY & DAILY ROLLUPS
// Strictly date-bounded & index-backed (protects Cloudflare D1 row-read quota).
// NEVER reads or scores untrusted client-supplied `rubric_attempts`.
// ============================================================================

import crypto from "node:crypto";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import {
  analyticsDailyActivity,
  analyticsDailyRollups,
  analyticsEvents,
  db,
  gameAnswers,
  gameSessions,
  users,
} from "@/db";

export type CanonicalEventName =
  | "user_registered"
  | "user_logged_in"
  | "visitor_session_started"
  | "game_started"
  | "game_completed"
  | "game_abandoned"
  | "question_answered"
  | "hint_used"
  | "game_rated"
  | "card_unlocked"
  | "person_viewed"
  | "quiz_night_room_created"
  | "quiz_night_completed"
  | "content_reported"
  | "preference_updated"
  | "daily_challenge_generated"
  | "daily_challenge_opened"
  | "daily_challenge_completed"
  | "other";

const EVENT_ALIAS_MAP: Readonly<Record<string, CanonicalEventName>> = {
  user_registered: "user_registered",
  user_logged_in: "user_logged_in",
  visitor_session_started: "visitor_session_started",
  // Unify legacy (`game_started`), Game Factory (`game_start`), and GA4
  game_started: "game_started",
  game_start: "game_started",
  game_completed: "game_completed",
  game_abandoned: "game_abandoned",
  // Unify legacy (`riddle_answered`), Game Factory (`answer_submitted`), and GA4 (`question_answered`)
  question_answered: "question_answered",
  riddle_answered: "question_answered",
  answer_submitted: "question_answered",
  hint_used: "hint_used",
  game_rated: "game_rated",
  card_unlocked: "card_unlocked",
  person_viewed: "person_viewed",
  quiz_night_room_created: "quiz_night_room_created",
  quiz_night_completed: "quiz_night_completed",
  // Phase 3 (M8) canonical events + aliases
  content_reported: "content_reported",
  content_report_submitted: "content_reported",
  preference_updated: "preference_updated",
  preferences_updated: "preference_updated",
  daily_quest_preferences_updated: "preference_updated",
  daily_challenge_generated: "daily_challenge_generated",
  daily_quest_generated: "daily_challenge_generated",
  daily_challenge_opened: "daily_challenge_opened",
  daily_quest_opened: "daily_challenge_opened",
  daily_challenge_completed: "daily_challenge_completed",
  daily_quest_completed: "daily_challenge_completed",
};

/** Maps legacy, Game Factory, and GA4 event names into one canonical taxonomy. */
export function normalizeAnalyticsEventName(raw: string): CanonicalEventName {
  const key = raw.trim().toLowerCase();
  return EVENT_ALIAS_MAP[key] ?? "other";
}

/**
 * Produces a short pseudonymous actor identifier without storing raw user IDs,
 * guest tokens, emails, IPs, or fingerprints in daily analytics tables.
 */
export function hashActorKey(kind: "u" | "g" | "v", rawIdentifier: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`jhq-analytics-v1:${kind}:${rawIdentifier}`)
    .digest("hex")
    .slice(0, 16);
  return `${kind}:${digest}`;
}

export function utcDayKey(date: Date | string = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function addUtcDays(dayUtc: string, delta: number): string {
  const d = new Date(`${dayUtc}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

export function daysBetweenInclusive(fromDay: string, toDay: string): number {
  const a = new Date(`${fromDay}T00:00:00.000Z`).getTime();
  const b = new Date(`${toDay}T00:00:00.000Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return 0;
  return Math.floor((b - a) / 86_400_000) + 1;
}

export function enumerateUtcDays(fromDay: string, toDay: string): string[] {
  const count = daysBetweenInclusive(fromDay, toDay);
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(addUtcDays(fromDay, i));
  }
  return out;
}

export const MAX_ROLLUP_WINDOW_DAYS = 92;
const MAX_VALID_SESSION_DURATION_MS = 4 * 60 * 60 * 1000; // 4 hours cap to drop abandoned tabs

/**
 * Records a single consented anonymous visitor session per UTC day.
 * Deduplicated via PK `(day_utc, actor_key)` so repeat pageviews add zero rows.
 */
export async function recordConsentedVisit(params: {
  anonToken: string;
  dayUtc?: string;
  nowIso?: string;
}): Promise<{ counted: boolean; dayUtc: string }> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const dayUtc = params.dayUtc ?? utcDayKey(nowIso);
  const actorKey = hashActorKey("v", params.anonToken);

  const existing = await db
    .select({ actorKey: analyticsDailyActivity.actorKey })
    .from(analyticsDailyActivity)
    .where(
      and(
        eq(analyticsDailyActivity.dayUtc, dayUtc),
        eq(analyticsDailyActivity.actorKey, actorKey)
      )
    )
    .get();

  if (existing) {
    return { counted: false, dayUtc };
  }

  await db
    .insert(analyticsDailyActivity)
    .values({
      dayUtc,
      actorKey,
      actorType: "visitor",
      isNewUser: 0,
      sessionsStarted: 0,
      sessionsCompleted: 0,
      answersCount: 0,
      correctCount: 0,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
    })
    .onConflictDoNothing()
    .run();

  await db
    .insert(analyticsDailyRollups)
    .values({
      dayUtc,
      metricKey: "visitor_sessions",
      dimension: "",
      valueNum: 1,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: [
        analyticsDailyRollups.dayUtc,
        analyticsDailyRollups.metricKey,
        analyticsDailyRollups.dimension,
      ],
      set: {
        valueNum: sql`${analyticsDailyRollups.valueNum} + 1`,
        updatedAt: nowIso,
      },
    })
    .run();

  return { counted: true, dayUtc };
}

export interface RollupRebuildResult {
  fromDay: string;
  toDay: string;
  daysProcessed: number;
  rollupRowsWritten: number;
  activityRowsWritten: number;
  estimatedRowsRead: number;
}

/**
 * Date-bounded idempotent rollup builder (clamped to MAX_ROLLUP_WINDOW_DAYS).
 * Reads ONLY indexed date ranges from `users`, `game_sessions`, `game_answers`,
 * and `analytics_events` (visitor_session_started). Excludes `rubric_attempts`.
 */
export async function rebuildAnalyticsDailyRollups(params: {
  fromDay: string;
  toDay: string;
}): Promise<RollupRebuildResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.fromDay) || !/^\d{4}-\d{2}-\d{2}$/.test(params.toDay)) {
    throw new Error("INVALID_DATE_RANGE");
  }
  const span = daysBetweenInclusive(params.fromDay, params.toDay);
  if (span <= 0) {
    throw new Error("INVALID_DATE_RANGE");
  }
  if (span > MAX_ROLLUP_WINDOW_DAYS) {
    throw new Error(`ROLLUP_WINDOW_EXCEEDS_MAX_${MAX_ROLLUP_WINDOW_DAYS}_DAYS`);
  }

  const fromIso = `${params.fromDay}T00:00:00.000Z`;
  const toIso = `${params.toDay}T23:59:59.999Z`;
  const nowIso = new Date().toISOString();

  // Indexed range queries (zero full-table scans)
  const regRows = await db
    .select({ id: users.id, createdAt: users.createdAt })
    .from(users)
    .where(and(gte(users.createdAt, fromIso), lte(users.createdAt, toIso)))
    .all();

  const sessRows = await db
    .select({
      userId: gameSessions.userId,
      guestToken: gameSessions.guestToken,
      mode: gameSessions.mode,
      status: gameSessions.status,
      startedAt: gameSessions.startedAt,
      completedAt: gameSessions.completedAt,
    })
    .from(gameSessions)
    .where(and(gte(gameSessions.startedAt, fromIso), lte(gameSessions.startedAt, toIso)))
    .all();

  const ansRows = await db
    .select({
      sessionId: gameAnswers.sessionId,
      isCorrect: gameAnswers.isCorrect,
      answeredAt: gameAnswers.answeredAt,
    })
    .from(gameAnswers)
    .where(and(gte(gameAnswers.answeredAt, fromIso), lte(gameAnswers.answeredAt, toIso)))
    .all();

  const ROLLUP_EVENT_NAMES = [
    "visitor_session_started",
    "content_reported",
    "content_report_submitted",
    "preference_updated",
    "preferences_updated",
    "daily_quest_preferences_updated",
    "daily_challenge_generated",
    "daily_quest_generated",
    "daily_challenge_opened",
    "daily_quest_opened",
    "daily_challenge_completed",
    "daily_quest_completed",
  ];

  const trackedEvtRows = await db
    .select({
      eventName: analyticsEvents.eventName,
      guestToken: analyticsEvents.guestToken,
      createdAt: analyticsEvents.createdAt,
    })
    .from(analyticsEvents)
    .where(
      and(
        inArray(analyticsEvents.eventName, ROLLUP_EVENT_NAMES),
        gte(analyticsEvents.createdAt, fromIso),
        lte(analyticsEvents.createdAt, toIso)
      )
    )
    .all();

  // Aggregate in memory for this bounded window
  const rollupMap = new Map<string, number>();
  const bump = (day: string, metric: string, dim: string, delta: number) => {
    const k = `${day}|${metric}|${dim}`;
    rollupMap.set(k, (rollupMap.get(k) ?? 0) + delta);
  };

  interface ActAcc {
    dayUtc: string;
    actorKey: string;
    actorType: "user" | "guest" | "visitor";
    isNewUser: number;
    sessionsStarted: number;
    sessionsCompleted: number;
    answersCount: number;
    correctCount: number;
    firstSeenAt: string;
    lastSeenAt: string;
  }
  const actMap = new Map<string, ActAcc>();
  const touchAct = (
    dayUtc: string,
    actorKey: string,
    actorType: "user" | "guest" | "visitor",
    ts: string
  ): ActAcc => {
    const k = `${dayUtc}|${actorKey}`;
    let acc = actMap.get(k);
    if (!acc) {
      acc = {
        dayUtc,
        actorKey,
        actorType,
        isNewUser: 0,
        sessionsStarted: 0,
        sessionsCompleted: 0,
        answersCount: 0,
        correctCount: 0,
        firstSeenAt: ts,
        lastSeenAt: ts,
      };
      actMap.set(k, acc);
    } else {
      if (ts < acc.firstSeenAt) acc.firstSeenAt = ts;
      if (ts > acc.lastSeenAt) acc.lastSeenAt = ts;
    }
    return acc;
  };

  for (const u of regRows) {
    const day = utcDayKey(u.createdAt);
    bump(day, "registrations", "", 1);
    const acc = touchAct(day, hashActorKey("u", u.id), "user", u.createdAt);
    acc.isNewUser = 1;
  }

  for (const s of sessRows) {
    const day = utcDayKey(s.startedAt);
    bump(day, "games_started", "", 1);
    bump(day, "mode_started", s.mode, 1);

    if (s.status === "completed") {
      bump(day, "games_completed", "", 1);
      bump(day, "mode_completed", s.mode, 1);
      if (s.completedAt) {
        const ms = new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime();
        if (Number.isFinite(ms) && ms > 0 && ms <= MAX_VALID_SESSION_DURATION_MS) {
          bump(day, "duration_sum_ms", "", ms);
          bump(day, "duration_count", "", 1);
        }
      }
    } else if (s.status === "abandoned") {
      bump(day, "games_abandoned", "", 1);
    }

    if (s.userId) {
      const acc = touchAct(day, hashActorKey("u", s.userId), "user", s.startedAt);
      acc.sessionsStarted += 1;
      if (s.status === "completed") acc.sessionsCompleted += 1;
    } else if (s.guestToken) {
      const acc = touchAct(day, hashActorKey("g", s.guestToken), "guest", s.startedAt);
      acc.sessionsStarted += 1;
      if (s.status === "completed") acc.sessionsCompleted += 1;
    }
  }

  for (const a of ansRows) {
    const day = utcDayKey(a.answeredAt);
    bump(day, "answers_total", "", 1);
    if (a.isCorrect) bump(day, "answers_correct", "", 1);
  }

  for (const evt of trackedEvtRows) {
    const canonical = normalizeAnalyticsEventName(evt.eventName);
    const day = utcDayKey(evt.createdAt);
    if (canonical === "visitor_session_started") {
      if (!evt.guestToken) continue;
      // Consented visitor sessions are ALWAYS tracked separately from registered users
      touchAct(day, hashActorKey("v", evt.guestToken), "visitor", evt.createdAt);
    } else if (
      canonical === "content_reported" ||
      canonical === "preference_updated" ||
      canonical === "daily_challenge_generated" ||
      canonical === "daily_challenge_opened" ||
      canonical === "daily_challenge_completed"
    ) {
      bump(day, canonical, "", 1);
    }
  }

  // Preserve consented real-time visitor rows when rebuilding session/reg rollups
  const existingVisitors = await db
    .select({
      dayUtc: analyticsDailyActivity.dayUtc,
      actorKey: analyticsDailyActivity.actorKey,
      firstSeenAt: analyticsDailyActivity.firstSeenAt,
    })
    .from(analyticsDailyActivity)
    .where(
      and(
        eq(analyticsDailyActivity.actorType, "visitor"),
        gte(analyticsDailyActivity.dayUtc, params.fromDay),
        lte(analyticsDailyActivity.dayUtc, params.toDay)
      )
    )
    .all();

  for (const ev of existingVisitors) {
    touchAct(ev.dayUtc, ev.actorKey, "visitor", ev.firstSeenAt);
  }
  const visitorCountsByDay = new Map<string, number>();
  for (const acc of actMap.values()) {
    if (acc.actorType === "visitor") {
      visitorCountsByDay.set(acc.dayUtc, (visitorCountsByDay.get(acc.dayUtc) ?? 0) + 1);
    }
  }
  for (const [day, count] of visitorCountsByDay.entries()) {
    bump(day, "visitor_sessions", "", count);
  }

  // Replace only rows inside [fromDay, toDay]
  await db
    .delete(analyticsDailyRollups)
    .where(
      and(
        gte(analyticsDailyRollups.dayUtc, params.fromDay),
        lte(analyticsDailyRollups.dayUtc, params.toDay)
      )
    )
    .run();

  await db
    .delete(analyticsDailyActivity)
    .where(
      and(
        gte(analyticsDailyActivity.dayUtc, params.fromDay),
        lte(analyticsDailyActivity.dayUtc, params.toDay)
      )
    )
    .run();

  for (const [k, valueNum] of rollupMap.entries()) {
    const [dayUtc, metricKey, dimension] = k.split("|");
    await db
      .insert(analyticsDailyRollups)
      .values({ dayUtc, metricKey, dimension, valueNum, updatedAt: nowIso })
      .run();
  }

  for (const acc of actMap.values()) {
    await db.insert(analyticsDailyActivity).values(acc).run();
  }

  const estimatedRowsRead =
    regRows.length +
    sessRows.length +
    ansRows.length +
    trackedEvtRows.length +
    existingVisitors.length;

  return {
    fromDay: params.fromDay,
    toDay: params.toDay,
    daysProcessed: span,
    rollupRowsWritten: rollupMap.size,
    activityRowsWritten: actMap.size,
    estimatedRowsRead,
  };
}
