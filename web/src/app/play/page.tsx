import { asc, eq } from "drizzle-orm";
import { Gamepad2 } from "lucide-react";
import { db, quests } from "@/db";
import { CATEGORY_LIST, ERA_ORDER } from "@/lib/persons-repo";
import { PlayHub } from "@/components/PlayHub";
import { PageHeader } from "@/components/PageHeader";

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
    <>
      <PageHeader
        icon={Gamepad2}
        eyebrow="Игровая арена"
        title="Выберите, как играть"
        description="6 режимов — от быстрой викторины до исторических расследований. Ответы проверяются на сервере, каждая победа открывает карточку в коллекции."
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <PlayHub
          eras={ERA_ORDER}
          categories={CATEGORY_LIST}
          pilotQuests={pilotQuests}
          initialMode={initialMode}
          initialCategory={params.category}
        />
      </div>
    </>
  );
}
