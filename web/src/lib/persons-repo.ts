import { asc, eq, sql } from "drizzle-orm";
import { db, persons, personGameMetadata, riddles } from "@/db";
import { getReadyVisualsMap, ResolvedVisual } from "@/lib/media";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import { getStaticDemoPerson, getStaticDemoPersons, getStaticDemoRiddles, toPersonListItem } from "@/lib/static-demo-data";
import { ttlCache } from "@/lib/ttl-cache";
import type { CardVisual, CatalogItem } from "@/lib/ui-tokens";

const CATALOG_CACHE_TTL_MS = 15 * 60 * 1000;

export type { CardVisual, CatalogItem } from "@/lib/ui-tokens";

export interface PersonListItem {
  id: string;
  fullName: string;
  alternativeNames: string[];
  birthYear: string;
  deathYear: string;
  lifespan: string;
  birthPlace: string;
  countryRegion: string;
  countrySummary: string;
  geoMacroRegion: string;
  era: string;
  eraSortYear: number;
  profession: string;
  primaryCategory: string;
  mainAchievement: string;
  littleKnownFact: string;
  quizDifficulty: number;
  verificationStatus: string;
  confidenceLevel: string;
  cardRarity: string;
  cardTagline: string;
  visual: ResolvedVisual | null;
}

export interface PersonDetail extends PersonListItem {
  detailedBiography: string;
  jewishOriginConfirmation: string;
  confirmationType: string;
  originSource: string;
  achievementSource: string;
  additionalSources: string[];
  supportedModes: string[];
  riddleCount: number;
}

export const ERA_ORDER = [
  "Древний мир",
  "Средние века",
  "Раннее Новое время",
  "XIX век",
  "XX век",
  "XXI век",
] as const;

export const CATEGORY_LIST = [
  "Наука",
  "Медицина",
  "Философия и гуманитарные науки",
  "Экономика и бизнес",
  "Культура и искусство",
  "Киноиндустрия",
  "История и политика",
  "Необычные и неожиданные категории",
] as const;

export const RARITY_ORDER = [
  "Архивная редкость",
  "Эпическая",
  "Редкая",
  "Классическая",
] as const;

export interface PersonFilterParams {
  q?: string;
  era?: string;
  category?: string;
  rarity?: string;
  difficulty?: number;
  hasPortrait?: boolean;
  sort?: CatalogSortKey;
}

export const CATALOG_SORT_KEYS = [
  "featured",
  "era_asc",
  "era_desc",
  "name_asc",
  "difficulty_desc",
  "rarity",
] as const;
export type CatalogSortKey = (typeof CATALOG_SORT_KEYS)[number];

/** Default page size for the server-paginated personalities catalog. */
export const CATALOG_PAGE_SIZE = 36;

/** Strip a visual down to the fields cards/thumbnails need (no licence/author blobs). */
export function toCardVisual(v: ResolvedVisual | null): CardVisual | null {
  if (!v) return null;
  return { mobileSrc: v.mobileSrc, thumbSrc: v.thumbSrc, isAiReconstruction: v.isAiReconstruction };
}

/**
 * Lightweight catalog card: only what the grid/list view renders. Keeps the
 * personalities page payload small enough for phones (full list was ~2.5 MB).
 */
export function toCatalogItem(p: PersonListItem): CatalogItem {
  return {
    id: p.id,
    fullName: p.fullName,
    lifespan: p.lifespan,
    era: p.era,
    profession: p.profession,
    primaryCategory: p.primaryCategory,
    mainAchievement:
      p.mainAchievement.length > 220 ? `${p.mainAchievement.slice(0, 217).trimEnd()}…` : p.mainAchievement,
    cardRarity: p.cardRarity,
    visual: toCardVisual(p.visual),
  };
}

/** Filter + sort + slice the published catalog (shared by the page and /api/persons). */
export async function queryCatalogPage(
  filters: PersonFilterParams,
  offset = 0,
  limit = CATALOG_PAGE_SIZE,
  source?: PersonListItem[]
): Promise<{ total: number; offset: number; items: CatalogItem[] }> {
  const list = await listPublishedPersons(filters, source);
  const start = Math.max(0, Math.floor(offset));
  const size = Math.max(1, Math.min(120, Math.floor(limit)));
  return {
    total: list.length,
    offset: start,
    items: list.slice(start, start + size).map(toCatalogItem),
  };
}

export async function getAllPublishedPersons(): Promise<PersonListItem[]> {
  if (STATIC_DEMO) {
    return getStaticDemoPersons().map(toPersonListItem);
  }
  return ttlCache("persons:all", CATALOG_CACHE_TTL_MS, async () => {
    const { byPersonId } = await getReadyVisualsMap();

    const rows = await db
      .select({
        person: persons,
        meta: personGameMetadata,
      })
      .from(persons)
      .leftJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
      .where(eq(persons.publicationStatus, "published"))
      .orderBy(asc(personGameMetadata.eraSortYear), asc(persons.fullName))
      .all();

    return rows.map(({ person, meta }) => ({
      id: person.id,
      fullName: person.fullName,
      alternativeNames: JSON.parse(person.alternativeNamesJson || "[]"),
      birthYear: person.birthYear,
      deathYear: person.deathYear,
      lifespan: meta?.lifespan ?? `${person.birthYear}–${person.deathYear}`,
      birthPlace: person.birthPlace,
      countryRegion: person.countryRegion,
      countrySummary: meta?.countrySummary ?? person.countryRegion,
      geoMacroRegion: meta?.geoMacroRegion ?? person.countryRegion,
      era: person.era,
      eraSortYear: meta?.eraSortYear ?? 0,
      profession: person.profession,
      primaryCategory: person.primaryCategory,
      mainAchievement: person.mainAchievement,
      littleKnownFact: person.littleKnownFact,
      quizDifficulty: person.quizDifficulty,
      verificationStatus: person.verificationStatus,
      confidenceLevel: person.confidenceLevel,
      cardRarity: meta?.cardRarity ?? "Классическая",
      cardTagline: meta?.cardTagline ?? person.mainAchievement.slice(0, 120),
      visual: byPersonId.get(person.id) ?? null,
    }));
  });
}

export async function listPublishedPersons(
  filters: PersonFilterParams = {},
  source?: PersonListItem[]
): Promise<PersonListItem[]> {
  let list = source ? [...source] : await getAllPublishedPersons();

  if (filters.q && filters.q.trim()) {
    const needle = filters.q.trim().toLowerCase();
    list = list.filter(
      (p) =>
        p.fullName.toLowerCase().includes(needle) ||
        p.alternativeNames.some((n) => n.toLowerCase().includes(needle)) ||
        p.profession.toLowerCase().includes(needle) ||
        p.mainAchievement.toLowerCase().includes(needle) ||
        p.birthPlace.toLowerCase().includes(needle) ||
        p.countryRegion.toLowerCase().includes(needle) ||
        p.id.toLowerCase().includes(needle)
    );
  }

  if (filters.era && filters.era !== "all") {
    list = list.filter((p) => p.era === filters.era);
  }

  if (filters.category && filters.category !== "all") {
    list = list.filter((p) => p.primaryCategory === filters.category);
  }

  if (filters.rarity && filters.rarity !== "all") {
    list = list.filter((p) => p.cardRarity === filters.rarity);
  }

  if (filters.difficulty && filters.difficulty >= 1 && filters.difficulty <= 5) {
    list = list.filter((p) => p.quizDifficulty === filters.difficulty);
  }

  if (filters.hasPortrait) {
    list = list.filter((p) => p.visual !== null);
  }

  const rarityRank = (r: string) => {
    const idx = RARITY_ORDER.indexOf(r as (typeof RARITY_ORDER)[number]);
    return idx === -1 ? 99 : idx;
  };

  switch (filters.sort) {
    case "featured":
      list.sort(
        (a, b) =>
          (a.visual ? 0 : 1) - (b.visual ? 0 : 1) ||
          a.eraSortYear - b.eraSortYear ||
          a.fullName.localeCompare(b.fullName, "ru")
      );
      break;
    case "era_desc":
      list.sort((a, b) => b.eraSortYear - a.eraSortYear);
      break;
    case "name_asc":
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, "ru"));
      break;
    case "difficulty_desc":
      list.sort((a, b) => b.quizDifficulty - a.quizDifficulty || a.eraSortYear - b.eraSortYear);
      break;
    case "rarity":
      list.sort((a, b) => rarityRank(a.cardRarity) - rarityRank(b.cardRarity) || a.eraSortYear - b.eraSortYear);
      break;
    case "era_asc":
    default:
      list.sort((a, b) => a.eraSortYear - b.eraSortYear || a.fullName.localeCompare(b.fullName, "ru"));
      break;
  }

  return list;
}

export async function getPublishedPersonById(id: string): Promise<{
  person: PersonDetail;
  related: PersonListItem[];
  prevPerson: { id: string; fullName: string; era: string } | null;
  nextPerson: { id: string; fullName: string; era: string } | null;
} | null> {
  if (STATIC_DEMO) {
    const detail = getStaticDemoPerson(id);
    if (!detail) return null;
    const orderedAll = await getAllPublishedPersons();
    const currentIdx = orderedAll.findIndex((item) => item.id === id);
    const prevItem = currentIdx > 0 ? orderedAll[currentIdx - 1] : null;
    const nextItem =
      currentIdx >= 0 && currentIdx < orderedAll.length - 1 ? orderedAll[currentIdx + 1] : null;
    const related = orderedAll
      .filter((item) => item.id !== id)
      .sort((a, b) => {
        const scoreA =
          (a.primaryCategory === detail.primaryCategory ? 2 : 0) +
          (a.era === detail.era ? 2 : 0) +
          (a.visual ? 1 : 0);
        const scoreB =
          (b.primaryCategory === detail.primaryCategory ? 2 : 0) +
          (b.era === detail.era ? 2 : 0) +
          (b.visual ? 1 : 0);
        return scoreB - scoreA;
      })
      .slice(0, 4);
    return {
      person: detail,
      related,
      prevPerson: prevItem ? { id: prevItem.id, fullName: prevItem.fullName, era: prevItem.era } : null,
      nextPerson: nextItem ? { id: nextItem.id, fullName: nextItem.fullName, era: nextItem.era } : null,
    };
  }

  const { byPersonId } = await getReadyVisualsMap();

  const row = await db
    .select({
      person: persons,
      meta: personGameMetadata,
    })
    .from(persons)
    .leftJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
    .where(eq(persons.id, id))
    .get();

  if (!row || row.person.publicationStatus !== "published") {
    return null;
  }

  const riddleRows = await db
    .select({ id: riddles.riddleId })
    .from(riddles)
    .where(eq(riddles.personId, id))
    .all();

  const p = row.person;
  const meta = row.meta;

  const detail: PersonDetail = {
    id: p.id,
    fullName: p.fullName,
    alternativeNames: JSON.parse(p.alternativeNamesJson || "[]"),
    birthYear: p.birthYear,
    deathYear: p.deathYear,
    lifespan: meta?.lifespan ?? `${p.birthYear}–${p.deathYear}`,
    birthPlace: p.birthPlace,
    countryRegion: p.countryRegion,
    countrySummary: meta?.countrySummary ?? p.countryRegion,
    geoMacroRegion: meta?.geoMacroRegion ?? p.countryRegion,
    era: p.era,
    eraSortYear: meta?.eraSortYear ?? 0,
    profession: p.profession,
    primaryCategory: p.primaryCategory,
    mainAchievement: p.mainAchievement,
    detailedBiography: p.detailedBiography,
    jewishOriginConfirmation: p.jewishOriginConfirmation,
    confirmationType: p.confirmationType,
    originSource: p.originSource,
    achievementSource: p.achievementSource,
    additionalSources: JSON.parse(p.additionalSourcesJson || "[]"),
    littleKnownFact: p.littleKnownFact,
    quizDifficulty: p.quizDifficulty,
    verificationStatus: p.verificationStatus,
    confidenceLevel: p.confidenceLevel,
    cardRarity: meta?.cardRarity ?? "Классическая",
    cardTagline: meta?.cardTagline ?? p.mainAchievement.slice(0, 120),
    supportedModes: JSON.parse(meta?.supportedModesJson || "[]"),
    riddleCount: riddleRows.length,
    visual: byPersonId.get(p.id) ?? null,
  };

  const orderedAll = await getAllPublishedPersons();
  const currentIdx = orderedAll.findIndex((item) => item.id === id);
  const prevItem = currentIdx > 0 ? orderedAll[currentIdx - 1] : null;
  const nextItem =
    currentIdx >= 0 && currentIdx < orderedAll.length - 1
      ? orderedAll[currentIdx + 1]
      : null;

  const all = orderedAll.filter((item) => item.id !== id);
  const related = all
    .sort((a, b) => {
      const scoreA =
        (a.primaryCategory === detail.primaryCategory ? 2 : 0) +
        (a.era === detail.era ? 2 : 0) +
        (a.visual ? 1 : 0);
      const scoreB =
        (b.primaryCategory === detail.primaryCategory ? 2 : 0) +
        (b.era === detail.era ? 2 : 0) +
        (b.visual ? 1 : 0);
      return scoreB - scoreA;
    })
    .slice(0, 4);

  return {
    person: detail,
    related,
    prevPerson: prevItem
      ? { id: prevItem.id, fullName: prevItem.fullName, era: prevItem.era }
      : null,
    nextPerson: nextItem
      ? { id: nextItem.id, fullName: nextItem.fullName, era: nextItem.era }
      : null,
  };
}

export async function getFeaturedPersonOfDay(all?: PersonListItem[]): Promise<PersonListItem | null> {
  const list = all ?? (await getAllPublishedPersons());
  if (list.length === 0) return null;
  const withPortrait = list.filter((p) => p.visual !== null);
  const pool = withPortrait.length > 0 ? withPortrait : list;
  const daySeed = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  return pool[daySeed % pool.length];
}

export async function getCatalogFacets(all?: PersonListItem[]) {
  const list = all ?? (await getAllPublishedPersons());
  const byEra = Object.fromEntries(ERA_ORDER.map((e) => [e, 0]));
  const byCategory = Object.fromEntries(CATEGORY_LIST.map((c) => [c, 0]));
  const byRarity = Object.fromEntries(RARITY_ORDER.map((r) => [r, 0]));
  let withPortrait = 0;

  for (const p of list) {
    if (p.era in byEra) byEra[p.era] += 1;
    if (p.primaryCategory in byCategory) byCategory[p.primaryCategory] += 1;
    if (p.cardRarity in byRarity) byRarity[p.cardRarity] += 1;
    if (p.visual) withPortrait += 1;
  }

  return {
    total: list.length,
    withPortrait,
    byEra,
    byCategory,
    byRarity,
  };
}

export async function getPublishedRiddleCount(): Promise<number> {
  if (STATIC_DEMO) return getStaticDemoRiddles().length;
  return ttlCache("riddles:count", CATALOG_CACHE_TTL_MS, async () => {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(riddles)
      .where(eq(riddles.publicationStatus, "published"))
      .all();
    return Number(row?.count ?? 0);
  });
}
