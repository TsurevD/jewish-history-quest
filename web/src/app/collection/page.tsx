import { eq } from "drizzle-orm";
import { Sparkles } from "lucide-react";
import { db, userCollection } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { getAllPublishedPersons, RARITY_ORDER } from "@/lib/persons-repo";
import { getReadyVisualsMap } from "@/lib/media";
import { CollectionAlbum } from "@/components/CollectionAlbum";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function CollectionPage() {
  const identity = await getRequestIdentity();
  const all = getAllPublishedPersons();
  const { cardByPersonId } = getReadyVisualsMap();

  const unlockedMap = new Map<string, { unlockedAt: string; unlockedVia: string }>();

  if (identity.ownerKey) {
    const ownedRows = db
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

  const entries = all.map((person) => {
    const own = unlockedMap.get(person.id);
    const card = cardByPersonId.get(person.id);
    return {
      person,
      unlocked: Boolean(own),
      unlockedAt: own?.unlockedAt ?? null,
      unlockedVia: own?.unlockedVia ?? null,
      // Collectible art is revealed only after unlocking
      cardArtSrc: own && card ? card.mobileSrc : null,
      hasCustomArt: Boolean(card),
    };
  });

  // Show unlocked cards first, then cards with custom collector art
  entries.sort((a, b) => {
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
    if (a.hasCustomArt !== b.hasCustomArt) return a.hasCustomArt ? -1 : 1;
    return a.person.eraSortYear - b.person.eraSortYear;
  });

  return (
    <>
      <PageHeader
        icon={Sparkles}
        eyebrow="Альбом достижений"
        title="Коллекция карточек"
        description="Каждый верный ответ открывает карточку исторической личности. Соберите все четыре уровня редкости — вплоть до Архивной."
        backdropSrc="/api/media/derived/webp/illustrations/JQV-ILL-0004_tablet_768w.webp"
        stats={[
          { value: `${unlockedMap.size}/${entries.length}`, label: "открыто" },
        ]}
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <CollectionAlbum entries={entries} rarities={RARITY_ORDER} />
      </div>
    </>
  );
}
