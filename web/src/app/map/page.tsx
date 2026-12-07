import { CATEGORY_LIST, ERA_ORDER, getAllPublishedPersons } from "@/lib/persons-repo";
import { resolveGeoPoint } from "@/lib/geo-coords";
import { HistoricalMapView } from "@/components/HistoricalMapView";

export const dynamic = "force-dynamic";

export default function MapPage() {
  const all = getAllPublishedPersons();
  const mapItems = all.map((p) => {
    const geo = resolveGeoPoint(p.birthPlace, p.countryRegion);
    return {
      ...p,
      lat: geo.lat,
      lng: geo.lng,
      regionGroup: geo.regionGroup,
    };
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6">
        <div className="text-xs font-semibold uppercase tracking-widest text-[var(--color-brass-dark)]">
          География открытий · Jewish Footprint
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold text-[var(--color-ink)] sm:text-4xl">
          Историческая карта мира
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-ink-muted)] sm:text-base">
          Проследите географию научного, культурного и гуманитарного вклада по 6
          историческим эпохам — от античной Александрии и Аль-Андалуса до Европы, Азии и Америки.
        </p>
      </div>

      <HistoricalMapView
        items={mapItems}
        eras={ERA_ORDER}
        categories={CATEGORY_LIST}
      />
    </div>
  );
}
