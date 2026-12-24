import { headers } from "next/headers";

/**
 * Public origin of the running site (works behind a tunnel, reverse proxy or custom domain).
 * Priority: explicit SITE_URL env, then forwarded headers of the current request.
 */
export async function getSiteOrigin(): Promise<string> {
  const fromEnv = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  if (process.env.STATIC_DEMO === "1" || process.env.NEXT_PUBLIC_STATIC_DEMO === "1") {
    return "https://tsurevd.github.io/jewish-history-quest";
  }
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto =
    h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
