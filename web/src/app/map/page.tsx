import { Map as MapIcon } from "lucide-react";
import { CATEGORY_LIST, ERA_ORDER, getAllPublishedPersons } from "@/lib/persons-repo";
import { resolveGeoPoint } from "@/lib/geo-coords";
import { HistoricalMapView } from "@/components/HistoricalMapView";
import { PageHeader } from "@/components/PageHeader";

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
  const cities = new Set(mapItems.map((m) => `${m.lat.toFixed(1)},${m.lng.toFixed(1)}`)).size;

  return (
    <>
      <PageHeader
        icon={MapIcon}
        eyebrow="География открытий"
        title="Историческая карта мира"
        description="От античной Александрии и Аль-Андалуса до Европы, Азии и Америки — города, где родились люди, изменившие мир."
        stats={[
          { value: cities, label: "городов" },
          { value: 3, label: "маршрута" },
        ]}
      />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <HistoricalMapView items={mapItems} eras={ERA_ORDER} categories={CATEGORY_LIST} />
      </div>
    </>
  );
}
