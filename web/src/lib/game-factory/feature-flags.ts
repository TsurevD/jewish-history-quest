// ============================================================================
// JHQ GAME FACTORY — INDEPENDENT PER-FORMAT FEATURE FLAGS (PR 1A)
// Pure module (works on server, Cloudflare Workers, and browser).
// Every format defaults to `false` so all legacy implementations remain active
// until each replacement passes end-to-end tests and is explicitly enabled.
// ============================================================================

import type { GameFormat } from "./types";

export const ALL_GAME_FORMATS: readonly GameFormat[] = [
  "quiz",
  "quiz_night",
  "crossword",
  "cryptic_crossword",
  "word_search",
  "rebus",
  "logic_puzzle",
  "detective",
  "photo_quiz",
  "music_quiz",
  "satire",
  "truth_or_satire",
] as const;

export type GameFactoryFeatureFlagMap = Readonly<Record<GameFormat, boolean>>;

const DEFAULT_FLAG_STATE: GameFactoryFeatureFlagMap = {
  quiz: false,
  quiz_night: false,
  crossword: false,
  cryptic_crossword: false,
  word_search: false,
  rebus: false,
  logic_puzzle: false,
  detective: false,
  photo_quiz: false,
  music_quiz: false,
  satire: false,
  truth_or_satire: false,
};

export function formatEnvFlagName(format: GameFormat): string {
  return `GF_SERVER_MODE_${format.toUpperCase()}`;
}

function parseBooleanFlag(raw: string | undefined): boolean | null {
  if (raw === undefined) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "1" || normalized === "true" || normalized === "on") return true;
  if (normalized === "0" || normalized === "false" || normalized === "off") return false;
  return null;
}

/**
 * Resolves independent server-mode feature flags for every GameFormat.
 * Precedence:
 *   1. Per-format env var `GF_SERVER_MODE_<FORMAT>` (e.g. `GF_SERVER_MODE_CROSSWORD=1`)
 *   2. Comma-separated list `GF_SERVER_MODES` or `NEXT_PUBLIC_GF_SERVER_MODES`
 *   3. Default `false` (legacy implementation preserved)
 */
export function getGameFactoryFeatureFlags(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
): GameFactoryFeatureFlagMap {
  const result: Record<GameFormat, boolean> = { ...DEFAULT_FLAG_STATE };

  const listRaw = env.GF_SERVER_MODES ?? env.NEXT_PUBLIC_GF_SERVER_MODES;
  if (listRaw && listRaw.trim().length > 0) {
    const enabled = new Set(
      listRaw
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    for (const fmt of ALL_GAME_FORMATS) {
      if (enabled.has(fmt)) {
        result[fmt] = true;
      }
    }
  }

  for (const fmt of ALL_GAME_FORMATS) {
    const explicit = parseBooleanFlag(env[formatEnvFlagName(fmt)]);
    if (explicit !== null) {
      result[fmt] = explicit;
    }
  }

  return result;
}

export function isGameFormatServerEnabled(
  format: GameFormat,
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
): boolean {
  return getGameFactoryFeatureFlags(env)[format] === true;
}
