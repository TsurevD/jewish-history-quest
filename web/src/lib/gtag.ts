/**
 * Google Analytics 4 (gtag.js) helpers for the browser.
 *
 * - The measurement ID can be overridden with NEXT_PUBLIC_GA_ID at build time;
 *   set it to an empty string (or "off") to disable GA completely.
 * - GA is only loaded in production builds so local `next dev` sessions do not
 *   pollute the live property.
 * - `gaEvent` never throws and is a no-op on the server or when GA is disabled.
 *
 * Event names follow the taxonomy in docs/ANALYTICS_TRACKING_AND_BASELINE.md
 * (game_started, question_answered, game_completed, card_unlocked, ...).
 */

export const DEFAULT_GA_MEASUREMENT_ID = "G-LW09N0F4BZ";

export function resolveGaMeasurementId(raw: string | undefined): string | null {
  const value = (raw ?? DEFAULT_GA_MEASUREMENT_ID).trim();
  if (!value || value.toLowerCase() === "off") return null;
  // GA4 measurement IDs look like G-XXXXXXXXXX; refuse anything that could break the inline script.
  return /^G-[A-Z0-9]{4,20}$/i.test(value) ? value.toUpperCase() : null;
}

export const GA_MEASUREMENT_ID = resolveGaMeasurementId(process.env.NEXT_PUBLIC_GA_ID);

export const GA_ENABLED = GA_MEASUREMENT_ID !== null && process.env.NODE_ENV === "production";

export type GaParamValue = string | number | boolean | null | undefined;
export type GaParams = Record<string, GaParamValue>;

// GA4 limits: 25 custom params per event, param names <= 40 chars, string values <= 100 chars.
const MAX_PARAMS = 25;
const MAX_NAME_LEN = 40;
const MAX_VALUE_LEN = 100;

/** Drops empty values, clamps strings and enforces GA4 parameter limits. Pure — unit-tested. */
export function sanitizeGaParams(params: GaParams = {}): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [rawKey, value] of Object.entries(params)) {
    if (count >= MAX_PARAMS) break;
    if (value === null || value === undefined) continue;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    const key = rawKey.replace(/[^A-Za-z0-9_]/g, "_").slice(0, MAX_NAME_LEN);
    if (!key || !/^[A-Za-z]/.test(key)) continue;
    out[key] = typeof value === "string" ? value.slice(0, MAX_VALUE_LEN) : value;
    count += 1;
  }
  return out;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** Extracts the person id from a personality card URL (/personalities/<id>). Pure — unit-tested. */
export function personIdFromPath(pathname: string | null | undefined): string | null {
  if (!pathname) return null;
  const m = /^\/personalities\/([^/?#]+)\/?$/.exec(pathname);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/** Sends a GA4 event. Safe to call anywhere; silently ignored when GA is unavailable. */
export function gaEvent(name: string, params: GaParams = {}): void {
  if (!GA_ENABLED || typeof window === "undefined") return;
  if (typeof window.gtag !== "function") return;
  try {
    window.gtag("event", name, sanitizeGaParams(params));
  } catch {
    // Analytics must never break the game.
  }
}
