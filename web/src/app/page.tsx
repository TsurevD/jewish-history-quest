import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { db, persons, riddles, visualAssets } from "@/db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const [{ count: personCount }] = db
    .select({ count: sql<number>`count(*)` })
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .all();

  const [{ count: riddleCount }] = db
    .select({ count: sql<number>`count(*)` })
    .from(riddles)
    .where(eq(riddles.publicationStatus, "published"))
    .all();

  const [{ count: visualCount }] = db
    .select({ count: sql<number>`count(*)` })
    .from(visualAssets)
    .where(eq(visualAssets.publicationStatus, "published"))
    .all();

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="font-display text-4xl font-bold text-[var(--color-ink)]">
        Jewish History Quest
      </h1>
      <p className="mt-3 text-lg text-[var(--color-ink-muted)]">
        Платформа инициализирована: {personCount} личностей, {riddleCount} загадок,{" "}
        {visualCount} визуальных ассетов.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/personalities"
          className="rounded-lg bg-[var(--color-ink)] px-4 py-2 text-sm font-medium text-white"
        >
          Каталог личностей
        </Link>
      </div>
    </div>
  );
}
