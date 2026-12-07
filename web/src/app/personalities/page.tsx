import { Users } from "lucide-react";
import {
  CATEGORY_LIST,
  ERA_ORDER,
  getAllPublishedPersons,
  getCatalogFacets,
  RARITY_ORDER,
} from "@/lib/persons-repo";
import { PersonalitiesCatalog } from "@/components/PersonalitiesCatalog";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function PersonalitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; era?: string; category?: string; rarity?: string }>;
}) {
  const params = await searchParams;
  const persons = getAllPublishedPersons();
  const facets = getCatalogFacets(persons);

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
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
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
    </>
  );
}
