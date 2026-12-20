// ============================================================================
// JHQ GAME FACTORY — STRICT ALLOWLIST CLIENT SERIALIZER (PR 1A)
// Security rules (GAME_SCHEMA.md Section 3 & Product Owner Approval):
//   1. Always build a brand-new object from explicitly allowlisted fields.
//   2. Per-format ContentSanitizer is MANDATORY; missing sanitizer fails closed.
//   3. Output is deep-cloned and scanned recursively for forbidden secret keys.
//   4. Optional value-canary detects accidental answer text leaks in clues.
// ============================================================================

import { BUILT_IN_CONTENT_SANITIZERS } from "./sanitizers";
import type {
  ClientGamePayload,
  ContentSanitizer,
  GameDefinition,
  GameFormat,
  ServerAnswerKey,
} from "./types";

export const FORBIDDEN_CLIENT_KEYS = new Set([
  // Generic & quiz secret fields
  "answer_key",
  "answerKey",
  "answer",
  "normalizedAnswer",
  "alternatives",
  "correctOptionIndex",
  "correct_option_index",
  "correctAnswer",
  "correct_answer",
  "correctIndex",
  "correct_indices",
  "solution",
  "solutionCount",
  "hiddenHints",
  "hidden_hints",
  "internalScoring",
  "internal_scoring",
  "secret",
  "explanation",
  "eraSortYear",
  // Word Search (word-puzzles-data.ts & generators/word-search.ts)
  "placed",
  "placements",
  "cells",
  // Logic Puzzle (generators/logic-puzzle.ts)
  "assignment",
  // Cryptic Crossword (word-puzzles-data.ts)
  "logicHint",
  "logicExplanation",
  // Investigation (detective-rebus-data.ts)
  "analysisHint",
  "captionAfterSolve",
  "finalResolution",
  "revealPortraitUrl",
  // Rebus (detective-rebus-data.ts)
  "baseWord",
  "resultChunk",
  "breakdown",
  // Satire & Visual Mysteries (satire-data.ts & visual-mysteries-data.ts)
  "revealPhotoUrl",
  "revealImageUrl",
  "documentaryFact",
  "originNote",
  // Truth or Satire (truth-satire-data.ts)
  "isTrue",
  "verdictBadge",
  "realityCheck",
]);

const contentSanitizers = new Map<GameFormat, ContentSanitizer<Record<string, unknown>>>();

for (const entry of BUILT_IN_CONTENT_SANITIZERS) {
  contentSanitizers.set(entry.format, entry.sanitizer);
}

/**
 * Registers or replaces the mandatory allowlist sanitizer for a format.
 */
export function registerContentSanitizer<TContent>(
  format: GameFormat,
  sanitizer: ContentSanitizer<TContent>
): void {
  contentSanitizers.set(
    format,
    sanitizer as unknown as ContentSanitizer<Record<string, unknown>>
  );
}

export function hasContentSanitizer(format: GameFormat): boolean {
  return contentSanitizers.has(format);
}

export function getRegisteredSanitizerFormats(): GameFormat[] {
  return Array.from(contentSanitizers.keys());
}

/**
 * Constructs a strictly allowlisted ClientGamePayload from a GameDefinition.
 * FAILS CLOSED if no ContentSanitizer is registered for `def.format`.
 */
export function toClientGamePayload<TContent, TAnswerKey>(
  def: GameDefinition<TContent, TAnswerKey>,
  options?: {
    /** Optional override sanitizer — still must pass recursive leak assertions */
    sanitizeContent?: ContentSanitizer<TContent>;
    /** Supplementary answer strings to scan as value canaries (allowlist remains primary boundary) */
    forbiddenValues?: string[];
    minCanaryLength?: number;
    /** When true, also checks standalone word-token matches for short answers (1..minCanaryLength-1 chars) */
    checkShortAnswers?: boolean;
  }
): ClientGamePayload<TContent> {
  const registered = contentSanitizers.get(def.format);
  const sanitizer = options?.sanitizeContent
    ? options.sanitizeContent
    : (registered as ContentSanitizer<TContent> | undefined);

  if (!sanitizer) {
    throw new Error(`MISSING_CONTENT_SANITIZER: no allowlist sanitizer registered for format '${def.format}'`);
  }

  const sanitizedRaw = sanitizer(def.content);
  const safeContent = structuredClone(sanitizedRaw);

  const payload: ClientGamePayload<TContent> = {
    schema_version: def.schema_version,
    game_id: def.game_id,
    version: def.version,
    format: def.format,
    title: def.title,
    language: def.language,
    theme: def.theme,
    description: def.description,
    ...(def.instructions !== undefined ? { instructions: def.instructions } : {}),
    difficulty: def.difficulty,
    estimated_duration_minutes: def.estimated_duration_minutes,
    content: safeContent,
    publication_status: def.publication.status,
    generator_id: def.generation.generator_id,
    generator_version: def.generation.generator_version,
  };

  assertNoSecretLeak(payload);

  if (options?.forbiddenValues && options.forbiddenValues.length > 0) {
    const valueLeaks = findAnswerValueLeaks(
      payload,
      options.forbiddenValues,
      options.minCanaryLength,
      options.checkShortAnswers
    );
    if (valueLeaks.length > 0) {
      throw new Error(
        `CLIENT_PAYLOAD_VALUE_LEAK: forbidden answer values leaked (${valueLeaks.join(", ")})`
      );
    }
  }

  return payload;
}

/**
 * Extracts the strictly server-only verification envelope.
 */
export function toServerAnswerKey<TContent, TAnswerKey>(
  def: GameDefinition<TContent, TAnswerKey>
): ServerAnswerKey<TAnswerKey> {
  return structuredClone({
    schema_version: def.schema_version,
    game_id: def.game_id,
    version: def.version,
    format: def.format,
    answer_key: def.answer_key,
    provenance: def.provenance,
    generation: def.generation,
    validation: def.validation,
  });
}

/**
 * Recursively scans a candidate client payload for forbidden secret keys.
 * Returns a list of dotted paths where leaks were detected (empty array = safe).
 */
export function findSecretKeyLeaks(value: unknown, path = "$"): string[] {
  const leaks: string[] = [];
  if (value === null || typeof value !== "object") {
    return leaks;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      leaks.push(...findSecretKeyLeaks(value[i], `${path}[${i}]`));
    }
    return leaks;
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    const nextPath = `${path}.${key}`;
    if (FORBIDDEN_CLIENT_KEYS.has(key)) {
      leaks.push(nextPath);
    }
    leaks.push(...findSecretKeyLeaks(nested, nextPath));
  }

  return leaks;
}

const HEBREW_FINALS_MAP: Readonly<Record<string, string>> = {
  "\u05da": "\u05db", // ך -> כ
  "\u05dd": "\u05de", // ם -> מ
  "\u05df": "\u05e0", // ן -> נ
  "\u05e3": "\u05e4", // ף -> פ
  "\u05e5": "\u05e6", // ץ -> צ
};

function normalizeForCanary(input: string): string {
  return input
    .normalize("NFKC")
    .normalize("NFD")
    // Strip Latin combining marks and Hebrew niqqud / cantillation marks
    .replace(/[\u0300-\u036f\u0591-\u05c7]/g, "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[ךםןףץ]/g, (ch) => HEBREW_FINALS_MAP[ch] ?? ch);
}

function collectStringLeaves(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (value === null || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectStringLeaves(item, out);
    }
    return;
  }
  for (const nested of Object.values(value as Record<string, unknown>)) {
    collectStringLeaves(nested, out);
  }
}

/**
 * Supplementary defense-in-depth scan for literal answer value leaks.
 * Field-by-field allowlist sanitization (`ContentSanitizer`) remains the primary
 * security boundary.
 * - Strings with length >= minLength (default 4): normalized substring check.
 * - Shorter strings (1..minLength-1) when checkShortAnswers=true: Unicode
 *   word-token match across string leaf values only (reduces false positives
 *   such as "ом" inside "дом").
 */
export function findAnswerValueLeaks(
  payload: unknown,
  forbiddenValues: string[],
  minLength = 4,
  checkShortAnswers = false
): string[] {
  const stringLeaves: string[] = [];
  collectStringLeaves(payload, stringLeaves);
  const normalizedLeaves = stringLeaves.map(normalizeForCanary);
  const tokenSet = checkShortAnswers
    ? new Set(
        normalizedLeaves.flatMap((leaf) =>
          leaf.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
        )
      )
    : null;

  const matched = new Set<string>();
  for (const raw of forbiddenValues) {
    const needle = normalizeForCanary(raw);
    if (!needle) continue;
    if (needle.length >= minLength) {
      if (normalizedLeaves.some((leaf) => leaf.includes(needle))) {
        matched.add(raw);
      }
    } else if (checkShortAnswers && tokenSet) {
      if (tokenSet.has(needle) || normalizedLeaves.some((leaf) => leaf === needle)) {
        matched.add(raw);
      }
    }
  }
  return Array.from(matched);
}

/**
 * Throws if any forbidden secret key is present anywhere in a client payload.
 */
export function assertNoSecretLeak(payload: unknown): void {
  const leaks = findSecretKeyLeaks(payload);
  if (leaks.length > 0) {
    throw new Error(`CLIENT_PAYLOAD_SECRET_LEAK: forbidden keys detected at ${leaks.join(", ")}`);
  }
}
