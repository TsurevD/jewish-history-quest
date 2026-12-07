import { eq } from "drizzle-orm";
import { db, userCollection } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { getAllPublishedPersons, RARITY_ORDER } from "@/lib/persons-repo";
import { CollectionAlbum } from "@/components/CollectionAlbum";

export const dynamic = "force-dynamic";

export default async function CollectionPage() {
  const identity = await getRequestIdentity();
  const all = getAllPublishedPersons();

  const unlockedMap = new Map<
    string,
    { unlockedAt: string; unlockedVia: string }
  >();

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
    return {
      person,
      unlocked: Boolean(own),
      unlockedAt: own?.unlockedAt ?? null,
      unlockedVia: own?.unlockedVia ?? null,
    };
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          Альбом достижений · 4 уровня редкости
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
          Историческая коллекция карточек
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
          Решайте загадки, исторические расследования и квесты, чтобы собрать все{" "}
          {entries.length} карточек — от Классических до Архивной редкости.
        </p>
      </div>

      <CollectionAlbum entries={entries} rarities={RARITY_ORDER} />
    </div>
  );
}
