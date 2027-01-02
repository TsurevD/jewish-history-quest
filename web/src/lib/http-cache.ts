/** Shared Cache-Control values for public, read-only catalog responses. */

/** Browser 5 min, serve stale up to 1d while revalidating. */
export const PUBLIC_READ_CACHE_CONTROL =
  "public, max-age=300, stale-while-revalidate=86400";

/** Longer edge TTL than browsers should keep. Workers Cache honors this over Cache-Control. */
export const PUBLIC_READ_CDN_CACHE_CONTROL =
  "max-age=86400, stale-while-revalidate=604800";

/** Sitemap is hit continuously by crawlers; keep a long shared cache. */
export const SITEMAP_CACHE_CONTROL =
  "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

export const PUBLIC_READ_CACHE_HEADERS = {
  "Cache-Control": PUBLIC_READ_CACHE_CONTROL,
  "CDN-Cache-Control": PUBLIC_READ_CDN_CACHE_CONTROL,
} as const;

export const NO_STORE_CACHE_HEADERS = {
  "Cache-Control": "no-store",
} as const;

export const PRIVATE_NO_STORE_CACHE_HEADERS = {
  "Cache-Control": "private, no-store",
} as const;
