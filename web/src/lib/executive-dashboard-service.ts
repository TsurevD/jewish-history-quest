// ============================================================================
// JHQ EXECUTIVE DASHBOARD SERVICE (PR 2)
// Strictly reads `analytics_daily_rollups`, `analytics_daily_activity`, and
// small indexed GROUP BY aggregates — ZERO unfiltered full-table scans.
// Excludes untrusted client-supplied `rubric_attempts` from answer/learning KPIs.
// ============================================================================

import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import {
  analyticsDailyActivity,
  analyticsDailyRollups,
  db,
  persons,
  quests,
  quizNightPacks,
  riddles,
  users,
  visualAssets,
} from "@/db";
import {
  addUtcDays,
  daysBetweenInclusive,
  enumerateUtcDays,
  utcDayKey,
} from "@/lib/analytics-rollups";

export type DateRangePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "12m"
  | "custom";

export interface ResolvedDateRange {
  preset: DateRangePreset;
  fromDay: string;
  toDay: string;
  prevFromDay: string;
  prevToDay: string;
  dayCount: number;
}

export function resolveExecutiveDateRange(params: {
  range?: string | null;
  from?: string | null;
  to?: string | null;
  now?: Date;
}): ResolvedDateRange {
  const today = utcDayKey(params.now ?? new Date());
  const raw = (params.range ?? "30d").trim().toLowerCase();

  let preset: DateRangePreset = "30d";
  let fromDay = addUtcDays(today, -29);
  let toDay = today;

  if (raw === "today") {
    preset = "today";
    fromDay = today;
    toDay = today;
  } else if (raw === "yesterday") {
    preset = "yesterday";
    const y = addUtcDays(today, -1);
    fromDay = y;
    toDay = y;
  } else if (raw === "7d") {
    preset = "7d";
    fromDay = addUtcDays(today, -6);
    toDay = today;
  } else if (raw === "30d") {
    preset = "30d";
    fromDay = addUtcDays(today, -29);
    toDay = today;
  } else if (raw === "90d") {
    preset = "90d";
    fromDay = addUtcDays(today, -89);
    toDay = today;
  } else if (raw === "12m") {
    preset = "12m";
    fromDay = addUtcDays(today, -364);
    toDay = today;
  } else if (
    raw === "custom" &&
    params.from &&
    params.to &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.to) &&
    params.from <= params.to
  ) {
    preset = "custom";
    toDay = params.to;
    const span = daysBetweenInclusive(params.from, params.to);
    fromDay = span > 366 ? addUtcDays(toDay, -365) : params.from;
  }

  const dayCount = Math.max(1, daysBetweenInclusive(fromDay, toDay));
  const prevToDay = addUtcDays(fromDay, -1);
  const prevFromDay = addUtcDays(prevToDay, -(dayCount - 1));

  return { preset, fromDay, toDay, prevFromDay, prevToDay, dayCount };
}

export type MetricStatus = "ok" | "insufficient_data" | "tracking_unavailable";

export interface KpiCardData {
  id:
    | "total_registered_users"
    | "total_participants"
    | "dau"
    | "wau"
    | "mau"
    | "new_registrations"
    | "returning_users"
    | "total_games_played"
    | "total_questions_answered"
    | "avg_session_duration_sec"
    | "completion_rate_pct"
    | "d30_retention_pct";
  value: number | null;
  previousValue: number | null;
  changePct: number | null;
  status: MetricStatus;
  unit: "count" | "pct" | "sec";
  trend: number[];
  sourceNote: string;
}

export interface GrowthSeriesPoint {
  day: string;
  registrations: number;
  dau: number;
  newUsers: number;
  returningUsers: number;
  cumulativeParticipants: number;
  gamesStarted: number;
  gamesCompleted: number;
}

export interface FunnelStageData {
  id:
    | "visitor"
    | "registration"
    | "first_game"
    | "second_game"
    | "returning_user"
    | "regular_player";
  count: number | null;
  conversionFromPrevPct: number | null;
  conversionFromStartPct: number | null;
  status: MetricStatus;
}

export interface HealthIndicatorData {
  id:
    | "retention"
    | "engagement"
    | "content_quality"
    | "game_availability"
    | "moderation_backlog"
    | "verification_coverage"
    | "daily_capacity";
  status: "healthy" | "warning" | "critical" | "insufficient_data";
  metricValue: number | null;
  unit: "pct" | "count" | "days";
  detailCode: string;
  meta?: Record<string, number | string>;
}

export interface UnavailableMetricNote {
  id: string;
  status: "tracking_unavailable" | "insufficient_data" | "excluded_untrusted";
  reasonCode: string;
}

function pctChange(curr: number | null, prev: number | null): number | null {
  if (curr === null || prev === null) return null;
  if (prev === 0) return curr === 0 ? 0 : null;
  return Math.round(((curr - prev) / prev) * 1000) / 10;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export async function getExecutiveDashboardData(params: {
  range?: string | null;
  from?: string | null;
  to?: string | null;
  now?: Date;
}) {
  const dr = resolveExecutiveDateRange(params);
  const wauFrom = addUtcDays(dr.toDay, -6);
  const mauFrom = addUtcDays(dr.toDay, -29);
  const earliestNeeded = [dr.prevFromDay, mauFrom].sort()[0];
  const days = enumerateUtcDays(dr.fromDay, dr.toDay);

  let rollupsAvailable = true;
  let rollupRows: Array<{
    dayUtc: string;
    metricKey: string;
    dimension: string;
    valueNum: number;
  }> = [];
  let activityRows: Array<{
    dayUtc: string;
    actorKey: string;
    actorType: string;
    isNewUser: number;
    sessionsStarted: number;
    sessionsCompleted: number;
  }> = [];

  try {
    rollupRows = await db
      .select({
        dayUtc: analyticsDailyRollups.dayUtc,
        metricKey: analyticsDailyRollups.metricKey,
        dimension: analyticsDailyRollups.dimension,
        valueNum: analyticsDailyRollups.valueNum,
      })
      .from(analyticsDailyRollups)
      .where(
        and(
          gte(analyticsDailyRollups.dayUtc, earliestNeeded),
          lte(analyticsDailyRollups.dayUtc, dr.toDay)
        )
      )
      .all();

    activityRows = await db
      .select({
        dayUtc: analyticsDailyActivity.dayUtc,
        actorKey: analyticsDailyActivity.actorKey,
        actorType: analyticsDailyActivity.actorType,
        isNewUser: analyticsDailyActivity.isNewUser,
        sessionsStarted: analyticsDailyActivity.sessionsStarted,
        sessionsCompleted: analyticsDailyActivity.sessionsCompleted,
      })
      .from(analyticsDailyActivity)
      .where(
        and(
          gte(analyticsDailyActivity.dayUtc, earliestNeeded),
          lte(analyticsDailyActivity.dayUtc, dr.toDay)
        )
      )
      .all();
  } catch {
    rollupsAvailable = false;
  }

  // Indexed summary queries (constant / tiny row reads)
  const [
    [{ count: totalRegisteredUsers }],
    [{ count: prevRegisteredUsers }],
    personAggRows,
    riddleAggRows,
    [{ count: totalQuests }],
    [{ count: totalQuizNightPacks }],
    visualAggRows,
    participantTotalRow,
    visitorTotalRow,
    allUserActivityAgg,
    cohortRows,
  ] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(lte(users.createdAt, `${dr.toDay}T23:59:59.999Z`))
      .all(),

    db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(lte(users.createdAt, `${dr.prevToDay}T23:59:59.999Z`))
      .all(),

    db
      .select({
        publicationStatus: persons.publicationStatus,
        verificationStatus: persons.verificationStatus,
        count: sql<number>`count(*)`,
      })
      .from(persons)
      .groupBy(persons.publicationStatus, persons.verificationStatus)
      .all(),

    db
      .select({
        publicationStatus: riddles.publicationStatus,
        difficulty: riddles.difficulty,
        count: sql<number>`count(*)`,
      })
      .from(riddles)
      .groupBy(riddles.publicationStatus, riddles.difficulty)
      .all(),

    db.select({ count: sql<number>`count(*)` }).from(quests).all(),
    db.select({ count: sql<number>`count(*)` }).from(quizNightPacks).all(),

    db
      .select({
        publicationStatus: visualAssets.publicationStatus,
        readinessStatus: visualAssets.readinessStatus,
        count: sql<number>`count(*)`,
      })
      .from(visualAssets)
      .groupBy(visualAssets.publicationStatus, visualAssets.readinessStatus)
      .all(),

    rollupsAvailable
      ? db
          .select({
            count: sql<number>`count(distinct ${analyticsDailyActivity.actorKey})`,
          })
          .from(analyticsDailyActivity)
          .where(
            and(
              inArray(analyticsDailyActivity.actorType, ["user", "guest"]),
              sql`${analyticsDailyActivity.sessionsStarted} > 0`
            )
          )
          .get()
      : Promise.resolve({ count: 0 }),

    rollupsAvailable
      ? db
          .select({
            count: sql<number>`count(distinct ${analyticsDailyActivity.actorKey})`,
          })
          .from(analyticsDailyActivity)
          .where(
            and(
              eq(analyticsDailyActivity.actorType, "visitor"),
              gte(analyticsDailyActivity.dayUtc, dr.fromDay),
              lte(analyticsDailyActivity.dayUtc, dr.toDay)
            )
          )
          .get()
      : Promise.resolve({ count: 0 }),

    rollupsAvailable
      ? db
          .select({
            actorKey: analyticsDailyActivity.actorKey,
            activeDays: sql<number>`count(*)`,
            totalStarted: sql<number>`sum(${analyticsDailyActivity.sessionsStarted})`,
          })
          .from(analyticsDailyActivity)
          .where(eq(analyticsDailyActivity.actorType, "user"))
          .groupBy(analyticsDailyActivity.actorKey)
          .all()
      : Promise.resolve([] as Array<{ actorKey: string; activeDays: number; totalStarted: number }>),

    rollupsAvailable
      ? db
          .select({
            actorKey: analyticsDailyActivity.actorKey,
            firstDay: sql<string>`min(${analyticsDailyActivity.dayUtc})`,
            lastDay: sql<string>`max(${analyticsDailyActivity.dayUtc})`,
          })
          .from(analyticsDailyActivity)
          .where(inArray(analyticsDailyActivity.actorType, ["user", "guest"]))
          .groupBy(analyticsDailyActivity.actorKey)
          .all()
      : Promise.resolve([] as Array<{ actorKey: string; firstDay: string; lastDay: string }>),
  ]);

  // Index rollups in memory (tiny: max ~92–366 days × ~10 metric keys)
  const metricByDay = new Map<string, number>();
  for (const r of rollupRows) {
    if (r.dimension !== "") continue;
    metricByDay.set(`${r.dayUtc}|${r.metricKey}`, (metricByDay.get(`${r.dayUtc}|${r.metricKey}`) ?? 0) + Number(r.valueNum));
  }
  const getDayMetric = (day: string, key: string) => metricByDay.get(`${day}|${key}`) ?? 0;

  const sumMetricRange = (from: string, to: string, key: string) => {
    let s = 0;
    for (const d of enumerateUtcDays(from, to)) s += getDayMetric(d, key);
    return s;
  };

  // Activity sets by day (players = user + guest; excludes non-playing visitors for DAU/WAU/MAU)
  const activePlayersByDay = new Map<string, Set<string>>();
  for (const a of activityRows) {
    if (a.actorType === "visitor") continue;
    if (a.sessionsStarted === 0 && a.isNewUser === 0) continue;
    const set = activePlayersByDay.get(a.dayUtc) ?? new Set<string>();
    set.add(a.actorKey);
    activePlayersByDay.set(a.dayUtc, set);
  }

  const firstSeenByActor = new Map<string, string>();
  for (const c of cohortRows) {
    firstSeenByActor.set(c.actorKey, c.firstDay);
  }

  // Distinct active players across a day span
  const distinctActive = (from: string, to: string): Set<string> => {
    const out = new Set<string>();
    for (const d of enumerateUtcDays(from, to)) {
      const s = activePlayersByDay.get(d);
      if (s) for (const k of s) out.add(k);
    }
    return out;
  };

  const dauLatest = activePlayersByDay.get(dr.toDay)?.size ?? 0;
  const prevDauLatest = activePlayersByDay.get(dr.prevToDay)?.size ?? 0;
  const wau = distinctActive(wauFrom, dr.toDay).size;
  const prevWau = distinctActive(addUtcDays(dr.prevToDay, -6), dr.prevToDay).size;
  const mau = distinctActive(mauFrom, dr.toDay).size;
  const prevMau = distinctActive(addUtcDays(dr.prevToDay, -29), dr.prevToDay).size;

  const newReg = sumMetricRange(dr.fromDay, dr.toDay, "registrations");
  const prevNewReg = sumMetricRange(dr.prevFromDay, dr.prevToDay, "registrations");
  const gamesStarted = sumMetricRange(dr.fromDay, dr.toDay, "games_started");
  const gamesCompleted = sumMetricRange(dr.fromDay, dr.toDay, "games_completed");
  const prevGamesCompleted = sumMetricRange(dr.prevFromDay, dr.prevToDay, "games_completed");
  const prevGamesStarted = sumMetricRange(dr.prevFromDay, dr.prevToDay, "games_started");
  const answersTotal = sumMetricRange(dr.fromDay, dr.toDay, "answers_total");
  const prevAnswersTotal = sumMetricRange(dr.prevFromDay, dr.prevToDay, "answers_total");
  const durSum = sumMetricRange(dr.fromDay, dr.toDay, "duration_sum_ms");
  const durCount = sumMetricRange(dr.fromDay, dr.toDay, "duration_count");
  const prevDurSum = sumMetricRange(dr.prevFromDay, dr.prevToDay, "duration_sum_ms");
  const prevDurCount = sumMetricRange(dr.prevFromDay, dr.prevToDay, "duration_count");

  const avgDurationSec = durCount > 0 ? round1(durSum / durCount / 1000) : null;
  const prevAvgDurationSec = prevDurCount > 0 ? round1(prevDurSum / prevDurCount / 1000) : null;
  const completionRatePct =
    gamesStarted > 0 ? round1((gamesCompleted / gamesStarted) * 100) : null;
  const prevCompletionRatePct =
    prevGamesStarted > 0 ? round1((prevGamesCompleted / prevGamesStarted) * 100) : null;

  // Returning users inside period (active in period whose first-seen day < day)
  const returningSet = new Set<string>();
  const prevReturningSet = new Set<string>();
  for (const d of days) {
    const s = activePlayersByDay.get(d);
    if (!s) continue;
    for (const actor of s) {
      const first = firstSeenByActor.get(actor);
      if (first && first < d) returningSet.add(actor);
    }
  }
  for (const d of enumerateUtcDays(dr.prevFromDay, dr.prevToDay)) {
    const s = activePlayersByDay.get(d);
    if (!s) continue;
    for (const actor of s) {
      const first = firstSeenByActor.get(actor);
      if (first && first < d) prevReturningSet.add(actor);
    }
  }

  // Classic D30 Cohort Retention (exact Day 30) vs Rolling 30-day Return Activity (Day >= 30)
  // NOTE: Uses explicit mature cutoff `firstDay <= toDay - 30d`.
  // In rollups summary, `cohortRows` stores min/max day; exact D30 check lives in
  // `analytics_daily_activity` (indexed by `actor_type, day_utc`).
  const matureCutoff = addUtcDays(dr.toDay, -30);
  let matureCount = 0;
  let retainedRollingD30Count = 0;
  let retainedClassicD30ExactCount = 0;
  const matureActors = cohortRows.filter((c) => c.firstDay <= matureCutoff);
  matureCount = matureActors.length;

  let matureTargetDaysSet = new Set<string>();
  if (rollupsAvailable && matureActors.length > 0) {
    const exactLookup = await db
      .select({
        actorKey: analyticsDailyActivity.actorKey,
        dayUtc: analyticsDailyActivity.dayUtc,
      })
      .from(analyticsDailyActivity)
      .where(
        and(
          inArray(analyticsDailyActivity.actorType, ["user", "guest"]),
          gte(analyticsDailyActivity.dayUtc, addUtcDays(matureActors.map((m) => m.firstDay).sort()[0], 30)),
          lte(analyticsDailyActivity.dayUtc, dr.toDay)
        )
      )
      .all();
    matureTargetDaysSet = new Set(exactLookup.map((r) => `${r.actorKey}|${r.dayUtc}`));
  }

  for (const c of matureActors) {
    const d30Target = addUtcDays(c.firstDay, 30);
    if (c.lastDay >= d30Target) retainedRollingD30Count += 1;
    if (matureTargetDaysSet.has(`${c.actorKey}|${d30Target}`)) retainedClassicD30ExactCount += 1;
  }
  const d30RetentionPct =
    matureCount > 0 ? round1((retainedClassicD30ExactCount / matureCount) * 100) : null;
  const d30RollingReturnPct =
    matureCount > 0 ? round1((retainedRollingD30Count / matureCount) * 100) : null;

  // Build daily growth chart series
  let cumulativeParticipants = 0;
  for (const c of cohortRows) {
    if (c.firstDay < dr.fromDay) cumulativeParticipants += 1;
  }
  const seenSoFar = new Set<string>(
    cohortRows.filter((c) => c.firstDay < dr.fromDay).map((c) => c.actorKey)
  );
  const series: GrowthSeriesPoint[] = days.map((day) => {
    const set = activePlayersByDay.get(day) ?? new Set<string>();
    let newU = 0;
    let retU = 0;
    for (const actor of set) {
      const first = firstSeenByActor.get(actor);
      if (first && first < day) retU += 1;
      else newU += 1;
      if (!seenSoFar.has(actor)) {
        seenSoFar.add(actor);
        cumulativeParticipants += 1;
      }
    }
    return {
      day,
      registrations: getDayMetric(day, "registrations"),
      dau: set.size,
      newUsers: newU,
      returningUsers: retU,
      cumulativeParticipants,
      gamesStarted: getDayMetric(day, "games_started"),
      gamesCompleted: getDayMetric(day, "games_completed"),
    };
  });

  const hasRollupData = rollupRows.length > 0 || activityRows.length > 0;
  const totalParticipants = Number(participantTotalRow?.count ?? 0);
  const consentedVisitors = Number(visitorTotalRow?.count ?? 0);

  // Build 12 KPI cards (never fabricate unavailable/unbuilt metrics)
  const kpis: KpiCardData[] = [
    {
      id: "total_registered_users",
      value: totalRegisteredUsers,
      previousValue: prevRegisteredUsers,
      changePct: pctChange(totalRegisteredUsers, prevRegisteredUsers),
      status: "ok",
      unit: "count",
      trend: series.map((p) => p.registrations),
      sourceNote: "users (indexed COUNT)",
    },
    {
      id: "total_participants",
      value: hasRollupData ? totalParticipants : null,
      previousValue: null,
      changePct: null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.cumulativeParticipants),
      sourceNote: "analytics_daily_activity (distinct user/guest)",
    },
    {
      id: "dau",
      value: hasRollupData ? dauLatest : null,
      previousValue: hasRollupData ? prevDauLatest : null,
      changePct: hasRollupData ? pctChange(dauLatest, prevDauLatest) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.dau),
      sourceNote: "analytics_daily_activity",
    },
    {
      id: "wau",
      value: hasRollupData ? wau : null,
      previousValue: hasRollupData ? prevWau : null,
      changePct: hasRollupData ? pctChange(wau, prevWau) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.dau),
      sourceNote: "analytics_daily_activity (trailing 7d)",
    },
    {
      id: "mau",
      value: hasRollupData ? mau : null,
      previousValue: hasRollupData ? prevMau : null,
      changePct: hasRollupData ? pctChange(mau, prevMau) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.dau),
      sourceNote: "analytics_daily_activity (trailing 30d)",
    },
    {
      id: "new_registrations",
      value: hasRollupData ? newReg : null,
      previousValue: hasRollupData ? prevNewReg : null,
      changePct: hasRollupData ? pctChange(newReg, prevNewReg) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.registrations),
      sourceNote: "analytics_daily_rollups (registrations)",
    },
    {
      id: "returning_users",
      value: hasRollupData ? returningSet.size : null,
      previousValue: hasRollupData ? prevReturningSet.size : null,
      changePct: hasRollupData ? pctChange(returningSet.size, prevReturningSet.size) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.returningUsers),
      sourceNote: "distinct actors active on day d in range where first_seen_day < d (UTC)",
    },
    {
      id: "total_games_played",
      value: hasRollupData ? gamesCompleted : null,
      previousValue: hasRollupData ? prevGamesCompleted : null,
      changePct: hasRollupData ? pctChange(gamesCompleted, prevGamesCompleted) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: series.map((p) => p.gamesCompleted),
      sourceNote: "analytics_daily_rollups (games_completed)",
    },
    {
      id: "total_questions_answered",
      value: hasRollupData ? answersTotal : null,
      previousValue: hasRollupData ? prevAnswersTotal : null,
      changePct: hasRollupData ? pctChange(answersTotal, prevAnswersTotal) : null,
      status: hasRollupData ? "ok" : "insufficient_data",
      unit: "count",
      trend: [],
      sourceNote: "game_answers via rollups (excludes rubric_attempts)",
    },
    {
      id: "avg_session_duration_sec",
      value: avgDurationSec,
      previousValue: prevAvgDurationSec,
      changePct: pctChange(avgDurationSec, prevAvgDurationSec),
      status: avgDurationSec !== null ? "ok" : "insufficient_data",
      unit: "sec",
      trend: [],
      sourceNote: "completed sessions only (0 < d <= 4h)",
    },
    {
      id: "completion_rate_pct",
      value: completionRatePct,
      previousValue: prevCompletionRatePct,
      changePct: pctChange(completionRatePct, prevCompletionRatePct),
      status: completionRatePct !== null ? "ok" : "insufficient_data",
      unit: "pct",
      trend: series.map((p) =>
        p.gamesStarted > 0 ? round1((p.gamesCompleted / p.gamesStarted) * 100) : 0
      ),
      sourceNote: "games_completed / games_started",
    },
    {
      id: "d30_retention_pct",
      value: d30RetentionPct,
      previousValue: null,
      changePct: null,
      status: d30RetentionPct !== null ? "ok" : "insufficient_data",
      unit: "pct",
      trend: [],
      sourceNote:
        matureCount > 0
          ? `classic exact D30: n=${matureCount}, exact=${retainedClassicD30ExactCount}, rolling30+=${retainedRollingD30Count} (${d30RollingReturnPct}%)`
          : "classic exact D30: no mature cohort (D0 <= toDay - 30d) yet",
    },
  ];

  // Acquisition Funnel (honest Visitor status when no consented anonymous sessions exist)
  const firstGameUsers = allUserActivityAgg.filter((u) => Number(u.totalStarted) >= 1).length;
  const secondGameUsers = allUserActivityAgg.filter((u) => Number(u.totalStarted) >= 2).length;
  const returningUsersFunnel = allUserActivityAgg.filter((u) => Number(u.activeDays) >= 2).length;
  const regularPlayers = allUserActivityAgg.filter((u) => Number(u.totalStarted) >= 5).length;

  const visitorOk = consentedVisitors > 0;
  const ratioPct = (num: number | null, den: number | null) =>
    num !== null && den !== null && den > 0 ? round1((num / den) * 100) : null;

  const funnel: FunnelStageData[] = [
    {
      id: "visitor",
      count: visitorOk ? consentedVisitors : null,
      conversionFromPrevPct: null,
      conversionFromStartPct: visitorOk ? 100 : null,
      status: visitorOk ? "ok" : "tracking_unavailable",
    },
    {
      id: "registration",
      count: totalRegisteredUsers,
      conversionFromPrevPct: visitorOk ? ratioPct(newReg, consentedVisitors) : null,
      conversionFromStartPct: visitorOk ? ratioPct(newReg, consentedVisitors) : 100,
      status: "ok",
    },
    {
      id: "first_game",
      count: hasRollupData ? firstGameUsers : null,
      conversionFromPrevPct: hasRollupData ? ratioPct(firstGameUsers, totalRegisteredUsers) : null,
      conversionFromStartPct: hasRollupData
        ? ratioPct(firstGameUsers, visitorOk ? consentedVisitors : totalRegisteredUsers)
        : null,
      status: hasRollupData ? "ok" : "insufficient_data",
    },
    {
      id: "second_game",
      count: hasRollupData ? secondGameUsers : null,
      conversionFromPrevPct: hasRollupData ? ratioPct(secondGameUsers, firstGameUsers) : null,
      conversionFromStartPct: hasRollupData
        ? ratioPct(secondGameUsers, visitorOk ? consentedVisitors : totalRegisteredUsers)
        : null,
      status: hasRollupData ? "ok" : "insufficient_data",
    },
    {
      id: "returning_user",
      count: hasRollupData ? returningUsersFunnel : null,
      conversionFromPrevPct: hasRollupData ? ratioPct(returningUsersFunnel, secondGameUsers) : null,
      conversionFromStartPct: hasRollupData
        ? ratioPct(returningUsersFunnel, visitorOk ? consentedVisitors : totalRegisteredUsers)
        : null,
      status: hasRollupData ? "ok" : "insufficient_data",
    },
    {
      id: "regular_player",
      count: hasRollupData ? regularPlayers : null,
      conversionFromPrevPct: hasRollupData ? ratioPct(regularPlayers, returningUsersFunnel) : null,
      conversionFromStartPct: hasRollupData
        ? ratioPct(regularPlayers, visitorOk ? consentedVisitors : totalRegisteredUsers)
        : null,
      status: hasRollupData ? "ok" : "insufficient_data",
    },
  ];

  // Project Health Indicators (content aggregates always accurate & tiny)
  let totalPersons = 0;
  let publishedPersons = 0;
  let verifiedRuPersons = 0;
  let verifiedMismatchPersons = 0;
  let moderationBacklog = 0;
  for (const row of personAggRows) {
    totalPersons += row.count;
    if (row.publicationStatus === "published") publishedPersons += row.count;
    if (row.publicationStatus === "draft" || row.publicationStatus === "reviewed") {
      moderationBacklog += row.count;
    }
    if (row.verificationStatus === "Подтверждено") verifiedRuPersons += row.count;
    else if (row.verificationStatus.toLowerCase() === "verified") {
      verifiedMismatchPersons += row.count;
    }
  }
  const verificationCoveragePct =
    totalPersons > 0
      ? round1(((verifiedRuPersons + verifiedMismatchPersons) / totalPersons) * 100)
      : null;

  let publishedRiddles = 0;
  let diff1PublishedRiddles = 0;
  for (const row of riddleAggRows) {
    if (row.publicationStatus === "published") {
      publishedRiddles += row.count;
      if (row.difficulty === 1) diff1PublishedRiddles += row.count;
    }
  }
  let visualDrafts = 0;
  for (const row of visualAggRows) {
    if (row.publicationStatus !== "published" && row.publicationStatus !== "archived") {
      visualDrafts += row.count;
    }
  }
  moderationBacklog += visualDrafts;

  const dailyCapacityAt10 = Math.floor(publishedRiddles / 10);
  const diff1CapacityAt5 = Math.floor(diff1PublishedRiddles / 5);

  const health: HealthIndicatorData[] = [
    {
      id: "retention",
      status:
        d30RetentionPct === null
          ? "insufficient_data"
          : d30RetentionPct >= 10
            ? "healthy"
            : d30RetentionPct >= 5
              ? "warning"
              : "critical",
      metricValue: d30RetentionPct,
      unit: "pct",
      detailCode:
        d30RetentionPct === null ? "retention_no_mature_cohort" : "retention_measured",
      meta: { matureCohort: matureCount },
    },
    {
      id: "engagement",
      status:
        completionRatePct === null
          ? "insufficient_data"
          : completionRatePct >= 55
            ? "healthy"
            : completionRatePct >= 30
              ? "warning"
              : "critical",
      metricValue: completionRatePct,
      unit: "pct",
      detailCode:
        completionRatePct === null ? "engagement_no_sessions" : "engagement_completion",
      meta: { started: gamesStarted, completed: gamesCompleted },
    },
    {
      id: "content_quality",
      status:
        totalPersons === 0
          ? "insufficient_data"
          : verifiedMismatchPersons > 0
            ? "warning"
            : "healthy",
      metricValue: verifiedMismatchPersons,
      unit: "count",
      detailCode:
        verifiedMismatchPersons > 0
          ? "quality_status_mismatch"
          : "quality_status_clean",
      meta: { mismatchRows: verifiedMismatchPersons },
    },
    {
      id: "game_availability",
      status:
        publishedPersons === 0
          ? "critical"
          : totalQuests > 0 && totalQuizNightPacks > 0
            ? "healthy"
            : "warning",
      metricValue: publishedPersons,
      unit: "count",
      detailCode: "availability_published_core",
      meta: { riddles: publishedRiddles, quests: totalQuests, quizPacks: totalQuizNightPacks },
    },
    {
      id: "moderation_backlog",
      status:
        moderationBacklog === 0
          ? "healthy"
          : moderationBacklog <= 50
            ? "warning"
            : "critical",
      metricValue: moderationBacklog,
      unit: "count",
      detailCode:
        moderationBacklog === 0 ? "backlog_clear" : "backlog_pending",
      meta: { visualDrafts },
    },
    {
      id: "verification_coverage",
      status:
        verificationCoveragePct === null
          ? "insufficient_data"
          : verificationCoveragePct >= 99
            ? "healthy"
            : verificationCoveragePct >= 85
              ? "warning"
              : "critical",
      metricValue: verificationCoveragePct,
      unit: "pct",
      detailCode: "verification_coverage_total",
      meta: { totalPersons, verified: verifiedRuPersons + verifiedMismatchPersons },
    },
    {
      id: "daily_capacity",
      status:
        dailyCapacityAt10 < 30
          ? "critical"
          : diff1CapacityAt5 < 45
            ? "warning"
            : "healthy",
      metricValue: dailyCapacityAt10,
      unit: "days",
      detailCode:
        diff1CapacityAt5 < 45 ? "capacity_diff1_bottleneck" : "capacity_healthy",
      meta: { publishedRiddles, diff1PublishedRiddles, diff1DaysAt5: diff1CapacityAt5 },
    },
  ];

  const unavailableMetrics: UnavailableMetricNote[] = [];
  if (!visitorOk) {
    unavailableMetrics.push({
      id: "visitor_funnel",
      status: "tracking_unavailable",
      reasonCode: "visitor_consent_pending",
    });
  }
  unavailableMetrics.push({
    id: "rubric_answers",
    status: "excluded_untrusted",
    reasonCode: "rubric_client_graded",
  });
  unavailableMetrics.push({
    id: "static_game_events",
    status: "tracking_unavailable",
    reasonCode: "static_games_ga4_only",
  });
  unavailableMetrics.push({
    id: "abandoned_session_duration",
    status: "tracking_unavailable",
    reasonCode: "no_heartbeat_timestamp",
  });
  if (matureCount === 0) {
    unavailableMetrics.push({
      id: "d30_retention",
      status: "insufficient_data",
      reasonCode: "cohort_younger_than_30d",
    });
  }

  return {
    meta: {
      range: dr.preset,
      fromDay: dr.fromDay,
      toDay: dr.toDay,
      prevFromDay: dr.prevFromDay,
      prevToDay: dr.prevToDay,
      dayCount: dr.dayCount,
      generatedAt: new Date().toISOString(),
      rollupsAvailable,
      hasRollupData,
      queryStrategy: "indexed_rollups",
      estimatedRowsRead:
        rollupRows.length +
        activityRows.length +
        personAggRows.length +
        riddleAggRows.length +
        visualAggRows.length +
        allUserActivityAgg.length +
        cohortRows.length +
        4,
      rubricAttemptsExcluded: true,
    },
    kpis,
    charts: {
      series,
      wauMauLatest: {
        dau: hasRollupData ? dauLatest : null,
        wau: hasRollupData ? wau : null,
        mau: hasRollupData ? mau : null,
        stickinessPct: hasRollupData && mau > 0 ? round1((dauLatest / mau) * 100) : null,
      },
    },
    funnel,
    health,
    unavailableMetrics,
  };
}
