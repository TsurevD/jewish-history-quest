import { asc, eq } from "drizzle-orm";
import { db, quests } from "@/db";
import { CATEGORY_LIST, ERA_ORDER } from "@/lib/persons-repo";
import { PlayHub } from "@/components/PlayHub";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set([
  "classic",
  "detective",
  "timeline",
  "who_among_them",
  "geo",
  "pilot_quest",
]);

export default async function PlayPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; category?: string }>;
}) {
  const params = await searchParams;
  const pilotQuests = db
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
          | "detective"
          | "timeline"
          | "who_among_them"
          | "geo"
          | "pilot_quest")
      : "classic";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8">
        <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          Игровой движок · Античит-подсчёт на сервере
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
          Играть в Jewish History Quest
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
          Выберите один из 6 режимов: от классической викторины и исторического
          детектива до 20 сюжетных квестов и хронологической «Машины времени».
        </p>
      </div>

      <PlayHub
        eras={ERA_ORDER}
        categories={CATEGORY_LIST}
        pilotQuests={pilotQuests}
        initialMode={initialMode}
        initialCategory={params.category}
      />
    </div>
  );
}
