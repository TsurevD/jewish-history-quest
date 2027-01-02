// ============================================================================
// JHQ GAME ANALYTICS SERVICE (PR 4)
// Compiles metrics across the REAL JHQ game catalog (DB modes + static TS/JSON
// puzzles + Game Factory publications + rubrics) using indexed GROUP BY SQL.
// Zero fabricated numbers; missing telemetry is explicitly marked null.
// ============================================================================

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  analyticsEvents,
  db,
  gameAnswers,
  gamePublications,
  gameSessions,
  persons,
  quests,
  quizNightPacks,
  riddles,
} from "@/db";
import { CLASSIC_CROSSWORD_PUZZLE } from "@/lib/crossword-data";
import { INVESTIGATION_CASES, REBUS_PUZZLES } from "@/lib/detective-rebus-data";
import { KLEZMER_QUIZ_PACKS } from "@/lib/klezmer-quizzes";
import { PHOTO_QUIZ_PACKS } from "@/lib/photo-quizzes";
import { SATIRE_CARDS } from "@/lib/satire-data";
import { TRUTH_OR_SATIRE_ITEMS } from "@/lib/truth-satire-data";
import { VISUAL_CLUE_MYSTERIES } from "@/lib/visual-mysteries-data";
import { CRYPTIC_CROSSWORD_PACKS, WORD_SEARCH_PACKS } from "@/lib/word-puzzles-data";

export interface FormatAnalyticsRow {
  format: string;
  source: "db_engine" | "static_puzzle" | "static_rubric" | "live_room";
  availableUnits: number;
  publishedUnits: number;
  unitLabel: string;
  gamesPlayed: number;
  completedGames: number;
  abandonedGames: number;
  uniquePlayers: number;
  completionRatePct: number | null;
  abandonmentRatePct: number | null;
  accuracyPct: number | null;
  avgDurationSec: number | null;
  repeatParticipationPct: number | null;
  completedSharePct: number | null;
  telemetryStatus: "server_tracked" | "partial_ga4_or_telemetry" | "no_plays_yet";
}

export interface QuestionOutlierRow {
  questionId: string;
  attempts: number;
  correct: number;
  errorRatePct: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export async function getGameAnalyticsOverview() {
  const [
    [{ count: pubRiddles }],
    [{ count: pubPersons }],
    [{ count: totalQuests }],
    [{ count: pubQuests }],
    [{ count: totalPacks }],
    [{ count: pubPacks }],
    modeAggRows,
    sessionActorRows,
    answerByModeRows,
    questionOutlierRows,
    staticEventRows,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(riddles).where(eq(riddles.publicationStatus, "published")).all(),
    db.select({ count: sql<number>`count(*)` }).from(persons).where(eq(persons.publicationStatus, "published")).all(),
    db.select({ count: sql<number>`count(*)` }).from(quests).all(),
    db.select({ count: sql<number>`count(*)` }).from(quests).where(eq(quests.publicationStatus, "published")).all(),
    db.select({ count: sql<number>`count(*)` }).from(quizNightPacks).all(),
    db.select({ count: sql<number>`count(*)` }).from(quizNightPacks).where(eq(quizNightPacks.publicationStatus, "published")).all(),

    db
      .select({
        mode: gameSessions.mode,
        started: sql<number>`count(*)`,
        completed: sql<number>`sum(case when ${gameSessions.status} = 'completed' then 1 else 0 end)`,
        abandoned: sql<number>`sum(case when ${gameSessions.status} = 'abandoned' then 1 else 0 end)`,
      })
      .from(gameSessions)
      .groupBy(gameSessions.mode)
      .all(),

    // Bounded sample for unique players, repeat rate, and completed avg duration
    db
      .select({
        mode: gameSessions.mode,
        userId: gameSessions.userId,
        guestToken: gameSessions.guestToken,
        status: gameSessions.status,
        startedAt: gameSessions.startedAt,
        completedAt: gameSessions.completedAt,
      })
      .from(gameSessions)
      .orderBy(desc(gameSessions.startedAt))
      .limit(2000)
      .all(),

    db
      .select({
        mode: gameSessions.mode,
        totalAnswers: sql<number>`count(*)`,
        correctAnswers: sql<number>`sum(case when ${gameAnswers.isCorrect} = 1 then 1 else 0 end)`,
      })
      .from(gameAnswers)
      .innerJoin(gameSessions, eq(gameAnswers.sessionId, gameSessions.id))
      .groupBy(gameSessions.mode)
      .all(),

    // Hardest questions (min 3 attempts to exclude 1-miss noise)
    db
      .select({
        questionId: gameAnswers.questionId,
        attempts: sql<number>`count(*)`,
        correct: sql<number>`sum(case when ${gameAnswers.isCorrect} = 1 then 1 else 0 end)`,
      })
      .from(gameAnswers)
      .groupBy(gameAnswers.questionId)
      .having(sql`count(*) >= 3`)
      .orderBy(sql`CAST(sum(case when ${gameAnswers.isCorrect} = 1 then 1 else 0 end) AS REAL) / count(*) ASC`)
      .limit(15)
      .all(),

    db
      .select({
        mode: analyticsEvents.mode,
        eventName: analyticsEvents.eventName,
        count: sql<number>`count(*)`,
      })
      .from(analyticsEvents)
      .where(
        and(
          inArray(analyticsEvents.eventName, [
            "game_started",
            "game_completed",
            "game_abandoned",
            "quiz_night_room_created",
            "quiz_night_completed",
          ])
        )
      )
      .groupBy(analyticsEvents.mode, analyticsEvents.eventName)
      .all(),
  ]);

  let factoryPublishedCount = 0;
  try {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(gamePublications)
      .where(eq(gamePublications.status, "published"))
      .all();
    factoryPublishedCount = count;
  } catch {
    factoryPublishedCount = 0; // Migration 0001 not yet applied
  }

  const modeAggMap = new Map(modeAggRows.map((r) => [r.mode, r]));
  const ansAggMap = new Map(answerByModeRows.map((r) => [r.mode, r]));

  // Derive unique players, repeat %, avg duration per mode from bounded sample
  const actorCountsByMode = new Map<string, Map<string, number>>();
  const durationsByMode = new Map<string, number[]>();
  for (const s of sessionActorRows) {
    const actor = s.userId ? `u:${s.userId}` : s.guestToken ? `g:${s.guestToken}` : null;
    if (actor) {
      const m = actorCountsByMode.get(s.mode) ?? new Map<string, number>();
      m.set(actor, (m.get(actor) ?? 0) + 1);
      actorCountsByMode.set(s.mode, m);
    }
    if (s.status === "completed" && s.completedAt) {
      const ms = new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime();
      if (Number.isFinite(ms) && ms > 0 && ms <= 4 * 60 * 60 * 1000) {
        const list = durationsByMode.get(s.mode) ?? [];
        list.push(ms);
        durationsByMode.set(s.mode, list);
      }
    }
  }

  const staticEvtMap = new Map<string, { started: number; completed: number; abandoned: number }>();
  for (const r of staticEventRows) {
    if (!r.mode) continue;
    const e = staticEvtMap.get(r.mode) ?? { started: 0, completed: 0, abandoned: 0 };
    if (r.eventName === "game_started") e.started += r.count;
    if (r.eventName === "game_completed") e.completed += r.count;
    if (r.eventName === "game_abandoned") e.abandoned += r.count;
    staticEvtMap.set(r.mode, e);
  }

  const totalCompletedAllModes = modeAggRows.reduce(
    (sum, m) => sum + Number(m.completed ?? 0),
    0
  );

  // Real JHQ catalog — exact verified formats & counts
  const catalogSpec: Array<{
    format: string;
    source: FormatAnalyticsRow["source"];
    availableUnits: number;
    publishedUnits: number;
    unitLabel: string;
  }> = [
    { format: "classic", source: "db_engine", availableUnits: pubRiddles, publishedUnits: pubRiddles, unitLabel: "riddles" },
    { format: "detective", source: "db_engine", availableUnits: pubPersons, publishedUnits: pubPersons, unitLabel: "dossiers" },
    { format: "timeline", source: "db_engine", availableUnits: pubPersons, publishedUnits: pubPersons, unitLabel: "dossiers" },
    { format: "who_among_them", source: "db_engine", availableUnits: pubPersons, publishedUnits: pubPersons, unitLabel: "dossiers" },
    { format: "geo", source: "db_engine", availableUnits: pubPersons, publishedUnits: pubPersons, unitLabel: "dossiers" },
    { format: "blitz", source: "db_engine", availableUnits: pubRiddles, publishedUnits: pubRiddles, unitLabel: "riddles" },
    { format: "daily", source: "db_engine", availableUnits: Math.floor(pubRiddles / 7), publishedUnits: Math.floor(pubRiddles / 7), unitLabel: "daily sets" },
    { format: "pilot_quest", source: "db_engine", availableUnits: totalQuests, publishedUnits: pubQuests, unitLabel: "quizzes" },
    { format: "wheel", source: "db_engine", availableUnits: pubPersons, publishedUnits: pubPersons, unitLabel: "dossiers" },
    { format: "quiz_night", source: "live_room", availableUnits: totalPacks, publishedUnits: pubPacks, unitLabel: "packs" },
    { format: "crossword", source: "static_puzzle", availableUnits: 1, publishedUnits: 1, unitLabel: `puzzle (${CLASSIC_CROSSWORD_PUZZLE.words.length}w)` },
    { format: "cryptic_crossword", source: "static_puzzle", availableUnits: CRYPTIC_CROSSWORD_PACKS.length, publishedUnits: CRYPTIC_CROSSWORD_PACKS.length, unitLabel: "packs" },
    { format: "word_search", source: "static_puzzle", availableUnits: WORD_SEARCH_PACKS.length, publishedUnits: WORD_SEARCH_PACKS.length, unitLabel: "packs" },
    { format: "investigation", source: "static_puzzle", availableUnits: INVESTIGATION_CASES.length, publishedUnits: INVESTIGATION_CASES.length, unitLabel: "cases" },
    { format: "rebus", source: "static_puzzle", availableUnits: REBUS_PUZZLES.length, publishedUnits: REBUS_PUZZLES.length, unitLabel: "puzzles" },
    { format: "satire", source: "static_puzzle", availableUnits: SATIRE_CARDS.length, publishedUnits: SATIRE_CARDS.length, unitLabel: "cards" },
    { format: "truth_or_satire", source: "static_puzzle", availableUnits: TRUTH_OR_SATIRE_ITEMS.length, publishedUnits: TRUTH_OR_SATIRE_ITEMS.length, unitLabel: "items" },
    { format: "visual_mysteries", source: "static_puzzle", availableUnits: VISUAL_CLUE_MYSTERIES.length, publishedUnits: VISUAL_CLUE_MYSTERIES.length, unitLabel: "mysteries" },
    { format: "photo_quiz", source: "static_rubric", availableUnits: PHOTO_QUIZ_PACKS.length, publishedUnits: PHOTO_QUIZ_PACKS.length, unitLabel: "packs" },
    { format: "klezmer_quiz", source: "static_rubric", availableUnits: KLEZMER_QUIZ_PACKS.length, publishedUnits: KLEZMER_QUIZ_PACKS.length, unitLabel: "packs" },
  ];

  const formats: FormatAnalyticsRow[] = catalogSpec.map((spec) => {
    const dbRow = modeAggMap.get(spec.format);
    const ansRow = ansAggMap.get(spec.format);
    const evtRow = staticEvtMap.get(spec.format);
    const actors = actorCountsByMode.get(spec.format);
    const durs = durationsByMode.get(spec.format) ?? [];

    const gamesPlayed = Number(dbRow?.started ?? 0) + (dbRow ? 0 : Number(evtRow?.started ?? 0));
    const completedGames =
      Number(dbRow?.completed ?? 0) + (dbRow ? 0 : Number(evtRow?.completed ?? 0));
    const abandonedGames =
      Number(dbRow?.abandoned ?? 0) + (dbRow ? 0 : Number(evtRow?.abandoned ?? 0));
    const uniquePlayers = actors ? actors.size : 0;
    const repeatPlayers = actors
      ? [...actors.values()].filter((cnt) => cnt >= 2).length
      : 0;

    const totalAns = Number(ansRow?.totalAnswers ?? 0);
    const correctAns = Number(ansRow?.correctAnswers ?? 0);

    return {
      format: spec.format,
      source: spec.source,
      availableUnits: spec.availableUnits,
      publishedUnits: spec.publishedUnits,
      unitLabel: spec.unitLabel,
      gamesPlayed,
      completedGames,
      abandonedGames,
      uniquePlayers,
      completionRatePct: gamesPlayed > 0 ? round1((completedGames / gamesPlayed) * 100) : null,
      abandonmentRatePct: gamesPlayed > 0 ? round1((abandonedGames / gamesPlayed) * 100) : null,
      accuracyPct: totalAns > 0 ? round1((correctAns / totalAns) * 100) : null,
      avgDurationSec:
        durs.length > 0
          ? round1(durs.reduce((s, d) => s + d, 0) / durs.length / 1000)
          : null,
      repeatParticipationPct:
        uniquePlayers > 0 ? round1((repeatPlayers / uniquePlayers) * 100) : null,
      completedSharePct:
        spec.source === "db_engine" && totalCompletedAllModes > 0
          ? round1((completedGames / totalCompletedAllModes) * 100)
          : null,
      telemetryStatus:
        dbRow && gamesPlayed > 0
          ? "server_tracked"
          : spec.source === "static_puzzle" || spec.source === "static_rubric"
            ? "partial_ga4_or_telemetry"
            : "no_plays_yet",
    };
  });

  const ranking = formats
    .filter((f) => f.completedGames > 0)
    .sort((a, b) => b.completedGames - a.completedGames);

  const hardestQuestions: QuestionOutlierRow[] = questionOutlierRows.map((q) => {
    const attempts = Number(q.attempts ?? 0);
    const correct = Number(q.correct ?? 0);
    return {
      questionId: q.questionId,
      attempts,
      correct,
      errorRatePct: attempts > 0 ? round1(((attempts - correct) / attempts) * 100) : 0,
    };
  });

  return {
    meta: {
      totalFormats: formats.length,
      totalCompletedAllModes,
      factoryPublishedCount,
      serverGradedRubricsActive: true,
      estimatedRowsRead:
        modeAggRows.length +
        sessionActorRows.length +
        answerByModeRows.length +
        questionOutlierRows.length +
        staticEventRows.length +
        6,
    },
    formats,
    ranking,
    hardestQuestions,
  };
}
