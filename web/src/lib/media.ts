import { eq } from "drizzle-orm";
import { db, visualAssets } from "@/db";
import type { ResolvedVisual } from "@/lib/ui-tokens";

export type { ResolvedVisual } from "@/lib/ui-tokens";
export { RARITY_STYLES } from "@/lib/ui-tokens";

export interface DerivedVersion {
  variant: string;
  file_path: string;
  dimensions: string;
  format: string;
  file_size_bytes: number;
}

export function toMediaUrl(rawPath: string): string {
  const clean = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `/api/media/${clean}`;
}

export function getReadyVisualsMap(): {
  byPersonId: Map<string, ResolvedVisual>;
  byCategory: Map<string, ResolvedVisual[]>;
  allReady: ResolvedVisual[];
} {
  const rows = db
    .select()
    .from(visualAssets)
    .where(eq(visualAssets.publicationStatus, "published"))
    .all();

  const byPersonId = new Map<string, ResolvedVisual>();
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
      if (
        !byPersonId.has(pid) ||
        r.visualCategory === "Historical portraits"
      ) {
        byPersonId.set(pid, item);
      }
    }
  }

  return { byPersonId, byCategory, allReady };
}

