// ============================================================================
// JHQ COHORT RETENTION ENGINE (PR 2 Correction + PR 3)
// Strictly distinguishes:
//   1. Classic Exact-Day Cohort Retention (D1, D7, D14, D30):
//      cohort day D0 is mature iff D0 + N <= refDay.
//      retained iff actor was active on the EXACT UTC day D0 + N.
//   2. Rolling On-or-After Return Activity (D1+, D7+, D14+, D30+):
//      cohort day D0 is mature iff D0 + N <= refDay.
//      retained iff actor was active on ANY UTC day >= D0 + N (and <= refDay).
// ============================================================================

import { addUtcDays } from "@/lib/analytics-rollups";

export const RETENTION_OFFSETS = [1, 7, 14, 30] as const;
export type RetentionOffset = (typeof RETENTION_OFFSETS)[number];

export interface ActorActivityHistory {
  actorKey: string;
  cohortDay: string; // YYYY-MM-DD (first-seen or registration UTC day)
  activeDays: Set<string>; // YYYY-MM-DD set of UTC active days
}

export interface RetentionHorizonMetric {
  offsetDays: RetentionOffset;
  matureCount: number;
  classicExactCount: number;
  classicExactPct: number | null; // null when matureCount === 0
  rollingReturnCount: number;
  rollingReturnPct: number | null; // null when matureCount === 0
}

export interface CohortRow {
  cohortWeekStart: string; // Monday UTC YYYY-MM-DD
  cohortSize: number;
  horizons: Record<`d${RetentionOffset}`, RetentionHorizonMetric>;
}

export interface RetentionSummary {
  refDay: string;
  totalActors: number;
  overall: Record<`d${RetentionOffset}`, RetentionHorizonMetric>;
  weeklyCohorts: CohortRow[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** ISO Monday (UTC) start of week for a YYYY-MM-DD date string. */
export function utcWeekStartMonday(dayUtc: string): string {
  const d = new Date(`${dayUtc}T00:00:00.000Z`);
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function computeHorizon(
  actors: ActorActivityHistory[],
  offsetDays: RetentionOffset,
  refDay: string
): RetentionHorizonMetric {
  let matureCount = 0;
  let classicExactCount = 0;
  let rollingReturnCount = 0;

  for (const actor of actors) {
    const targetDay = addUtcDays(actor.cohortDay, offsetDays);
    if (targetDay > refDay) continue; // Cohort not yet mature for this horizon
    matureCount += 1;

    if (actor.activeDays.has(targetDay)) {
      classicExactCount += 1;
    }

    let returnedOnOrAfter = false;
    for (const day of actor.activeDays) {
      if (day >= targetDay && day <= refDay) {
        returnedOnOrAfter = true;
        break;
      }
    }
    if (returnedOnOrAfter) {
      rollingReturnCount += 1;
    }
  }

  return {
    offsetDays,
    matureCount,
    classicExactCount,
    classicExactPct: matureCount > 0 ? round1((classicExactCount / matureCount) * 100) : null,
    rollingReturnCount,
    rollingReturnPct: matureCount > 0 ? round1((rollingReturnCount / matureCount) * 100) : null,
  };
}

/**
 * Pure cohort retention calculator (unit-testable, zero DB dependency).
 */
export function computeCohortRetention(
  actors: ActorActivityHistory[],
  refDay: string
): RetentionSummary {
  const overall = {
    d1: computeHorizon(actors, 1, refDay),
    d7: computeHorizon(actors, 7, refDay),
    d14: computeHorizon(actors, 14, refDay),
    d30: computeHorizon(actors, 30, refDay),
  };

  const byWeek = new Map<string, ActorActivityHistory[]>();
  for (const actor of actors) {
    if (actor.cohortDay > refDay) continue;
    const wk = utcWeekStartMonday(actor.cohortDay);
    const list = byWeek.get(wk) ?? [];
    list.push(actor);
    byWeek.set(wk, list);
  }

  const weeklyCohorts: CohortRow[] = [...byWeek.entries()]
    .sort((a, b) => b[0].localeCompare(a[0])) // newest first
    .map(([cohortWeekStart, list]) => ({
      cohortWeekStart,
      cohortSize: list.length,
      horizons: {
        d1: computeHorizon(list, 1, refDay),
        d7: computeHorizon(list, 7, refDay),
        d14: computeHorizon(list, 14, refDay),
        d30: computeHorizon(list, 30, refDay),
      },
    }));

  return {
    refDay,
    totalActors: actors.length,
    overall,
    weeklyCohorts,
  };
}
