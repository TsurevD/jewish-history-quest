// ============================================================================
// JHQ CONTENT INTELLIGENCE & CAPACITY CALCULATOR (PR 5)
// Strictly distinguishes persons, dossiers, riddles, unique questions,
// published tasks, verified tasks, and game instances.
// Uses indexed SQL GROUP BY aggregates — zero full-table loads into memory.
// ============================================================================

import { eq, sql } from "drizzle-orm";
import {
  audioAssets,
  db,
  gameAnswers,
  gameGenerationCandidates,
  gamePublications,
  gameSessions,
  persons,
  quests,
  quizNightPacks,
  riddles,
  visualAssets,
} from "@/db";
import { CLASSIC_CROSSWORD_PUZZLE } from "@/lib/crossword-data";
import { INVESTIGATION_CASES, REBUS_PUZZLES } from "@/lib/detective-rebus-data";
import { JHQ_EPOCHS } from "@/lib/knowledge-intelligence";
import { KLEZMER_QUIZ_PACKS } from "@/lib/klezmer-quizzes";
import { PHOTO_QUIZ_PACKS } from "@/lib/photo-quizzes";
import { SATIRE_CARDS } from "@/lib/satire-data";
import { TRUTH_OR_SATIRE_ITEMS } from "@/lib/truth-satire-data";
import { VISUAL_CLUE_MYSTERIES } from "@/lib/visual-mysteries-data";
import { CRYPTIC_CROSSWORD_PACKS, WORD_SEARCH_PACKS } from "@/lib/word-puzzles-data";

export const DAILY_CAPACITY_SCENARIOS = [5, 10, 15, 20] as const;

export function buildCapacityScenarios(uniqueAvailable: number) {
  const safe = Math.max(0, Math.floor(uniqueAvailable));
  return {
    availableUnique: safe,
    daysAt5: Math.floor(safe / 5),
    daysAt10: Math.floor(safe / 10),
    daysAt15: Math.floor(safe / 15),
    daysAt20: Math.floor(safe / 20),
  };
}

export async function getContentIntelligenceOverview(options?: { userId?: string }) {
  const [
    personAggRows,
    riddleStatusAgg,
    [{ totalRiddles, uniqueQuestions }],
    riddlesByEraDiff,
    [{ count: totalQuests }],
    [{ count: publishedQuests }],
    [{ count: totalQuizPacks }],
    [{ count: totalVisuals }],
    [{ count: pendingVisuals }],
  ] = await Promise.all([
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
        count: sql<number>`count(*)`,
      })
      .from(riddles)
      .groupBy(riddles.publicationStatus)
      .all(),

    db
      .select({
        totalRiddles: sql<number>`count(*)`,
        uniqueQuestions: sql<number>`count(distinct lower(trim(${riddles.question})))`,
      })
      .from(riddles)
      .all(),

    db
      .select({
        era: persons.era,
        difficulty: riddles.difficulty,
        verifiedFlag: sql<number>`case when ${persons.verificationStatus} = 'Подтверждено' and ${persons.publicationStatus} = 'published' then 1 else 0 end`,
        count: sql<number>`count(*)`,
      })
      .from(riddles)
      .innerJoin(persons, eq(riddles.personId, persons.id))
      .where(eq(riddles.publicationStatus, "published"))
      .groupBy(persons.era, riddles.difficulty, sql`case when ${persons.verificationStatus} = 'Подтверждено' and ${persons.publicationStatus} = 'published' then 1 else 0 end`)
      .all(),

    db.select({ count: sql<number>`count(*)` }).from(quests).all(),
    db
      .select({ count: sql<number>`count(*)` })
      .from(quests)
      .where(eq(quests.publicationStatus, "published"))
      .all(),
    db.select({ count: sql<number>`count(*)` }).from(quizNightPacks).all(),
    db.select({ count: sql<number>`count(*)` }).from(visualAssets).all(),
    db
      .select({ count: sql<number>`count(*)` })
      .from(visualAssets)
      .where(sql`${visualAssets.publicationStatus} IN ('draft', 'reviewed')`)
      .all(),
  ]);

  let audioAssetsCount: number | null = null;
  let publishedGamesCount: number | null = null;
  let pendingCandidatesCount: number | null = null;
  try {
    const [{ count: aCnt }] = await db.select({ count: sql<number>`count(*)` }).from(audioAssets).all();
    audioAssetsCount = aCnt;
  } catch {
    audioAssetsCount = null;
  }
  try {
    const [{ count: pubCnt }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(gamePublications)
      .where(eq(gamePublications.status, "published"))
      .all();
    publishedGamesCount = pubCnt;
    const [{ count: candCnt }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(gameGenerationCandidates)
      .where(sql`${gameGenerationCandidates.editorialStatus} IN ('generated', 'validating', 'needs_revision')`)
      .all();
    pendingCandidatesCount = candCnt;
  } catch {
    publishedGamesCount = null;
    pendingCandidatesCount = null;
  }

  let totalPersons = 0;
  let publishedPersons = 0;
  let verifiedCanonical = 0;
  let verifiedLegacyMismatch = 0;
  let draftPersons = 0;
  let reviewedPersons = 0;
  let archivedPersons = 0;

  for (const r of personAggRows) {
    totalPersons += r.count;
    if (r.publicationStatus === "published") publishedPersons += r.count;
    else if (r.publicationStatus === "draft") draftPersons += r.count;
    else if (r.publicationStatus === "reviewed") reviewedPersons += r.count;
    else if (r.publicationStatus === "archived") archivedPersons += r.count;

    if (r.verificationStatus === "Подтверждено") verifiedCanonical += r.count;
    else if (r.verificationStatus.toLowerCase() === "verified") verifiedLegacyMismatch += r.count;
  }

  let publishedRiddles = 0;
  let draftRiddles = 0;
  let archivedRiddles = 0;
  for (const r of riddleStatusAgg) {
    if (r.publicationStatus === "published") publishedRiddles += r.count;
    else if (r.publicationStatus === "draft") draftRiddles += r.count;
    else if (r.publicationStatus === "archived") archivedRiddles += r.count;
  }

  // Verified + published pool by epoch & difficulty
  const byEpoch = new Map<string, number>();
  const byDifficulty = new Map<number, number>();
  let totalVerifiedPublishedRiddles = 0;

  for (const row of riddlesByEraDiff) {
    if (row.verifiedFlag !== 1) continue;
    totalVerifiedPublishedRiddles += row.count;
    byEpoch.set(row.era, (byEpoch.get(row.era) ?? 0) + row.count);
    byDifficulty.set(row.difficulty, (byDifficulty.get(row.difficulty) ?? 0) + row.count);
  }

  // Optional personalized remaining capacity excluding completed questions for a user
  let completedByUserCount = 0;
  if (options?.userId?.trim()) {
    const row = await db
      .select({
        cnt: sql<number>`count(distinct ${gameAnswers.questionId})`,
      })
      .from(gameAnswers)
      .innerJoin(gameSessions, eq(gameAnswers.sessionId, gameSessions.id))
      .where(eq(gameSessions.userId, options.userId.trim()))
      .get();
    completedByUserCount = Number(row?.cnt ?? 0);
  }

  const remainingForUser = Math.max(0, totalVerifiedPublishedRiddles - completedByUserCount);

  const staticFormatsCapacity = [
    { format: "crossword", units: 1, detail: `${CLASSIC_CROSSWORD_PUZZLE.words.length} words` },
    { format: "cryptic_crossword", units: CRYPTIC_CROSSWORD_PACKS.length, detail: "packs" },
    { format: "word_search", units: WORD_SEARCH_PACKS.length, detail: "packs" },
    { format: "investigation", units: INVESTIGATION_CASES.length, detail: "cases" },
    { format: "rebus", units: REBUS_PUZZLES.length, detail: "puzzles" },
    { format: "satire", units: SATIRE_CARDS.length, detail: "cards" },
    { format: "truth_or_satire", units: TRUTH_OR_SATIRE_ITEMS.length, detail: "items" },
    { format: "visual_mysteries", units: VISUAL_CLUE_MYSTERIES.length, detail: "dossiers" },
    {
      format: "photo_quiz",
      units: PHOTO_QUIZ_PACKS.reduce((s, p) => s + p.questions.length, 0),
      detail: `${PHOTO_QUIZ_PACKS.length} packs`,
    },
    {
      format: "klezmer_quiz",
      units: KLEZMER_QUIZ_PACKS.reduce((s, p) => s + p.questions.length, 0),
      detail: `${KLEZMER_QUIZ_PACKS.length} packs`,
    },
  ].map((f) => ({ ...f, ...buildCapacityScenarios(f.units) }));

  return {
    meta: {
      estimatedRowsRead:
        personAggRows.length +
        riddleStatusAgg.length +
        riddlesByEraDiff.length +
        6,
      filteredUserId: options?.userId?.trim() || null,
    },
    inventory: {
      totalPersons,
      totalDossiers: totalPersons,
      publishedPersons,
      verifiedPersonsCanonical: verifiedCanonical,
      verifiedPersonsLegacyMismatch: verifiedLegacyMismatch,
      unverifiedPersons: totalPersons - (verifiedCanonical + verifiedLegacyMismatch),
      draftPersons,
      reviewedPersons,
      archivedPersons,
      totalRiddles,
      uniqueQuestions,
      duplicateQuestions: Math.max(0, totalRiddles - uniqueQuestions),
      publishedQuestions: publishedRiddles,
      verifiedPublishedQuestions: totalVerifiedPublishedRiddles,
      draftQuestions: draftRiddles,
      archivedQuestions: archivedRiddles,
      pendingModeration: draftPersons + reviewedPersons + pendingVisuals + (pendingCandidatesCount ?? 0),
      totalQuests,
      publishedQuests,
      totalQuizNightPacks: totalQuizPacks,
      totalVisualAssets: totalVisuals,
      audioAssetsCount,
      publishedGameFactoryInstances: publishedGamesCount,
    },
    reconciliation: {
      activeDb: { persons: totalPersons, riddles: totalRiddles, visuals: totalVisuals },
      storefrontReported: { persons: 3212, riddles: 9636, portraits: 114, note: "homepage_reported_pr0" },
      repoCanonicalJson: { persons: 4000, riddles: 12000, visuals: 265, note: "batches_01_to_40_outside_pr1_5" },
    },
    capacity: {
      overall: buildCapacityScenarios(totalVerifiedPublishedRiddles),
      afterUserCompleted: options?.userId?.trim()
        ? {
            completedByUser: completedByUserCount,
            ...buildCapacityScenarios(remainingForUser),
          }
        : null,
      byEpoch: JHQ_EPOCHS.map((era) => ({
        era,
        ...buildCapacityScenarios(byEpoch.get(era) ?? 0),
      })),
      byDifficulty: [1, 2, 3, 4, 5].map((difficulty) => ({
        difficulty,
        ...buildCapacityScenarios(byDifficulty.get(difficulty) ?? 0),
      })),
      byStaticFormat: staticFormatsCapacity,
    },
  };
}
