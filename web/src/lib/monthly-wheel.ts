import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  appSettings,
  db,
  monthlyWheelAttempts,
  userEntitlements,
} from "@/db";
import { MONTHLY_WHEEL_WIN_XP } from "@/lib/unified-xp";

export const MONTHLY_WHEEL_FORCE_OPEN_KEY = "monthly_wheel_force_open";
export const MONTHLY_WHEEL_WINDOW_DAYS = 3;
export const MONTHLY_WHEEL_PRIZE_KIND = "pro_month";
export const MONTHLY_WHEEL_PRIZE_SOURCE = "monthly_wheel";

export interface MonthlyWheelWindow {
  yearMonth: string;
  open: boolean;
  forced: boolean;
  opensAt: string;
  closesAt: string;
  daysRemainingInMonth: number;
}

function utcYearMonth(now: Date): string {
  return now.toISOString().slice(0, 7);
}

function lastDayOfMonthUtc(now: Date): number {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
}

export function computeMonthlyWheelWindow(
  now: Date = new Date(),
  forced = false
): MonthlyWheelWindow {
  const yearMonth = utcYearMonth(now);
  const lastDay = lastDayOfMonthUtc(now);
  const day = now.getUTCDate();
  const openDay = Math.max(1, lastDay - MONTHLY_WHEEL_WINDOW_DAYS + 1);
  const naturallyOpen = day >= openDay;
  const opensAt = `${yearMonth}-${String(openDay).padStart(2, "0")}T00:00:00.000Z`;
  const closesAt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)).toISOString();
  return {
    yearMonth,
    open: forced || naturallyOpen,
    forced,
    opensAt,
    closesAt,
    daysRemainingInMonth: lastDay - day + 1,
  };
}

export async function isMonthlyWheelForceOpen(): Promise<boolean> {
  if (process.env.JHQ_MONTHLY_WHEEL_OPEN === "1") return true;
  const row = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, MONTHLY_WHEEL_FORCE_OPEN_KEY))
    .get();
  return row?.value === "1";
}

export async function setMonthlyWheelForceOpen(forced: boolean): Promise<void> {
  const ts = new Date().toISOString();
  await db
    .insert(appSettings)
    .values({
      key: MONTHLY_WHEEL_FORCE_OPEN_KEY,
      value: forced ? "1" : "0",
      updatedAt: ts,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: forced ? "1" : "0", updatedAt: ts },
    })
    .run();
}

export async function getMonthlyWheelWindow(now: Date = new Date()): Promise<MonthlyWheelWindow> {
  const forced = await isMonthlyWheelForceOpen();
  return computeMonthlyWheelWindow(now, forced);
}

export function ownerKeyFor(userId: string | null, guestToken: string | null): string | null {
  if (userId) return `user:${userId}`;
  if (guestToken) return `guest:${guestToken}`;
  return null;
}

export async function getMonthlyWheelAttempt(ownerKey: string, yearMonth: string) {
  return db
    .select()
    .from(monthlyWheelAttempts)
    .where(
      and(eq(monthlyWheelAttempts.ownerKey, ownerKey), eq(monthlyWheelAttempts.yearMonth, yearMonth))
    )
    .get();
}

export async function claimMonthlyWheelAttempt(params: {
  userId: string | null;
  guestToken: string | null;
  sessionId: string;
  now?: Date;
}): Promise<{ yearMonth: string }> {
  const now = params.now ?? new Date();
  const window = await getMonthlyWheelWindow(now);
  if (!window.open) {
    throw new Error("MONTHLY_WHEEL_CLOSED");
  }
  if (!params.userId) {
    throw new Error("AUTH_REQUIRED");
  }
  const ownerKey = ownerKeyFor(params.userId, params.guestToken);
  if (!ownerKey) throw new Error("AUTH_REQUIRED");

  const existing = await getMonthlyWheelAttempt(ownerKey, window.yearMonth);
  if (existing) {
    throw new Error("MONTHLY_WHEEL_ALREADY_PLAYED");
  }

  try {
    await db
      .insert(monthlyWheelAttempts)
      .values({
        id: crypto.randomUUID(),
        ownerKey,
        userId: params.userId,
        guestToken: params.guestToken,
        yearMonth: window.yearMonth,
        sessionId: params.sessionId,
        status: "started",
        won: false,
        prizeGranted: false,
        bonusXp: 0,
        startedAt: now.toISOString(),
        completedAt: null,
      })
      .run();
  } catch {
    throw new Error("MONTHLY_WHEEL_ALREADY_PLAYED");
  }

  return { yearMonth: window.yearMonth };
}

export async function finalizeMonthlyWheelAttempt(params: {
  sessionId: string;
  userId: string | null;
  roundsWon: number;
  totalRounds: number;
}): Promise<{ won: boolean; prizeGranted: boolean; bonusXp: number } | null> {
  const attempt = await db
    .select()
    .from(monthlyWheelAttempts)
    .where(eq(monthlyWheelAttempts.sessionId, params.sessionId))
    .get();
  if (!attempt) return null;
  if (attempt.completedAt) {
    return { won: Boolean(attempt.won), prizeGranted: Boolean(attempt.prizeGranted), bonusXp: attempt.bonusXp };
  }

  const won = params.totalRounds > 0 && params.roundsWon >= params.totalRounds;
  const bonusXp = won ? MONTHLY_WHEEL_WIN_XP : 0;
  const ts = new Date().toISOString();
  let prizeGranted = false;

  if (won && params.userId) {
    try {
      await db
        .insert(userEntitlements)
        .values({
          id: crypto.randomUUID(),
          userId: params.userId,
          kind: MONTHLY_WHEEL_PRIZE_KIND,
          source: MONTHLY_WHEEL_PRIZE_SOURCE,
          yearMonth: attempt.yearMonth,
          status: "granted",
          grantedAt: ts,
          metadataJson: JSON.stringify({
            prize: "+1 бесплатный месяц Pro",
            bonusXp,
            sessionId: params.sessionId,
          }),
        })
        .run();
      prizeGranted = true;
    } catch {
      prizeGranted = true;
    }
  }

  await db
    .update(monthlyWheelAttempts)
    .set({
      status: won ? "won" : "lost",
      won,
      prizeGranted,
      bonusXp,
      completedAt: ts,
    })
    .where(eq(monthlyWheelAttempts.id, attempt.id))
    .run();

  return { won, prizeGranted, bonusXp };
}

export async function getMonthlyWheelStatus(params: {
  userId: string | null;
  guestToken: string | null;
  now?: Date;
}) {
  const window = await getMonthlyWheelWindow(params.now ?? new Date());
  const ownerKey = ownerKeyFor(params.userId, params.guestToken);
  const attempt = ownerKey ? await getMonthlyWheelAttempt(ownerKey, window.yearMonth) : null;
  const entitlement =
    params.userId
      ? await db
          .select()
          .from(userEntitlements)
          .where(
            and(
              eq(userEntitlements.userId, params.userId),
              eq(userEntitlements.kind, MONTHLY_WHEEL_PRIZE_KIND),
              eq(userEntitlements.yearMonth, window.yearMonth)
            )
          )
          .get()
      : null;

  return {
    window,
    attempt: attempt
      ? {
          status: attempt.status,
          won: Boolean(attempt.won),
          prizeGranted: Boolean(attempt.prizeGranted),
          bonusXp: attempt.bonusXp,
          sessionId: attempt.sessionId,
          completedAt: attempt.completedAt,
        }
      : null,
    prize: entitlement
      ? {
          kind: entitlement.kind,
          status: entitlement.status,
          label: "+1 бесплатный месяц Pro",
          grantedAt: entitlement.grantedAt,
        }
      : null,
  };
}
