/** Shared Cache-Control values for public, read-only catalog responses. */

/** Browser 60s, edge 10 min, serve stale up to 1h while revalidating. */
export const PUBLIC_READ_CACHE_CONTROL =
  "public, max-age=60, stale-while-revalidate=3600";

/** Longer edge TTL than browsers should keep. Workers Cache honors this over Cache-Control. */
export const PUBLIC_READ_CDN_CACHE_CONTROL =
  "max-age=600, stale-while-revalidate=3600";

export const PUBLIC_READ_CACHE_HEADERS = {
  "Cache-Control": PUBLIC_READ_CACHE_CONTROL,
  "CDN-Cache-Control": PUBLIC_READ_CDN_CACHE_CONTROL,
} as const;

export const NO_STORE_CACHE_HEADERS = {
  "Cache-Control": "no-store",
} as const;
