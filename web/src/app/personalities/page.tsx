import {
  CATEGORY_LIST,
  ERA_ORDER,
  getAllPublishedPersons,
  RARITY_ORDER,
} from "@/lib/persons-repo";
import { PersonalitiesCatalog } from "@/components/PersonalitiesCatalog";

export const dynamic = "force-dynamic";

export default async function PersonalitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; era?: string; category?: string; rarity?: string }>;
}) {
  const params = await searchParams;
  const persons = getAllPublishedPersons();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          Исследовательское ядро JCWC · Слой 1
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
          Исторические личности
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
          Каждая запись прошла многоуровневую проверку по критериям K1–K5, снабжена
          подтверждением происхождения, библиографическими источниками и связана с
          интерактивными игровыми режимами.
        </p>
      </div>

      <PersonalitiesCatalog
        initialPersons={persons}
        eras={ERA_ORDER}
        categories={CATEGORY_LIST}
        rarities={RARITY_ORDER}
        initialFilters={{
          q: params.q,
          era: params.era,
          category: params.category,
          rarity: params.rarity,
        }}
      />
    </div>
  );
}
