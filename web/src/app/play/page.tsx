import { asc, eq } from "drizzle-orm";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { db, quests } from "@/db";
import { CATEGORY_LIST, ERA_ORDER } from "@/lib/persons-repo";
import { PlayHub } from "@/components/PlayHub";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set([
  "classic",
  "blitz",
  "daily",
  "detective",
  "timeline",
  "who_among_them",
  "geo",
  "pilot_quest",
  "word_search",
  "cryptic_crossword",
  "investigation",
  "rebus",
  "satire",
  "truth_or_satire",
]);

export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; category?: string }>;
}) {
  if (STATIC_DEMO) {
    return (
      <PlayHub
        eras={ERA_ORDER}
        categories={CATEGORY_LIST}
        pilotQuests={[]}
        initialMode="classic"
      />
    );
  }

  const params = await searchParams;
  const pilotQuests = await db
    .select({
      questId: quests.questId,
      questNumber: quests.questNumber,
      title: quests.title,
      difficulty: quests.difficulty,
    })
    .from(quests)
    .where(eq(quests.publicationStatus, "published"))
    .orderBy(asc(quests.questNumber))
    .all();

  const initialMode =
    params.mode && ALLOWED_MODES.has(params.mode)
      ? (params.mode as
          | "classic"
          | "blitz"
          | "daily"
          | "detective"
          | "timeline"
          | "who_among_them"
          | "geo"
          | "pilot_quest"
          | "word_search"
          | "cryptic_crossword"
          | "investigation"
          | "rebus"
          | "satire"
          | "truth_or_satire")
      : "classic";

  return (
    <PlayHub
      eras={ERA_ORDER}
      categories={CATEGORY_LIST}
      pilotQuests={pilotQuests}
      initialMode={initialMode}
      initialCategory={params.category}
    />
  );
}
