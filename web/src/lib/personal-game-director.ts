// ============================================================================
// JHQ PERSONAL GAME DIRECTOR — PR 8B + H2 + Phase 3 (M1, M2, M5)
//   - M1: Honors supported formats honestly (never substitutes unsupported modes),
//         applies epochs/categories/difficulty/topics in SQL, respects IANA
//         timezone + DST + all 6 frequencies (`daily`, `weekdays`, `weekends`,
//         `3x_week`, `weekly`, `custom`), and discloses EN/HE -> RU fallback.
//   - M2: Integrates fresh server-graded answers into `game_sessions` +
//         `game_answers` (mode='daily_quest') WITHOUT double-counting questions
//         already answered in another session. Never touches `rubric_attempts`.
//   - M5: Uses normalized `daily_quest_answers` (`UNIQUE(package_id, task_id)`)
//         with atomic `onConflictDoNothing` + SQL aggregates — safe under
//         concurrent `Promise.all` submissions!
// ============================================================================

import crypto from "crypto";
import { and, asc, desc, eq, gte, inArray, lte, ne, sql, type SQL } from "drizzle-orm";
import {
  analyticsEvents,
  dailyChallengeExclusions,
  dailyQuestAnswers,
  dailyQuestDeliveryLogs,
  dailyQuestPackages,
  db,
  gameAnswers,
  gameSessions,
  persons,
  riddles,
} from "@/db";
import { SUPPORTED_DAILY_QUEST_FORMATS } from "@/lib/daily-quest-constants";
import {
  getUserDailyQuestPreferences,
  type DailyQuestPreferences,
} from "@/lib/daily-quest-prefs-service";
import {
  evaluateDailySchedule,
  type ScheduleEvaluation,
} from "@/lib/daily-quest-schedule";

export interface PublicDailyTask {
  taskId: string;
  riddleId: string;
  personId: string;
  personName: string;
  era: string;
  category: string;
  difficulty: number;
  format: string;
  language: "ru";
  question: string;
  options: string[];
}

interface AnswerKeyEntry {
  correctOptionIndex: number;
  correctAnswer: string;
  explanation: string;
}

export interface SubmittedTaskResult {
  selectedIndex: number;
  isCorrect: boolean;
  correctOptionIndex: number;
  explanation: string;
  answeredAt: string;
}

export interface DeliveryMetadata {
  requestedFormats: string[];
  deliveredFormats: string[];
  unsupportedRequestedFormats: string[];
  languageRequested: "ru" | "en" | "he";
  languageDelivered: "ru";
  languageFallbackUsed: boolean;
  languageFallbackReason: string | null;
  schedule: ScheduleEvaluation | null;
}

export interface PublicDailyPackage {
  id: string;
  dayUtc: string;
  status: string;
  totalTasks: number;
  completedCount: number;
  correctCount: number;
  shortfallCount: number;
  shortfallReason: string | null;
  deliveryMeta: DeliveryMetadata;
  items: PublicDailyTask[];
  results: Record<string, SubmittedTaskResult>;
  createdAt: string;
  openedAt: string | null;
  completedAt: string | null;
  idempotentReplay: boolean;
}

export type DailyPackageOutcome =
  | { kind: "ok"; package: PublicDailyPackage }
  | { kind: "inactive"; package: null; reason: "SUBSCRIPTION_NOT_ACTIVE" }
  | { kind: "not_scheduled"; package: null; reason: "NOT_SCHEDULED_TODAY"; schedule: ScheduleEvaluation };

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function deterministicOffset(seed: string, total: number): number {
  if (total <= 1) return 0;
  const buf = crypto.createHash("sha256").update(seed).digest();
  return buf.readUInt32BE(0) % total;
}

async function buildAuthoritativeResults(
  pkg: typeof dailyQuestPackages.$inferSelect
): Promise<Record<string, SubmittedTaskResult>> {
  const rows = await db
    .select()
    .from(dailyQuestAnswers)
    .where(eq(dailyQuestAnswers.packageId, pkg.id))
    .all();

  if (rows.length === 0) {
    return parseJsonSafe<Record<string, SubmittedTaskResult>>(pkg.answersJson, {});
  }

  const keyMap = parseJsonSafe<Record<string, AnswerKeyEntry>>(pkg.serverAnswerKeyJson, {});
  const out: Record<string, SubmittedTaskResult> = {};
  for (const r of rows) {
    const k = keyMap[r.taskId];
    out[r.taskId] = {
      selectedIndex: r.selectedIndex,
      isCorrect: Boolean(r.serverIsCorrect),
      correctOptionIndex: k?.correctOptionIndex ?? -1,
      explanation: k?.explanation ?? "",
      answeredAt: r.answeredAt,
    };
  }
  return out;
}

async function toPublicPackage(
  row: typeof dailyQuestPackages.$inferSelect,
  idempotentReplay: boolean
): Promise<PublicDailyPackage> {
  const snap = parseJsonSafe<Record<string, unknown>>(row.configSnapshotJson, {});
  const items = parseJsonSafe<PublicDailyTask[]>(row.itemsJson, []);
  const results = await buildAuthoritativeResults(row);
  const completedCount = Object.keys(results).length;
  const correctCount = Object.values(results).filter((r) => r.isCorrect).length;

  const dm = (snap.deliveryMeta ?? {}) as Partial<DeliveryMetadata>;
  const reqLang =
    dm.languageRequested === "en" || dm.languageRequested === "he" ? dm.languageRequested : "ru";

  return {
    id: row.id,
    dayUtc: row.dayUtc,
    status: row.status,
    totalTasks: row.totalTasks,
    completedCount,
    correctCount,
    shortfallCount: row.shortfallCount,
    shortfallReason: row.shortfallReason ?? null,
    deliveryMeta: {
      requestedFormats: Array.isArray(dm.requestedFormats) ? dm.requestedFormats : [],
      deliveredFormats: Array.from(new Set(items.map((i) => i.format))),
      unsupportedRequestedFormats: Array.isArray(dm.unsupportedRequestedFormats)
        ? dm.unsupportedRequestedFormats
        : [],
      languageRequested: reqLang,
      languageDelivered: "ru",
      languageFallbackUsed: Boolean(dm.languageFallbackUsed ?? reqLang !== "ru"),
      languageFallbackReason: dm.languageFallbackReason ?? null,
      schedule: (dm.schedule as ScheduleEvaluation | null | undefined) ?? null,
    },
    items,
    results,
    createdAt: row.createdAt,
    openedAt: row.openedAt ?? null,
    completedAt: row.completedAt ?? null,
    idempotentReplay,
  };
}

export async function getOrCreateDailyPackageDetailed(
  userId: string,
  options?: {
    dayUtc?: string;
    now?: Date;
    forceGenerate?: boolean;
    allowInactiveForPreview?: boolean;
  }
): Promise<DailyPackageOutcome> {
  const now = options?.now ?? new Date();
  const prefs: DailyQuestPreferences = await getUserDailyQuestPreferences(userId);
  const schedule = evaluateDailySchedule({
    now,
    userId,
    frequency: prefs.frequency,
    timezone: prefs.timezone,
    customDays: prefs.customDays,
  });

  // Use explicit dayUtc when caller/tests pin a day, otherwise honor user's local calendar day
  const day = options?.dayUtc ?? schedule.userLocalDay ?? todayUtc();

  const existing = await db
    .select()
    .from(dailyQuestPackages)
    .where(and(eq(dailyQuestPackages.userId, userId), eq(dailyQuestPackages.dayUtc, day)))
    .get();
  if (existing) {
    return { kind: "ok", package: await toPublicPackage(existing, true) };
  }

  // Core 10-task daily quiz is available to every signed-in player.
  // Subscription still controls notification delivery, not access to today's mix.
  if (
    !options?.allowInactiveForPreview &&
    prefs.subscriptionStatus === "paused"
  ) {
    return { kind: "inactive", package: null, reason: "SUBSCRIPTION_NOT_ACTIVE" };
  }

  // Honor schedule unless explicitly bypassed (manual preview or explicit day override)
  if (!options?.forceGenerate && !options?.dayUtc && !schedule.scheduledToday) {
    return {
      kind: "not_scheduled",
      package: null,
      reason: "NOT_SCHEDULED_TODAY",
      schedule,
    };
  }

  const target = prefs.dailyTaskVolume || 10;
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400 * 1000).toISOString();

  // Separate supported vs unsupported requested formats honestly (M1)
  const requestedFormats = prefs.preferredFormats;
  const supportedSelected = requestedFormats.filter((f) =>
    SUPPORTED_DAILY_QUEST_FORMATS.includes(f)
  );
  const unsupportedRequestedFormats = requestedFormats.filter(
    (f) => !SUPPORTED_DAILY_QUEST_FORMATS.includes(f)
  );
  const activeFormats = supportedSelected.length > 0 ? supportedSelected : ["quiz"];

  // Language fallback transparency (verified riddles DB is currently Russian-only)
  const languageFallbackUsed = prefs.preferredLanguage !== "ru";
  const languageFallbackReason = languageFallbackUsed
    ? `Verified riddle corpus is currently Russian-only (ru); delivered ru instead of requested ${prefs.preferredLanguage}.`
    : null;

  // Bounded prior daily-package lookup for no_repeats
  const priorPkgIds = new Set<string>();
  if (prefs.repeatMode === "no_repeats") {
    const priorPkgs = await db
      .select({ itemsJson: dailyQuestPackages.itemsJson })
      .from(dailyQuestPackages)
      .where(eq(dailyQuestPackages.userId, userId))
      .orderBy(desc(dailyQuestPackages.dayUtc))
      .limit(120)
      .all();
    for (const p of priorPkgs) {
      const items = parseJsonSafe<PublicDailyTask[]>(p.itemsJson, []);
      for (const it of items) priorPkgIds.add(it.riddleId);
    }
  }

  // Bounded missed-question boost for spaced repetition
  const missedBefore = new Set<string>();
  if (prefs.repeatMode === "spaced_repetition") {
    const missedRows = await db
      .select({ questionId: gameAnswers.questionId })
      .from(gameAnswers)
      .innerJoin(gameSessions, eq(gameAnswers.sessionId, gameSessions.id))
      .where(and(eq(gameSessions.userId, userId), eq(gameAnswers.isCorrect, false)))
      .orderBy(desc(gameAnswers.answeredAt))
      .limit(100)
      .all();
    for (const m of missedRows) missedBefore.add(m.questionId);
  }

  // Strict SQL eligibility clause (H2 + M1)
  const conditions: SQL[] = [
    eq(riddles.publicationStatus, "published"),
    eq(persons.publicationStatus, "published"),
    eq(persons.verificationStatus, "Подтверждено"),
    sql`NOT EXISTS (
      SELECT 1 FROM daily_challenge_exclusions e
      WHERE e.is_active = 1
        AND (
          (e.entity_type = 'person' AND e.entity_id = ${riddles.personId})
          OR (e.entity_type = 'riddle' AND e.entity_id = ${riddles.riddleId})
        )
    )`,
  ];

  if (prefs.preferredEpochs.length > 0) {
    conditions.push(inArray(persons.era, prefs.preferredEpochs.slice(0, 6)));
  }
  if (prefs.preferredCategories.length > 0) {
    conditions.push(inArray(persons.primaryCategory, prefs.preferredCategories.slice(0, 8)));
  }
  if (prefs.difficultyPreference !== null) {
    const minD = Math.max(1, prefs.difficultyPreference - 1);
    const maxD = Math.min(5, prefs.difficultyPreference + 1);
    conditions.push(gte(riddles.difficulty, minD), lte(riddles.difficulty, maxD));
  }

  // Explicit topic keyword filter pushed into SQL (max 5 terms -> bounded params)
  const topicTerms = prefs.preferredTopics
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2)
    .slice(0, 5);
  if (topicTerms.length > 0) {
    const topicClauses = topicTerms.map((term) => {
      const pattern = `%${term}%`;
      return sql`(
        lower(${riddles.question}) LIKE ${pattern}
        OR lower(${persons.mainAchievement}) LIKE ${pattern}
        OR lower(${persons.detailedBiography}) LIKE ${pattern}
        OR lower(${persons.profession}) LIKE ${pattern}
      )`;
    });
    conditions.push(sql`(${sql.join(topicClauses, sql` OR `)})`);
  }

  if (prefs.repeatMode === "no_repeats") {
    conditions.push(
      sql`NOT EXISTS (
        SELECT 1 FROM game_answers ga
        INNER JOIN game_sessions gs ON gs.id = ga.session_id
        WHERE gs.user_id = ${userId} AND ga.question_id = ${riddles.riddleId}
      )`
    );
  } else if (prefs.repeatMode === "spaced_repetition") {
    conditions.push(
      sql`NOT EXISTS (
        SELECT 1 FROM game_answers ga
        INNER JOIN game_sessions gs ON gs.id = ga.session_id
        WHERE gs.user_id = ${userId}
          AND ga.question_id = ${riddles.riddleId}
          AND ga.is_correct = 1
          AND ga.answered_at >= ${sevenDaysAgo}
      )`
    );
  }

  const whereClause = and(...conditions);

  const countRow = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(riddles)
    .innerJoin(persons, eq(riddles.personId, persons.id))
    .where(whereClause)
    .get();
  const totalEligible = Number(countRow?.c ?? 0);

  const windowSize = Math.min(80, Math.max(40, target * 4));
  const maxWindows = 6;
  const startOffset = deterministicOffset(`${userId}:${day}`, totalEligible);
  const activeFormatSet = new Set(activeFormats);

  type CandidateRow = {
    riddleId: string;
    personId: string;
    question: string;
    optionsJson: string;
    correctOptionIndex: number;
    correctAnswer: string;
    explanation: string;
    difficulty: number;
    gameModesJson: string;
    personName: string;
    era: string;
    category: string;
  };

  const collected: Array<{ row: CandidateRow; score: number; modes: string[] }> = [];
  const seenInPackage = new Set<string>();
  let scanned = 0;
  let cursor = startOffset;

  if (totalEligible > 0) {
    for (let win = 0; win < maxWindows && collected.length < target && scanned < totalEligible; win++) {
      const limit = Math.min(windowSize, totalEligible - cursor, totalEligible - scanned);
      if (limit <= 0) break;

      const batch = await db
        .select({
          riddleId: riddles.riddleId,
          personId: riddles.personId,
          question: riddles.question,
          optionsJson: riddles.optionsJson,
          correctOptionIndex: riddles.correctOptionIndex,
          correctAnswer: riddles.correctAnswer,
          explanation: riddles.explanation,
          difficulty: riddles.difficulty,
          gameModesJson: riddles.gameModesJson,
          personName: persons.fullName,
          era: persons.era,
          category: persons.primaryCategory,
        })
        .from(riddles)
        .innerJoin(persons, eq(riddles.personId, persons.id))
        .where(whereClause)
        .orderBy(asc(riddles.riddleId))
        .limit(limit)
        .offset(cursor)
        .all();

      scanned += batch.length;
      if (batch.length === 0) break;
      cursor = (cursor + batch.length) % totalEligible;

      for (const r of batch) {
        if (seenInPackage.has(r.riddleId)) continue;
        if (prefs.repeatMode === "no_repeats" && priorPkgIds.has(r.riddleId)) continue;
        const opts = parseJsonSafe<string[]>(r.optionsJson, []);
        if (opts.length < 2) continue;

        const modes = parseJsonSafe<string[]>(r.gameModesJson, []);
        let score = 0;
        if (prefs.difficultyPreference !== null) {
          score += Math.max(0, 25 - Math.abs(r.difficulty - prefs.difficultyPreference) * 10);
        }
        if (modes.some((m) => activeFormatSet.has(m))) score += 20;
        if (prefs.repeatMode === "spaced_repetition" && missedBefore.has(r.riddleId)) score += 30;
        score += deterministicOffset(`${userId}:${day}:${r.riddleId}`, 256) / 256;

        seenInPackage.add(r.riddleId);
        collected.push({ row: r, score, modes });
      }
    }
  }

  collected.sort((a, b) => b.score - a.score);

  const picked: PublicDailyTask[] = [];
  const answerKey: Record<string, AnswerKeyEntry> = {};
  for (let i = 0; i < Math.min(target, collected.length); i++) {
    const item = collected[i];
    const taskId = `TASK-${i + 1}`;
    const opts = parseJsonSafe<string[]>(item.row.optionsJson, []);
    // Honest format attribution — NEVER claim an unsupported format was delivered!
    const matchedMode = item.modes.find((m) => activeFormatSet.has(m));
    const deliveredFormat = matchedMode ?? (activeFormats.includes("quiz") ? "quiz" : activeFormats[0]);

    picked.push({
      taskId,
      riddleId: item.row.riddleId,
      personId: item.row.personId,
      personName: item.row.personName,
      era: item.row.era,
      category: item.row.category,
      difficulty: item.row.difficulty,
      format: deliveredFormat,
      language: "ru",
      question: item.row.question,
      options: opts,
    });
    answerKey[taskId] = {
      correctOptionIndex: item.row.correctOptionIndex,
      correctAnswer: item.row.correctAnswer,
      explanation: item.row.explanation,
    };
  }

  const shortfallCount = Math.max(0, target - picked.length);
  const shortfallReason =
    shortfallCount > 0
      ? `Only ${picked.length} of ${target} eligible published+verified ('Подтверждено') tasks matched your current filters & repeat policy. No unverified or draft items were inserted.`
      : null;

  const deliveryMeta: DeliveryMetadata = {
    requestedFormats,
    deliveredFormats: Array.from(new Set(picked.map((p) => p.format))),
    unsupportedRequestedFormats,
    languageRequested: prefs.preferredLanguage,
    languageDelivered: "ru",
    languageFallbackUsed,
    languageFallbackReason,
    schedule,
  };

  const ts = now.toISOString();
  const id = `DQP-${crypto.randomUUID().slice(0, 12)}`;

  await db
    .insert(dailyQuestPackages)
    .values({
      id,
      userId,
      dayUtc: day,
      status: "generated",
      configSnapshotJson: JSON.stringify({
        dailyTaskVolume: target,
        preferredFormats: requestedFormats,
        preferredEpochs: prefs.preferredEpochs,
        preferredCategories: prefs.preferredCategories,
        preferredTopics: prefs.preferredTopics,
        difficultyPreference: prefs.difficultyPreference,
        repeatMode: prefs.repeatMode,
        deliveryMeta,
        selectionMeta: { totalEligible, startOffset, scannedRows: scanned },
      }),
      itemsJson: JSON.stringify(picked),
      serverAnswerKeyJson: JSON.stringify(answerKey),
      answersJson: "{}",
      totalTasks: picked.length,
      completedCount: 0,
      correctCount: 0,
      shortfallCount,
      shortfallReason,
      createdAt: ts,
    })
    .onConflictDoNothing()
    .run();

  const persisted = await db
    .select()
    .from(dailyQuestPackages)
    .where(and(eq(dailyQuestPackages.userId, userId), eq(dailyQuestPackages.dayUtc, day)))
    .get();
  if (!persisted) throw new Error("PACKAGE_CREATE_FAILED");

  if (persisted.id === id) {
    for (const ch of prefs.notificationChannels) {
      await db
        .insert(dailyQuestDeliveryLogs)
        .values({
          id: `DLV-${crypto.randomUUID().slice(0, 12)}`,
          packageId: id,
          userId,
          channel: ch,
          status: ch === "in_app" ? "recorded_in_app" : "draft_only",
          detail:
            ch === "in_app"
              ? "Available in /daily-quest runner."
              : "External delivery disabled; no message sent.",
          createdAt: ts,
        })
        .run();
    }

    await db
      .insert(analyticsEvents)
      .values({
        id: crypto.randomUUID(),
        eventName: "daily_challenge_generated",
        userId,
        mode: "daily_quest",
        metadataJson: JSON.stringify({
          package_id: id,
          day_utc: day,
          total_tasks: picked.length,
          shortfall_count: shortfallCount,
          language_fallback_used: languageFallbackUsed,
          eligible_pool_size: totalEligible,
          rows_scanned: scanned,
        }),
        createdAt: ts,
      })
      .run();
  }

  return { kind: "ok", package: await toPublicPackage(persisted, persisted.id !== id) };
}

/** Backwards-compatible wrapper returning PublicDailyPackage | null */
export async function getOrCreateDailyPackage(
  userId: string,
  options?: { dayUtc?: string; allowInactiveForPreview?: boolean; forceGenerate?: boolean }
): Promise<PublicDailyPackage | null> {
  const outcome = await getOrCreateDailyPackageDetailed(userId, options);
  return outcome.package;
}

export async function openDailyPackage(
  userId: string,
  packageId: string
): Promise<PublicDailyPackage> {
  const pkg = await db
    .select()
    .from(dailyQuestPackages)
    .where(and(eq(dailyQuestPackages.id, packageId), eq(dailyQuestPackages.userId, userId)))
    .get();
  if (!pkg) throw new Error("PACKAGE_NOT_FOUND");

  if (pkg.status === "generated") {
    const ts = new Date().toISOString();
    await db
      .update(dailyQuestPackages)
      .set({ status: "opened", openedAt: ts })
      .where(and(eq(dailyQuestPackages.id, packageId), eq(dailyQuestPackages.status, "generated")))
      .run();
    await db
      .insert(analyticsEvents)
      .values({
        id: crypto.randomUUID(),
        eventName: "daily_challenge_opened",
        userId,
        mode: "daily_quest",
        metadataJson: JSON.stringify({ package_id: packageId, day_utc: pkg.dayUtc }),
        createdAt: ts,
      })
      .run();
    const updated = await db
      .select()
      .from(dailyQuestPackages)
      .where(eq(dailyQuestPackages.id, packageId))
      .get();
    return toPublicPackage(updated!, false);
  }
  return toPublicPackage(pkg, true);
}

/**
 * M5 + M2: Atomic normalized answer submission (`daily_quest_answers`).
 * Safe under concurrent Promise.all submissions — never loses an answer,
 * never double-counts scoring/analytics, and integrates trusted server-graded
 * answers into `game_sessions` + `game_answers` without duplicating across sessions.
 */
export async function submitDailyPackageAnswer(
  userId: string,
  packageId: string,
  taskId: string,
  selectedIndex: number
): Promise<{
  result: SubmittedTaskResult;
  package: PublicDailyPackage;
  idempotentReplay: boolean;
}> {
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0) {
    throw new Error("INVALID_SELECTED_INDEX");
  }

  const pkg = await db
    .select()
    .from(dailyQuestPackages)
    .where(and(eq(dailyQuestPackages.id, packageId), eq(dailyQuestPackages.userId, userId)))
    .get();
  if (!pkg) throw new Error("PACKAGE_NOT_FOUND");

  const keyMap = parseJsonSafe<Record<string, AnswerKeyEntry>>(pkg.serverAnswerKeyJson, {});
  const key = keyMap[taskId];
  if (!key) throw new Error("TASK_NOT_FOUND");

  const items = parseJsonSafe<PublicDailyTask[]>(pkg.itemsJson, []);
  const taskMeta = items.find((i) => i.taskId === taskId);
  const taskIdx = Math.max(0, items.findIndex((i) => i.taskId === taskId));

  const ts = new Date().toISOString();
  const isCorrect = selectedIndex === key.correctOptionIndex;
  const attemptId = `DQA-${crypto.randomUUID().slice(0, 12)}`;

  // Atomic insert guarded by UNIQUE(package_id, task_id)
  await db
    .insert(dailyQuestAnswers)
    .values({
      id: attemptId,
      packageId,
      taskId,
      userId,
      riddleId: taskMeta?.riddleId ?? taskId,
      personId: taskMeta?.personId ?? null,
      selectedIndex,
      serverIsCorrect: isCorrect,
      answeredAt: ts,
    })
    .onConflictDoNothing()
    .run();

  const stored = await db
    .select()
    .from(dailyQuestAnswers)
    .where(
      and(eq(dailyQuestAnswers.packageId, packageId), eq(dailyQuestAnswers.taskId, taskId))
    )
    .get();
  if (!stored) throw new Error("ANSWER_PERSIST_FAILED");

  const isFresh = stored.id === attemptId;
  const result: SubmittedTaskResult = {
    selectedIndex: stored.selectedIndex,
    isCorrect: Boolean(stored.serverIsCorrect),
    correctOptionIndex: key.correctOptionIndex,
    explanation: key.explanation,
    answeredAt: stored.answeredAt,
  };

  if (isFresh) {
    // Authoritative SQL aggregate over normalized daily_quest_answers (race-safe!)
    const agg = await db
      .select({
        cnt: sql<number>`COUNT(*)`,
        corr: sql<number>`COALESCE(SUM(${dailyQuestAnswers.serverIsCorrect}), 0)`,
      })
      .from(dailyQuestAnswers)
      .where(eq(dailyQuestAnswers.packageId, packageId))
      .get();

    const completedCount = Number(agg?.cnt ?? 0);
    const correctCount = Number(agg?.corr ?? 0);
    const allDone = pkg.totalTasks > 0 && completedCount >= pkg.totalTasks;

    // Sync package header counters atomically without regressing 'completed'
    await db
      .update(dailyQuestPackages)
      .set({
        completedCount,
        correctCount,
        openedAt: pkg.openedAt ?? ts,
        status: sql`CASE WHEN ${dailyQuestPackages.status} = 'completed' THEN 'completed' ELSE 'in_progress' END`,
      })
      .where(eq(dailyQuestPackages.id, packageId))
      .run();

    // Atomic single-winner claim for 'completed' transition (prevents duplicate events under Promise.all)
    let transitionedToCompleted = false;
    if (allDone) {
      const claimed = await db
        .update(dailyQuestPackages)
        .set({ status: "completed", completedAt: ts })
        .where(
          and(
            eq(dailyQuestPackages.id, packageId),
            ne(dailyQuestPackages.status, "completed")
          )
        )
        .returning({ id: dailyQuestPackages.id })
        .get();
      transitionedToCompleted = Boolean(claimed);
    }

    // M2: Integrate trusted server-graded answer into `game_sessions` + `game_answers`
    // WITHOUT double-counting a question already recorded for this user in another session!
    const sessionId = `dqs-${packageId}`;
    await db
      .insert(gameSessions)
      .values({
        id: sessionId,
        userId,
        mode: "daily_quest",
        configJson: JSON.stringify({ packageId, dayUtc: pkg.dayUtc }),
        questionPayloadJson: "[]",
        currentIndex: completedCount,
        score: correctCount * 100,
        maxScore: pkg.totalTasks * 100,
        correctCount,
        totalQuestions: pkg.totalTasks,
        status: allDone ? "completed" : "active",
        startedAt: pkg.createdAt,
        lastActivityAt: ts,
        completedAt: allDone ? ts : null,
      })
      .onConflictDoUpdate({
        target: gameSessions.id,
        set: {
          currentIndex: completedCount,
          score: correctCount * 100,
          correctCount,
          status: allDone ? "completed" : "active",
          lastActivityAt: ts,
          completedAt: allDone ? ts : null,
        },
      })
      .run();

    const riddleId = taskMeta?.riddleId ?? taskId;
    const priorGameAnswer = await db
      .select({ id: gameAnswers.id })
      .from(gameAnswers)
      .innerJoin(gameSessions, eq(gameAnswers.sessionId, gameSessions.id))
      .where(and(eq(gameSessions.userId, userId), eq(gameAnswers.questionId, riddleId)))
      .get();

    if (!priorGameAnswer) {
      await db
        .insert(gameAnswers)
        .values({
          id: `dga-${attemptId}`,
          sessionId,
          questionIndex: taskIdx,
          questionId: riddleId,
          personId: taskMeta?.personId ?? null,
          submittedPayloadJson: JSON.stringify({ selectedOptionIndex: selectedIndex, source: "daily_quest" }),
          isCorrect,
          pointsAwarded: isCorrect ? 100 : 0,
          answeredAt: ts,
        })
        .onConflictDoNothing()
        .run();
    }

    await db
      .insert(analyticsEvents)
      .values({
        id: crypto.randomUUID(),
        eventName: "question_answered",
        userId,
        mode: "daily_quest",
        metadataJson: JSON.stringify({
          package_id: packageId,
          riddle_id: riddleId,
          is_correct: isCorrect,
          server_graded: true,
        }),
        createdAt: ts,
      })
      .run();

    if (transitionedToCompleted) {
      await db
        .insert(analyticsEvents)
        .values({
          id: crypto.randomUUID(),
          eventName: "daily_challenge_completed",
          userId,
          mode: "daily_quest",
          metadataJson: JSON.stringify({
            package_id: packageId,
            day_utc: pkg.dayUtc,
            completed_count: completedCount,
            correct_count: correctCount,
          }),
          createdAt: ts,
        })
        .run();
    }
  }

  const updated = await db
    .select()
    .from(dailyQuestPackages)
    .where(eq(dailyQuestPackages.id, packageId))
    .get();
  return {
    result,
    package: await toPublicPackage(updated!, !isFresh),
    idempotentReplay: !isFresh,
  };
}

export async function addDailyChallengeExclusion(input: {
  entityType: "person" | "riddle" | "game";
  entityId: string;
  reason: string;
  actorUserId: string;
}) {
  const ts = new Date().toISOString();
  const id = `EXCL-${crypto.randomUUID().slice(0, 12)}`;
  await db
    .insert(dailyChallengeExclusions)
    .values({
      id,
      entityType: input.entityType,
      entityId: input.entityId.trim(),
      reason: input.reason.trim().slice(0, 300) || "Excluded by admin",
      excludedByUserId: input.actorUserId,
      isActive: 1,
      createdAt: ts,
    })
    .onConflictDoUpdate({
      target: [dailyChallengeExclusions.entityType, dailyChallengeExclusions.entityId],
      set: {
        isActive: 1,
        reason: input.reason.trim().slice(0, 300) || "Excluded by admin",
        excludedByUserId: input.actorUserId,
      },
    })
    .run();
  return { id, entityType: input.entityType, entityId: input.entityId };
}

export async function removeDailyChallengeExclusion(entityType: string, entityId: string) {
  await db
    .update(dailyChallengeExclusions)
    .set({ isActive: 0 })
    .where(
      and(
        eq(dailyChallengeExclusions.entityType, entityType),
        eq(dailyChallengeExclusions.entityId, entityId)
      )
    )
    .run();
}
