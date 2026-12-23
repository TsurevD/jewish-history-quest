/** Shared flags for the GitHub Pages static demo vs the Cloudflare production app. */

export const STATIC_DEMO =
  process.env.STATIC_DEMO === "1" || process.env.NEXT_PUBLIC_STATIC_DEMO === "1";

export const PAGES_BASE_PATH = "/jewish-history-quest";

export function getBasePath(): string {
  const fromEnv = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  return STATIC_DEMO ? PAGES_BASE_PATH : "";
}

/** Prefix a root-relative public URL with the GitHub Pages base path. */
export function withBasePath(url: string | null | undefined): string {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const base = getBasePath();
  if (!base) return url;
  if (url === base || url.startsWith(`${base}/`)) return url;
  return url.startsWith("/") ? `${base}${url}` : `${base}/${url}`;
}
