import { cache } from "react";
import { and, asc, desc, eq, gt, lt, ne, sql, type SQL } from "drizzle-orm";
import { db, persons, personGameMetadata, riddles } from "@/db";
import { getReadyVisualsMap, ResolvedVisual } from "@/lib/media";
import { STATIC_DEMO } from "@/lib/runtime-mode";
import {
  getStaticDemoPerson,
  getStaticDemoPersons,
  getStaticDemoRiddles,
  toPersonListItem as toStaticPersonListItem,
} from "@/lib/static-demo-data";
import { ttlCache } from "@/lib/ttl-cache";
import type { CardVisual, CatalogItem } from "@/lib/ui-tokens";

/** Stable catalog snapshots stay cached for 6h; admin mutations call invalidateCatalogCaches(). */
export const CATALOG_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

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

const personListColumns = {
  id: persons.id,
  fullName: persons.fullName,
  alternativeNamesJson: persons.alternativeNamesJson,
  birthYear: persons.birthYear,
  deathYear: persons.deathYear,
  birthPlace: persons.birthPlace,
  countryRegion: persons.countryRegion,
  era: persons.era,
  profession: persons.profession,
  primaryCategory: persons.primaryCategory,
  mainAchievement: persons.mainAchievement,
  littleKnownFact: persons.littleKnownFact,
  quizDifficulty: persons.quizDifficulty,
  verificationStatus: persons.verificationStatus,
  confidenceLevel: persons.confidenceLevel,
  publicationStatus: persons.publicationStatus,
  lifespan: personGameMetadata.lifespan,
  countrySummary: personGameMetadata.countrySummary,
  geoMacroRegion: personGameMetadata.geoMacroRegion,
  eraSortYear: personGameMetadata.eraSortYear,
  cardRarity: personGameMetadata.cardRarity,
  cardTagline: personGameMetadata.cardTagline,
};

type PersonListRow = {
  id: string;
  fullName: string;
  alternativeNamesJson: string;
  birthYear: string;
  deathYear: string;
  birthPlace: string;
  countryRegion: string;
  era: string;
  profession: string;
  primaryCategory: string;
  mainAchievement: string;
  littleKnownFact: string;
  quizDifficulty: number;
  verificationStatus: string;
  confidenceLevel: string;
  publicationStatus: string;
  lifespan: string | null;
  countrySummary: string | null;
  geoMacroRegion: string | null;
  eraSortYear: number | null;
  cardRarity: string | null;
  cardTagline: string | null;
};

function parseJsonArray(raw: string | null | undefined): string[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function toPersonListItem(
  row: PersonListRow,
  visual: ResolvedVisual | null
): PersonListItem {
  return {
    id: row.id,
    fullName: row.fullName,
    alternativeNames: parseJsonArray(row.alternativeNamesJson),
    birthYear: row.birthYear,
    deathYear: row.deathYear,
    lifespan: row.lifespan ?? `${row.birthYear}–${row.deathYear}`,
    birthPlace: row.birthPlace,
    countryRegion: row.countryRegion,
    countrySummary: row.countrySummary ?? row.countryRegion,
    geoMacroRegion: row.geoMacroRegion ?? row.countryRegion,
    era: row.era,
    eraSortYear: row.eraSortYear ?? 0,
    profession: row.profession,
    primaryCategory: row.primaryCategory,
    mainAchievement: row.mainAchievement,
    littleKnownFact: row.littleKnownFact,
    quizDifficulty: row.quizDifficulty,
    verificationStatus: row.verificationStatus,
    confidenceLevel: row.confidenceLevel,
    cardRarity: row.cardRarity ?? "Классическая",
    cardTagline: row.cardTagline ?? row.mainAchievement.slice(0, 120),
    visual,
  };
}

function catalogSqlFilters(filters: PersonFilterParams): SQL[] {
  const clauses: SQL[] = [eq(persons.publicationStatus, "published")];
  if (filters.era && filters.era !== "all") {
    clauses.push(eq(persons.era, filters.era));
  }
  if (filters.category && filters.category !== "all") {
    clauses.push(eq(persons.primaryCategory, filters.category));
  }
  if (filters.difficulty && filters.difficulty >= 1 && filters.difficulty <= 5) {
    clauses.push(eq(persons.quizDifficulty, filters.difficulty));
  }
  return clauses;
}

async function loadPublishedPersonListItems(
  filters: PersonFilterParams = {}
): Promise<PersonListItem[]> {
  if (STATIC_DEMO) {
    let list = getStaticDemoPersons().map(toStaticPersonListItem);
    if (filters.era && filters.era !== "all") list = list.filter((p) => p.era === filters.era);
    if (filters.category && filters.category !== "all") {
      list = list.filter((p) => p.primaryCategory === filters.category);
    }
    if (filters.difficulty && filters.difficulty >= 1 && filters.difficulty <= 5) {
      list = list.filter((p) => p.quizDifficulty === filters.difficulty);
    }
    return list;
  }
  const { byPersonId } = await getReadyVisualsMap();
  const rows = await db
    .select(personListColumns)
    .from(persons)
    .leftJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
    .where(and(...catalogSqlFilters(filters)))
    .orderBy(asc(personGameMetadata.eraSortYear), asc(persons.fullName))
    .all();

  return rows.map((row) => toPersonListItem(row, byPersonId.get(row.id) ?? null));
}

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

function hasSqlNarrowingFilter(filters: PersonFilterParams): boolean {
  return Boolean(
    (filters.era && filters.era !== "all") ||
      (filters.category && filters.category !== "all") ||
    (filters.difficulty && filters.difficulty >= 1 && filters.difficulty <= 5)
  );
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
    return getStaticDemoPersons().map(toStaticPersonListItem);
  }
  return ttlCache("persons:all", CATALOG_CACHE_TTL_MS, async () => loadPublishedPersonListItems());
}

export async function getPublishedPersonIds(): Promise<string[]> {
  if (STATIC_DEMO) {
    return getStaticDemoPersons().map((p) => p.id);
  }
  return ttlCache("persons:ids", CATALOG_CACHE_TTL_MS, async () => {
    const rows = await db
      .select({ id: persons.id })
      .from(persons)
      .where(eq(persons.publicationStatus, "published"))
      .orderBy(asc(persons.fullName))
      .all();
    return rows.map((r) => r.id);
  });
}

export async function getPublishedPersonCount(): Promise<number> {
  if (STATIC_DEMO) {
    return getStaticDemoPersons().length;
  }
  return ttlCache("persons:count", CATALOG_CACHE_TTL_MS, async () => {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(persons)
      .where(eq(persons.publicationStatus, "published"))
      .all();
    return Number(row?.count ?? 0);
  });
}

export async function listPublishedPersons(
  filters: PersonFilterParams = {},
  source?: PersonListItem[]
): Promise<PersonListItem[]> {
  let list = source
    ? [...source]
    : hasSqlNarrowingFilter(filters)
      ? await loadPublishedPersonListItems(filters)
      : await getAllPublishedPersons();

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

  if (source || !hasSqlNarrowingFilter(filters)) {
    if (filters.era && filters.era !== "all") {
      list = list.filter((p) => p.era === filters.era);
    }

    if (filters.category && filters.category !== "all") {
      list = list.filter((p) => p.primaryCategory === filters.category);
    }

    if (filters.difficulty && filters.difficulty >= 1 && filters.difficulty <= 5) {
      list = list.filter((p) => p.quizDifficulty === filters.difficulty);
    }
  }

  if (filters.rarity && filters.rarity !== "all") {
    list = list.filter((p) => p.cardRarity === filters.rarity);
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

async function loadNeighbor(
  current: { id: string; fullName: string },
  direction: "prev" | "next"
): Promise<{ id: string; fullName: string; era: string } | null> {
  // Indexed 1-row lookup on idx_persons_pub_name (publication_status, full_name).
  // No metadata join and no ORDER BY expression, so D1 does not build a temp B-tree.
  const row = await db
    .select({
      id: persons.id,
      fullName: persons.fullName,
      era: persons.era,
    })
    .from(persons)
    .where(
      and(
        eq(persons.publicationStatus, "published"),
        direction === "prev"
          ? lt(persons.fullName, current.fullName)
          : gt(persons.fullName, current.fullName)
      )
    )
    .orderBy(direction === "prev" ? desc(persons.fullName) : asc(persons.fullName))
    .limit(1)
    .get();

  return row ?? null;
}

async function loadRelatedPersonRows(
  detail: PersonListItem,
  by: "era" | "category",
  limit: number
): Promise<PersonListRow[]> {
  const match =
    by === "era"
      ? eq(persons.era, detail.era)
      : eq(persons.primaryCategory, detail.primaryCategory);
  return db
    .select(personListColumns)
    .from(persons)
    .leftJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
    .where(
      and(eq(persons.publicationStatus, "published"), match, ne(persons.id, detail.id))
    )
    .limit(limit)
    .all();
}

async function loadRelatedPersons(detail: PersonListItem): Promise<PersonListItem[]> {
  const { byPersonId } = await getReadyVisualsMap();
  // Two indexed LIMIT 8 lookups. A single OR on era/category makes SQLite walk
  // every published row on idx_persons_pub_name instead of using era/category indexes.
  const [eraRows, categoryRows] = await Promise.all([
    loadRelatedPersonRows(detail, "era", 8),
    loadRelatedPersonRows(detail, "category", 8),
  ]);

  const seenRows = new Set<string>();
  const rows: PersonListRow[] = [];
  for (const row of [...eraRows, ...categoryRows]) {
    if (seenRows.has(row.id)) continue;
    seenRows.add(row.id);
    rows.push(row);
  }

  const scored = rows
    .map((row) => toPersonListItem(row, byPersonId.get(row.id) ?? null))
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
    });

  if (scored.length >= 4) return scored.slice(0, 4);

  const extras = await db
    .select(personListColumns)
    .from(persons)
    .leftJoin(personGameMetadata, eq(persons.id, personGameMetadata.personId))
    .where(and(eq(persons.publicationStatus, "published"), ne(persons.id, detail.id)))
    .orderBy(asc(persons.fullName))
    .limit(12)
    .all();

  const seen = new Set(scored.map((p) => p.id));
  for (const row of extras) {
    if (seen.has(row.id)) continue;
    scored.push(toPersonListItem(row, byPersonId.get(row.id) ?? null));
    seen.add(row.id);
    if (scored.length >= 4) break;
  }
  return scored.slice(0, 4);
}

async function loadPublishedPersonById(id: string): Promise<{
  person: PersonDetail;
  related: PersonListItem[];
  prevPerson: { id: string; fullName: string; era: string } | null;
  nextPerson: { id: string; fullName: string; era: string } | null;
} | null> {
  if (STATIC_DEMO) {
    const detail = getStaticDemoPerson(id);
    if (!detail) return null;
    const orderedAll = [...(await getAllPublishedPersons())].sort(
      (a, b) => a.fullName.localeCompare(b.fullName, "ru") || a.id.localeCompare(b.id)
    );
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

  const riddleCountRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(riddles)
    .where(eq(riddles.personId, id))
    .get();

  const p = row.person;
  const meta = row.meta;

  const detail: PersonDetail = {
    id: p.id,
    fullName: p.fullName,
    alternativeNames: parseJsonArray(p.alternativeNamesJson),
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
    additionalSources: parseJsonArray(p.additionalSourcesJson),
    littleKnownFact: p.littleKnownFact,
    quizDifficulty: p.quizDifficulty,
    verificationStatus: p.verificationStatus,
    confidenceLevel: p.confidenceLevel,
    cardRarity: meta?.cardRarity ?? "Классическая",
    cardTagline: meta?.cardTagline ?? p.mainAchievement.slice(0, 120),
    supportedModes: parseJsonArray(meta?.supportedModesJson),
    riddleCount: Number(riddleCountRow?.count ?? 0),
    visual: byPersonId.get(p.id) ?? null,
  };

  const [prevPerson, nextPerson, related] = await Promise.all([
    loadNeighbor(detail, "prev"),
    loadNeighbor(detail, "next"),
    loadRelatedPersons(detail),
  ]);

  return {
    person: detail,
    related,
    prevPerson,
    nextPerson,
  };
}

export const getPublishedPersonById = cache(loadPublishedPersonById);

export async function getFeaturedPersonOfDay(all?: PersonListItem[]): Promise<PersonListItem | null> {
  const list = all ?? (await getAllPublishedPersons());
  if (list.length === 0) return null;
  const withPortrait = list.filter((p) => p.visual !== null);
  const pool = withPortrait.length > 0 ? withPortrait : list;
  const daySeed = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  return pool[daySeed % pool.length];
}

export async function getPortraitHighlights(limit = 4, excludeId?: string): Promise<PersonListItem[]> {
  const list = await getAllPublishedPersons();
  return list.filter((p) => p.visual !== null && p.id !== excludeId).slice(0, limit);
}

export async function getCatalogFacets(all?: PersonListItem[]) {
  if (all) {
    return computeFacets(all);
  }

  return ttlCache("persons:facets", CATALOG_CACHE_TTL_MS, async () => {
    const list = await getAllPublishedPersons();
    return computeFacets(list);
  });
}

function computeFacets(list: PersonListItem[]) {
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

export async function searchPublishedPersons(q: string, limit = 12): Promise<PersonListItem[]> {
  const needle = q.trim().toLowerCase();
  const all = await getAllPublishedPersons();
  const matched = needle
    ? all.filter((p) =>
        `${p.id} ${p.fullName} ${p.alternativeNames.join(" ")} ${p.profession} ${p.era} ${p.primaryCategory} ${p.birthPlace}`
          .toLowerCase()
          .includes(needle)
      )
    : all.filter((p) => p.visual !== null);
  return matched.slice(0, limit);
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
