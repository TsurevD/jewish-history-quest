import { eq } from "drizzle-orm";
import { Sparkles } from "lucide-react";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { db, userCollection } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { CATEGORY_LIST, ERA_ORDER, getAllPublishedPersons, RARITY_ORDER, toCardVisual } from "@/lib/persons-repo";
import { getReadyVisualsMap } from "@/lib/media";
import { CollectionAlbum, type CollectionCardEntry } from "@/components/CollectionAlbum";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

/** Index into a lookup table, appending unknown values so nothing is lost. */
function indexIn(table: string[], value: string): number {
  const idx = table.indexOf(value);
  if (idx !== -1) return idx;
  table.push(value);
  return table.length - 1;
}

export default async function CollectionPage() {
  const identity = await getRequestIdentity();
  const all = await getAllPublishedPersons();
  const { cardByPersonId } = await getReadyVisualsMap();

  const unlockedMap = new Map<string, { unlockedAt: string; unlockedVia: string }>();

  if (!STATIC_DEMO && identity.ownerKey) {
    const ownedRows = await db
      .select()
      .from(userCollection)
      .where(eq(userCollection.ownerKey, identity.ownerKey))
      .all();
    for (const row of ownedRows) {
      unlockedMap.set(row.personId, {
        unlockedAt: row.unlockedAt,
        unlockedVia: row.unlockedVia,
      });
    }
  }

  // Lookup tables keep the 1 200-card payload compact: locked cards ship only
  // an id + 3 small indices instead of the full person record (~2.7 MB before).
  const eras: string[] = [...ERA_ORDER];
  const categories: string[] = [...CATEGORY_LIST];
  const rarities: string[] = [...RARITY_ORDER];

  const sortable = all.map((person) => {
    const own = unlockedMap.get(person.id);
    const card = cardByPersonId.get(person.id);
    const entry: CollectionCardEntry = {
      id: person.id,
      e: indexIn(eras, person.era),
      c: indexIn(categories, person.primaryCategory),
      r: indexIn(rarities, person.cardRarity),
      ...(card ? { art: 1 as const } : {}),
      ...(own
        ? {
            u: {
              fullName: person.fullName,
              cardTagline: person.cardTagline,
              visual: toCardVisual(person.visual),
              // Collectible art is revealed only after unlocking
              cardArtSrc: card ? card.mobileSrc : null,
              unlockedVia: own.unlockedVia ?? null,
            },
          }
        : {}),
    };
    return { entry, eraSortYear: person.eraSortYear };
  });

  // Show unlocked cards first, then cards with custom collector art
  sortable.sort((a, b) => {
    const au = Boolean(a.entry.u);
    const bu = Boolean(b.entry.u);
    if (au !== bu) return au ? -1 : 1;
    const aa = Boolean(a.entry.art);
    const ba = Boolean(b.entry.art);
    if (aa !== ba) return aa ? -1 : 1;
    return a.eraSortYear - b.eraSortYear;
  });
  const entries = sortable.map((s) => s.entry);
  const unlockedCount = entries.filter((e) => e.u).length;

  return (
    <>
      <PageHeader
        icon={Sparkles}
        eyebrow="Альбом достижений"
        title="Коллекция карточек"
        description="Каждый верный ответ открывает карточку исторической личности. Соберите все четыре уровня редкости — вплоть до Архивной."
        backdropSrc="/media/derived/webp/illustrations/JQV-ILL-0004_tablet_768w.webp"
        stats={[{ value: `${unlockedCount}/${entries.length}`, label: "открыто" }]}
      />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <CollectionAlbum
          entries={entries}
          eras={eras}
          categories={categories}
          rarities={rarities}
          rarityOrder={RARITY_ORDER}
        />
      </div>
    </>
  );
}
