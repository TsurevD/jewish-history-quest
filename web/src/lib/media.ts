import { eq } from "drizzle-orm";
import { db, visualAssets } from "@/db";

export interface DerivedVersion {
  variant: string;
  file_path: string;
  dimensions: string;
  format: string;
  file_size_bytes: number;
}

export interface ResolvedVisual {
  assetId: string;
  title: string;
  category: string;
  src: string;
  mobileSrc: string;
  thumbSrc: string;
  license: string;
  author: string;
  sourceOrModel: string;
  sourceUrl: string | null;
  isAiReconstruction: boolean;
  verificationStatus: string;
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

export const RARITY_STYLES: Record<
  string,
  { badge: string; border: string; bg: string; label: string }
> = {
  Классическая: {
    badge: "bg-slate-100 text-slate-700 border-slate-300",
    border: "border-slate-300",
    bg: "from-slate-50 to-stone-100",
    label: "Классическая",
  },
  Редкая: {
    badge: "bg-blue-50 text-blue-800 border-blue-200",
    border: "border-blue-300",
    bg: "from-blue-50/70 to-indigo-50/60",
    label: "Редкая",
  },
  Эпическая: {
    badge: "bg-purple-50 text-purple-800 border-purple-200",
    border: "border-purple-300",
    bg: "from-purple-50/70 to-fuchsia-50/50",
    label: "Эпическая",
  },
  "Архивная редкость": {
    badge: "bg-amber-50 text-amber-900 border-amber-300",
    border: "border-amber-400",
    bg: "from-amber-50/80 to-yellow-50/60",
    label: "Архивная редкость",
  },
};
