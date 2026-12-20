import { Map as MapIcon } from "lucide-react";
import { CATEGORY_LIST, ERA_ORDER, getAllPublishedPersons } from "@/lib/persons-repo";
import { resolveGeoPoint } from "@/lib/geo-coords";
import { HistoricalMapView } from "@/components/HistoricalMapView";
import { cleanCityLabel, encodeMapItems, shortProfession, type MapPersonItem } from "@/lib/map-payload";
import { PageHeader } from "@/components/PageHeader";

export const dynamic = "force-dynamic";

export default async function MapPage() {
  const all = await getAllPublishedPersons();
  // Ship only marker/search/dossier fields to the client (keeps /map phone-friendly).
  const mapItems: MapPersonItem[] = all.map((p) => {
    const geo = resolveGeoPoint(p.birthPlace, p.countryRegion);
    return {
      id: p.id,
      fullName: p.fullName,
      lifespan: p.lifespan,
      birthPlace: cleanCityLabel(p.birthPlace),
      countryRegion: p.countryRegion,
      era: p.era,
      primaryCategory: p.primaryCategory,
      profession: shortProfession(p.profession),
      lat: geo.lat,
      lng: geo.lng,
      regionGroup: geo.regionGroup,
      visual: p.visual ? { thumbSrc: p.visual.thumbSrc } : null,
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
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <HistoricalMapView data={encodeMapItems(mapItems)} eras={ERA_ORDER} categories={CATEGORY_LIST} />
      </div>
    </>
  );
}
