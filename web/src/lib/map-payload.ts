/**
 * Compact wire format for the /map page. 1 200 markers as plain objects made the
 * page ~3 MB; a shared string table (cities, countries, professions, eras repeat
 * a lot) plus positional tuples keeps it lossless and several times smaller.
 * Pure module: safe to import from both server pages and client components.
 */

export type MapRegionGroup = "europe" | "mediterranean" | "americas" | "asia_oceania";

export interface MapPersonItem {
  id: string;
  fullName: string;
  lifespan: string;
  birthPlace: string;
  countryRegion: string;
  era: string;
  primaryCategory: string;
  profession: string;
  lat: number;
  lng: number;
  regionGroup: MapRegionGroup;
  visual: { thumbSrc: string } | null;
}

const REGIONS: MapRegionGroup[] = ["europe", "mediterranean", "americas", "asia_oceania"];

/** "Вена (Австрийская империя)" / "Кордова или Лусена" → "Вена" / "Кордова". */
export function cleanCityLabel(raw: string): string {
  const base = raw
    .replace(/\s*\([^)]*\)/g, "")
    .split(/\s+или\s+|\/|,/)[0]
    .trim();
  return base || raw;
}

/**
 * The dossier row shows profession on one truncated line (~40 chars on a
 * phone), so the map only needs a short head of it; cut at a word boundary.
 */
export function shortProfession(raw: string, max = 64): string {
  const text = raw.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:–—-]+$/, "")}…`;
}

/** [id, fullName, lifespan, birthPlace#, countryRegion#, era#, category#, profession#, lat, lng, region#, thumbSrc|0] */
export type MapRow = [string, string, string, number, number, number, number, number, number, number, number, string | 0];

export interface MapPayload {
  strings: string[];
  rows: MapRow[];
}

export function encodeMapItems(items: MapPersonItem[]): MapPayload {
  const strings: string[] = [];
  const index = new Map<string, number>();
  const ref = (s: string) => {
    let i = index.get(s);
    if (i === undefined) {
      i = strings.length;
      strings.push(s);
      index.set(s, i);
    }
    return i;
  };
  const rows = items.map<MapRow>((p) => [
    p.id,
    p.fullName,
    p.lifespan,
    ref(p.birthPlace),
    ref(p.countryRegion),
    ref(p.era),
    ref(p.primaryCategory),
    ref(p.profession),
    Math.round(p.lat * 1000) / 1000,
    Math.round(p.lng * 1000) / 1000,
    Math.max(0, REGIONS.indexOf(p.regionGroup)),
    p.visual?.thumbSrc ?? 0,
  ]);
  return { strings, rows };
}

export function decodeMapItems(payload: MapPayload): MapPersonItem[] {
  const s = payload.strings;
  return payload.rows.map(([id, fullName, lifespan, bp, cr, era, cat, prof, lat, lng, region, thumb]) => ({
    id,
    fullName,
    lifespan,
    birthPlace: s[bp] ?? "",
    countryRegion: s[cr] ?? "",
    era: s[era] ?? "",
    primaryCategory: s[cat] ?? "",
    profession: s[prof] ?? "",
    lat,
    lng,
    regionGroup: REGIONS[region] ?? "europe",
    visual: thumb ? { thumbSrc: thumb } : null,
  }));
}
