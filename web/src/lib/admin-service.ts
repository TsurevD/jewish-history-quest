import { desc, sql } from "drizzle-orm";
import {
  analyticsEvents,
  contentAuditLogs,
  db,
  gameAnswers,
  gameSessions,
  persons,
  quests,
  quizNightPacks,
  quizNightRooms,
  riddles,
  users,
  visualAssets,
} from "@/db";

/**
 * Refactored in PR 2 to use SQL GROUP BY / COUNT aggregates and bounded limits
 * instead of loading full `game_sessions`, `game_answers`, `visual_assets`, or
 * `persons` tables into worker memory (protects Cloudflare D1 5M/day read quota).
 */
export async function getAdminOverviewData(options?: {
  personsLimit?: number;
  visualsLimit?: number;
}) {
  const personsLimit = Math.max(1, Math.min(500, options?.personsLimit ?? 200));
  const visualsLimit = Math.max(1, Math.min(500, options?.visualsLimit ?? 200));

  const [
    personStatusRows,
    batchStatusRows,
    [{ count: totalRiddles }],
    [{ count: totalQuests }],
    [{ count: totalQuizPacks }],
    [{ count: totalUsers }],
    [{ count: totalRooms }],
    visualReadinessRows,
    [{ count: totalVisuals }],
    [{ count: aiReconstructions }],
    modeAggRows,
    answerAggRow,
    eventCounts,
    recentAuditLogs,
    personList,
    visualItems,
  ] = await Promise.all([
    db
      .select({
        status: persons.publicationStatus,
        count: sql<number>`count(*)`,
      })
      .from(persons)
      .groupBy(persons.publicationStatus)
      .all(),

    db
      .select({
        batchId: persons.batchId,
        publicationStatus: persons.publicationStatus,
        count: sql<number>`count(*)`,
      })
      .from(persons)
      .groupBy(persons.batchId, persons.publicationStatus)
      .all(),

    db.select({ count: sql<number>`count(*)` }).from(riddles).all(),
    db.select({ count: sql<number>`count(*)` }).from(quests).all(),
    db.select({ count: sql<number>`count(*)` }).from(quizNightPacks).all(),
    db.select({ count: sql<number>`count(*)` }).from(users).all(),
    db.select({ count: sql<number>`count(*)` }).from(quizNightRooms).all(),

    db
      .select({
        readinessStatus: visualAssets.readinessStatus,
        count: sql<number>`count(*)`,
      })
      .from(visualAssets)
      .groupBy(visualAssets.readinessStatus)
      .all(),

    db.select({ count: sql<number>`count(*)` }).from(visualAssets).all(),

    db
      .select({ count: sql<number>`count(*)` })
      .from(visualAssets)
      .where(sql`${visualAssets.isAiReconstruction} = 1`)
      .all(),

    db
      .select({
        mode: gameSessions.mode,
        started: sql<number>`count(*)`,
        completed: sql<number>`sum(case when ${gameSessions.status} = 'completed' then 1 else 0 end)`,
        completedScoreSum: sql<number>`sum(case when ${gameSessions.status} = 'completed' then ${gameSessions.score} else 0 end)`,
      })
      .from(gameSessions)
      .groupBy(gameSessions.mode)
      .all(),

    db
      .select({
        totalAnswers: sql<number>`count(*)`,
        correctAnswers: sql<number>`sum(case when ${gameAnswers.isCorrect} = 1 then 1 else 0 end)`,
      })
      .from(gameAnswers)
      .get(),

    db
      .select({
        eventName: analyticsEvents.eventName,
        count: sql<number>`count(*)`,
      })
      .from(analyticsEvents)
      .groupBy(analyticsEvents.eventName)
      .all(),

    db
      .select()
      .from(contentAuditLogs)
      .orderBy(desc(contentAuditLogs.createdAt))
      .limit(30)
      .all(),

    db
      .select({
        id: persons.id,
        batchId: persons.batchId,
        fullName: persons.fullName,
        era: persons.era,
        primaryCategory: persons.primaryCategory,
        verificationStatus: persons.verificationStatus,
        confidenceLevel: persons.confidenceLevel,
        publicationStatus: persons.publicationStatus,
        reviewedBy: persons.reviewedBy,
        updatedAt: persons.updatedAt,
      })
      .from(persons)
      .orderBy(desc(persons.updatedAt))
      .limit(personsLimit)
      .all(),

    db
      .select({
        assetId: visualAssets.assetId,
        title: visualAssets.title,
        visualCategory: visualAssets.visualCategory,
        license: visualAssets.license,
        author: visualAssets.author,
        isAiReconstruction: visualAssets.isAiReconstruction,
        verificationStatus: visualAssets.verificationStatus,
        readinessStatus: visualAssets.readinessStatus,
        publicationStatus: visualAssets.publicationStatus,
        linkedPersonIdsJson: visualAssets.linkedPersonIdsJson,
      })
      .from(visualAssets)
      .limit(visualsLimit)
      .all(),
  ]);

  const batchMap = new Map<
    string,
    {
      batchId: string;
      total: number;
      published: number;
      draft: number;
      reviewed: number;
      archived: number;
    }
  >();
  let totalPersons = 0;
  for (const row of batchStatusRows) {
    totalPersons += row.count;
    const b = batchMap.get(row.batchId) ?? {
      batchId: row.batchId,
      total: 0,
      published: 0,
      draft: 0,
      reviewed: 0,
      archived: 0,
    };
    b.total += row.count;
    if (row.publicationStatus === "published") b.published += row.count;
    else if (row.publicationStatus === "draft") b.draft += row.count;
    else if (row.publicationStatus === "reviewed") b.reviewed += row.count;
    else if (row.publicationStatus === "archived") b.archived += row.count;
    batchMap.set(row.batchId, b);
  }
  const batchesSummary = [...batchMap.values()].sort((a, b) =>
    a.batchId.localeCompare(b.batchId)
  );

  const modeStats: Record<
    string,
    { started: number; completed: number; avgScore: number; totalScore: number }
  > = {};
  let totalGameSessions = 0;
  let completedGameSessions = 0;
  for (const m of modeAggRows) {
    const started = Number(m.started ?? 0);
    const completed = Number(m.completed ?? 0);
    const totalScore = Number(m.completedScoreSum ?? 0);
    totalGameSessions += started;
    completedGameSessions += completed;
    modeStats[m.mode] = {
      started,
      completed,
      totalScore,
      avgScore: completed > 0 ? Math.round(totalScore / completed) : 0,
    };
  }

  const totalAnswers = Number(answerAggRow?.totalAnswers ?? 0);
  const correctAnswers = Number(answerAggRow?.correctAnswers ?? 0);
  const answerAccuracyPct =
    totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0;

  return {
    content: {
      personsByStatus: Object.fromEntries(
        personStatusRows.map((r) => [r.status, r.count])
      ),
      batchesSummary,
      totalPersons,
      totalRiddles,
      totalQuests,
      totalQuizPacks,
      persons: personList,
    },
    visuals: {
      total: totalVisuals,
      byReadiness: Object.fromEntries(
        visualReadinessRows.map((r) => [r.readinessStatus, r.count])
      ),
      aiReconstructions,
      items: visualItems.map((v) => ({
        assetId: v.assetId,
        title: v.title,
        visualCategory: v.visualCategory,
        license: v.license,
        author: v.author,
        isAiReconstruction: Boolean(v.isAiReconstruction),
        verificationStatus: v.verificationStatus,
        readinessStatus: v.readinessStatus,
        publicationStatus: v.publicationStatus,
        linkedPersonIds: JSON.parse(v.linkedPersonIdsJson || "[]") as string[],
      })),
    },
    analytics: {
      totalUsers,
      totalGameSessions,
      completedGameSessions,
      totalAnswers,
      answerAccuracyPct,
      totalQuizNightRooms: totalRooms,
      modeStats,
      eventsByName: Object.fromEntries(
        eventCounts.map((e) => [e.eventName, e.count])
      ),
    },
    auditLogs: recentAuditLogs,
  };
}
