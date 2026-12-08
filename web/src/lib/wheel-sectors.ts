// ============================================================================
// «Поле чудес» — shared, side-effect-free wheel configuration.
// Imported by both the server engine (authoritative spin outcome) and the
// client component (visual wheel). Contains NO secret data.
// ============================================================================

export type WheelSectorKind = "points" | "double" | "bankrupt" | "zero" | "plus";

export interface WheelSector {
  kind: WheelSectorKind;
  /** Points per opened letter (only for kind === "points"). */
  value: number;
  /** Short label printed on the wheel. */
  label: string;
  /** Fill colour for the sector. */
  color: string;
  /** Label colour. */
  textColor: string;
}

const P = (value: number, color: string, textColor = "#fffaf0"): WheelSector => ({
  kind: "points",
  value,
  label: String(value),
  color,
  textColor,
});

/** Clockwise order starting at 12 o'clock. 16 sectors × 22.5°. */
export const WHEEL_SECTORS: readonly WheelSector[] = [
  P(10, "#1f3a5f"),
  P(25, "#b08d57", "#1c1408"),
  { kind: "bankrupt", value: 0, label: "Банкрот", color: "#111111", textColor: "#f5d27a" },
  P(15, "#7a2e2e"),
  P(40, "#2f5d50"),
  { kind: "double", value: 0, label: "×2", color: "#d4a52c", textColor: "#1c1408" },
  P(20, "#1f3a5f"),
  P(30, "#b08d57", "#1c1408"),
  { kind: "zero", value: 0, label: "0", color: "#5b5b5b", textColor: "#fffaf0" },
  P(50, "#7a2e2e"),
  { kind: "plus", value: 0, label: "+", color: "#2f5d50", textColor: "#f5d27a" },
  P(10, "#1f3a5f"),
  P(35, "#b08d57", "#1c1408"),
  P(20, "#7a2e2e"),
  P(45, "#2f5d50"),
  P(15, "#3e2f5b"),
];

export const WHEEL_SECTOR_ANGLE = 360 / WHEEL_SECTORS.length;

/** Wrong letters allowed per round before the round is lost. */
export const WHEEL_LIVES_PER_ROUND = 3;
/** Rounds (words) per game. */
export const WHEEL_ROUNDS_PER_GAME = 3;
/** Bonus for each still-hidden letter when the whole word is guessed. */
export const WHEEL_WORD_BONUS_PER_HIDDEN = 20;
/** Flat bonus for solving the word (by letters or whole word). */
export const WHEEL_SOLVE_BONUS = 50;
/** Points per opened letter on the ×2 sector before doubling. */
export const WHEEL_DOUBLE_BASE = 20;
/** Max extra points the doubling itself may add (prevents exponential ×2 chains). */
export const WHEEL_DOUBLE_MAX_GAIN = 200;
/** Nominal maximum per round, used for session maxScore. */
export const WHEEL_NOMINAL_MAX_PER_ROUND = 300;

/** Russian alphabet without Ё (Ё is normalised to Е everywhere). */
export const RUSSIAN_ALPHABET = "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ".split("");

export function normalizeRussianLetters(input: string): string {
  return input.toUpperCase().replace(/Ё/g, "Е").replace(/[^А-Я]/g, "");
}
