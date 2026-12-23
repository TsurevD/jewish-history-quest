import { Users } from "lucide-react";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import {
  CATALOG_PAGE_SIZE,
  CATALOG_SORT_KEYS,
  CATEGORY_LIST,
  ERA_ORDER,
  getAllPublishedPersons,
  getCatalogFacets,
  queryCatalogPage,
  RARITY_ORDER,
  type CatalogSortKey,
} from "@/lib/persons-repo";
import { PersonalitiesCatalog, type CatalogFilters } from "@/components/PersonalitiesCatalog";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;

function one(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.length <= 120 ? s : undefined;
}

function parseFilters(sp: SP): CatalogFilters {
  const pick = (v: string | undefined, allowed: readonly string[]) =>
    v && allowed.includes(v) ? v : "all";
  const diff = one(sp.difficulty);
  const sort = one(sp.sort);
  return {
    q: one(sp.q) ?? "",
    era: pick(one(sp.era), ERA_ORDER),
    category: pick(one(sp.category), CATEGORY_LIST),
    rarity: pick(one(sp.rarity), RARITY_ORDER),
    difficulty: diff && /^[1-5]$/.test(diff) ? diff : "all",
    onlyPortraits: one(sp.portrait) === "1",
    sort: sort && (CATALOG_SORT_KEYS as readonly string[]).includes(sort) ? (sort as CatalogSortKey) : "featured",
  };
}

export default async function PersonalitiesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const filters = STATIC_DEMO
    ? parseFilters({})
    : parseFilters(await searchParams);
  const all = await getAllPublishedPersons();
  const facets = await getCatalogFacets(all);
  const firstPage = await queryCatalogPage(
    {
      q: filters.q,
      era: filters.era,
      category: filters.category,
      rarity: filters.rarity,
      difficulty: filters.difficulty === "all" ? undefined : Number(filters.difficulty),
      hasPortrait: filters.onlyPortraits,
      sort: filters.sort,
    },
    0,
    CATALOG_PAGE_SIZE,
    all
  );

  return (
    <>
      <PageHeader
        icon={Users}
        eyebrow="Исследовательское ядро JCWC"
        title="Исторические личности"
        description="Каждое досье проверено по критериям K1–K5 и снабжено источниками о происхождении и достижениях."
        stats={[
          { value: facets.total, label: "досье" },
          { value: facets.withPortrait, label: "с портретом" },
          { value: 6, label: "эпох" },
        ]}
      />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <PersonalitiesCatalog
          // Remount on soft navigation to the same route with other params
          // (e.g. a Link to ?era=…) so client state follows the new URL.
          key={JSON.stringify(filters)}
          initialItems={firstPage.items}
          initialTotal={firstPage.total}
          grandTotal={facets.total}
          eraCounts={facets.byEra}
          pageSize={CATALOG_PAGE_SIZE}
          eras={ERA_ORDER}
          categories={CATEGORY_LIST}
          rarities={RARITY_ORDER}
          initialFilters={filters}
        />
      </div>
    </>
  );
}
