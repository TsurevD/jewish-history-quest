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

export function getAdminOverviewData() {
  const personStatusRows = db
    .select({
      status: persons.publicationStatus,
      count: sql<number>`count(*)`,
    })
    .from(persons)
    .groupBy(persons.publicationStatus)
    .all();

  const [{ count: totalRiddles }] = db
    .select({ count: sql<number>`count(*)` })
    .from(riddles)
    .all();
  const [{ count: totalQuests }] = db
    .select({ count: sql<number>`count(*)` })
    .from(quests)
    .all();
  const [{ count: totalQuizPacks }] = db
    .select({ count: sql<number>`count(*)` })
    .from(quizNightPacks)
    .all();
  const [{ count: totalUsers }] = db
    .select({ count: sql<number>`count(*)` })
    .from(users)
    .all();
  const [{ count: totalRooms }] = db
    .select({ count: sql<number>`count(*)` })
    .from(quizNightRooms)
    .all();

  const allVisuals = db.select().from(visualAssets).all();
  const visualsByReadiness: Record<string, number> = {};
  for (const v of allVisuals) {
    visualsByReadiness[v.readinessStatus] =
      (visualsByReadiness[v.readinessStatus] ?? 0) + 1;
  }

  const allSessions = db.select().from(gameSessions).all();
  const modeStats: Record<
    string,
    { started: number; completed: number; avgScore: number; totalScore: number }
  > = {};
  for (const s of allSessions) {
    const entry = modeStats[s.mode] ?? {
      started: 0,
      completed: 0,
      avgScore: 0,
      totalScore: 0,
    };
    entry.started += 1;
    if (s.status === "completed") {
      entry.completed += 1;
      entry.totalScore += s.score;
    }
    modeStats[s.mode] = entry;
  }
  for (const key of Object.keys(modeStats)) {
    const m = modeStats[key];
    m.avgScore = m.completed > 0 ? Math.round(m.totalScore / m.completed) : 0;
  }

  const allAnswers = db
    .select({ isCorrect: gameAnswers.isCorrect })
    .from(gameAnswers)
    .all();
  const answerAccuracyPct =
    allAnswers.length > 0
      ? Math.round(
          (allAnswers.filter((a) => a.isCorrect).length / allAnswers.length) * 100
        )
      : 0;

  const eventCounts = db
    .select({
      eventName: analyticsEvents.eventName,
      count: sql<number>`count(*)`,
    })
    .from(analyticsEvents)
    .groupBy(analyticsEvents.eventName)
    .all();

  const recentAuditLogs = db
    .select()
    .from(contentAuditLogs)
    .orderBy(desc(contentAuditLogs.createdAt))
    .limit(30)
    .all();

  const personList = db
    .select({
      id: persons.id,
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
    .all();

  return {
    content: {
      personsByStatus: Object.fromEntries(
        personStatusRows.map((r) => [r.status, r.count])
      ),
      totalPersons: personList.length,
      totalRiddles,
      totalQuests,
      totalQuizPacks,
      persons: personList,
    },
    visuals: {
      total: allVisuals.length,
      byReadiness: visualsByReadiness,
      aiReconstructions: allVisuals.filter((v) => v.isAiReconstruction).length,
      items: allVisuals.map((v) => ({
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
      totalGameSessions: allSessions.length,
      completedGameSessions: allSessions.filter((s) => s.status === "completed").length,
      totalAnswers: allAnswers.length,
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
