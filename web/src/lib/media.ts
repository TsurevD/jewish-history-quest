import { eq } from "drizzle-orm";
import { db, visualAssets } from "@/db";
import { STATIC_DEMO, withBasePath } from "@/lib/runtime-mode";
import { staticVisualsMap } from "@/lib/static-demo-data";
import { ttlCache } from "@/lib/ttl-cache";
import type { ResolvedVisual } from "@/lib/ui-tokens";

export type { ResolvedVisual } from "@/lib/ui-tokens";
export { RARITY_STYLES } from "@/lib/ui-tokens";

const MEDIA_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface DerivedVersion {
  variant: string;
  file_path: string;
  dimensions: string;
  format: string;
  file_size_bytes: number;
}

export function toMediaUrl(rawPath: string): string {
  const clean = rawPath
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^assets\//, "");
  return withBasePath(`/media/${clean}`);
}

interface ReadyVisualsSnapshot {
  byPersonId: Array<[string, ResolvedVisual]>;
  cardByPersonId: Array<[string, ResolvedVisual]>;
  byCategory: Array<[string, ResolvedVisual[]]>;
  allReady: ResolvedVisual[];
}

function snapshotToMaps(snapshot: ReadyVisualsSnapshot): {
  byPersonId: Map<string, ResolvedVisual>;
  cardByPersonId: Map<string, ResolvedVisual>;
  byCategory: Map<string, ResolvedVisual[]>;
  allReady: ResolvedVisual[];
} {
  return {
    byPersonId: new Map(snapshot.byPersonId),
    cardByPersonId: new Map(snapshot.cardByPersonId),
    byCategory: new Map(snapshot.byCategory),
    allReady: snapshot.allReady,
  };
}

async function loadReadyVisualsSnapshot(): Promise<ReadyVisualsSnapshot> {
  const rows = await db
    .select({
      assetId: visualAssets.assetId,
      title: visualAssets.title,
      linkedPersonIdsJson: visualAssets.linkedPersonIdsJson,
      visualCategory: visualAssets.visualCategory,
      sourceOrModel: visualAssets.sourceOrModel,
      license: visualAssets.license,
      author: visualAssets.author,
      sourceUrl: visualAssets.sourceUrl,
      isAiReconstruction: visualAssets.isAiReconstruction,
      verificationStatus: visualAssets.verificationStatus,
      filePath: visualAssets.filePath,
      derivedVersionsJson: visualAssets.derivedVersionsJson,
      readinessStatus: visualAssets.readinessStatus,
    })
    .from(visualAssets)
    .where(eq(visualAssets.publicationStatus, "published"))
    .all();

  // Portraits are the only visuals shown as a person's face; collectible card art
  // is kept separately so cards never render "a card inside a card".
  const byPersonId = new Map<string, ResolvedVisual>();
  const cardByPersonId = new Map<string, ResolvedVisual>();
  const byCategory = new Map<string, ResolvedVisual[]>();
  const allReady: ResolvedVisual[] = [];

  for (const r of rows) {
    if (r.readinessStatus !== "ready") continue;
    const derived: DerivedVersion[] = JSON.parse(r.derivedVersionsJson || "[]");
    const mobile = derived.find((d) => d.variant === "mobile_480w");
    const thumb = derived.find((d) => d.variant === "thumb_256w");
    const desktop = derived.find((d) => d.variant === "desktop_1200w");

    const item: ResolvedVisual = {
      assetId: r.assetId,
      title: r.title,
      category: r.visualCategory,
      src: toMediaUrl(desktop?.file_path || r.filePath),
      mobileSrc: toMediaUrl(mobile?.file_path || r.filePath),
      thumbSrc: toMediaUrl(thumb?.file_path || mobile?.file_path || r.filePath),
      license: r.license,
      author: r.author,
      sourceOrModel: r.sourceOrModel,
      sourceUrl: r.sourceUrl,
      isAiReconstruction: Boolean(r.isAiReconstruction),
      verificationStatus: r.verificationStatus,
    };

    allReady.push(item);

    const list = byCategory.get(r.visualCategory) ?? [];
    list.push(item);
    byCategory.set(r.visualCategory, list);

    const linkedIds: string[] = JSON.parse(r.linkedPersonIdsJson || "[]");
    for (const pid of linkedIds) {
      if (r.visualCategory === "Historical portraits") {
        // Prefer archival originals over AI reconstructions when both exist
        const existing = byPersonId.get(pid);
        if (!existing || (existing.isAiReconstruction && !item.isAiReconstruction)) {
          byPersonId.set(pid, item);
        }
      } else if (r.visualCategory === "Character cards") {
        if (!cardByPersonId.has(pid)) cardByPersonId.set(pid, item);
      }
    }
  }

  return {
    byPersonId: [...byPersonId.entries()],
    cardByPersonId: [...cardByPersonId.entries()],
    byCategory: [...byCategory.entries()],
    allReady,
  };
}

export async function getReadyVisualsMap(): Promise<{
  byPersonId: Map<string, ResolvedVisual>;
  cardByPersonId: Map<string, ResolvedVisual>;
  byCategory: Map<string, ResolvedVisual[]>;
  allReady: ResolvedVisual[];
}> {
  if (STATIC_DEMO) return staticVisualsMap();
  const snapshot = await ttlCache("visuals:ready", MEDIA_CACHE_TTL_MS, loadReadyVisualsSnapshot);
  return snapshotToMaps(snapshot);
}

export async function getVisualsForPersonIds(personIds: string[]): Promise<{
  byPersonId: Map<string, ResolvedVisual>;
  cardByPersonId: Map<string, ResolvedVisual>;
}> {
  const wanted = new Set(personIds);
  const { byPersonId, cardByPersonId } = await getReadyVisualsMap();
  if (wanted.size === 0) {
    return { byPersonId: new Map(), cardByPersonId: new Map() };
  }
  const portraits = new Map<string, ResolvedVisual>();
  const cards = new Map<string, ResolvedVisual>();
  for (const id of wanted) {
    const portrait = byPersonId.get(id);
    if (portrait) portraits.set(id, portrait);
    const card = cardByPersonId.get(id);
    if (card) cards.set(id, card);
  }
  return { byPersonId: portraits, cardByPersonId: cards };
}
