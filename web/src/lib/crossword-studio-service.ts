// ============================================================================
// JHQ ADMIN COMMAND CENTER — PR 6: CROSSWORD STUDIO SERVICE
// Reuses existing Game Factory tables (`game_generation_runs`,
// `game_generation_candidates`, `game_validation_results`, `game_publications`),
// `validateCrosswordIndependent`, and deterministic `generateCrosswordGame`.
//
// Core governance guarantees:
//   - AI confidence is NEVER treated as historical verification.
//   - Every manual edit creates a new immutable version (`MAX(version) + 1`).
//   - Generated/edited crosswords start as `editorial_status = 'generated'`
//     and are NEVER auto-published.
//   - Publishing requires `game_factory:publish` AND passing blocking checks.
// ============================================================================

import crypto from "crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  gameGenerationCandidates,
  gameGenerationRuns,
  gamePublications,
  gameValidationResults,
} from "@/db";
import { CLASSIC_CROSSWORD_PUZZLE } from "@/lib/crossword-data";
import {
  classicCrosswordAdapter,
  normalizeCrosswordWord,
  type CrosswordAnswerEntry,
  type CrosswordAnswerKey,
  type CrosswordPublicContent,
  type CrosswordPublicSlot,
} from "@/lib/game-factory/adapters/crossword";
import { generateCrosswordGame } from "@/lib/game-factory/generators/crossword-csp";
import {
  runAtomicSqlBatch,
  type AtomicSqlStatement,
} from "@/lib/game-factory/db-tx";
import {
  ensureGeneratorRegistrySeeded,
  publishCandidate,
  transitionCandidateStatus,
} from "@/lib/game-factory/repository";
import { resolveGeneratorAiRoute } from "@/lib/game-factory/runtime-policy";
import { validateCrosswordIndependent } from "@/lib/game-factory/solvers/crossword-solver";
import type { GameValidationCheck, SupportedLanguage } from "@/lib/game-factory/types";
import { writeAuditLog } from "@/lib/admin-rbac";

export interface CrosswordSourceRef {
  id: string;
  citation: string;
  url?: string;
  entityType?: "person" | "riddle" | "cultural_term" | "historical_event" | "primary_source";
}

const PLACEHOLDER_CITATION_RE =
  /^(test|todo|tbd|n\/?a|none|null|dummy|placeholder|sample|example|abcde?|asdf+|12345+|source|citation|ref|link|url|тест|заглушка|пример|источник|нет|пусто)[\s\d._#-]*$/i;

export function isValidHistoricalCitation(source: CrosswordSourceRef | null | undefined): boolean {
  if (!source || typeof source.citation !== "string") return false;
  const cite = source.citation.trim();
  if (cite.length < 12) {
    // Allow concise citation ONLY when paired with a verified entity reference ID
    const hasCuratedRef =
      typeof source.id === "string" && /^(JCWC-\d{4}|TERM-[A-Z0-9_-]+)$/.test(source.id.trim());
    if (!hasCuratedRef || cite.length < 6) return false;
  }
  if (PLACEHOLDER_CITATION_RE.test(cite)) return false;
  if (/^(.)\1{4,}$/.test(cite.replace(/\s+/g, ""))) return false;
  const meaningfulWords = cite.split(/\s+/).filter((w) => w.length >= 2);
  const hasUrlOrRef =
    /https?:\/\/[^\s]+\.[^\s]+/i.test(cite) ||
    /^(JCWC-\d{4}|TERM-[A-Z0-9_-]+)$/.test((source.id ?? "").trim());
  if (meaningfulWords.length < 2 && !hasUrlOrRef) return false;
  return true;
}

export interface CrosswordWordInput {
  id?: string;
  number?: number;
  dir: "H" | "V";
  row: number;
  col: number;
  answer: string;
  clue: string;
  fact?: string;
  sourceRefId?: string;
}

export interface CrosswordStudioPayload {
  gameId?: string;
  title: string;
  description?: string;
  theme?: string;
  language: SupportedLanguage;
  difficulty: 1 | 2 | 3 | 4 | 5;
  rows: number;
  cols: number;
  words: CrosswordWordInput[];
  sources: CrosswordSourceRef[];
  notes?: string;
  /** Optional metadata ONLY — NEVER substitutes for historical verification. */
  aiConfidence?: number | null;
}

export interface StudioCheckDetail extends Omit<GameValidationCheck, "details"> {
  code:
    | "grid_structure"
    | "word_placement"
    | "intersections"
    | "answer_spelling"
    | "clue_answer_consistency"
    | "historical_accuracy"
    | "duplicate_detection"
    | "language_grammar"
    | "difficulty_consistency"
    | "mobile_usability";
  titleRu: string;
  titleEn: string;
  details: string[];
}

export interface CrosswordStudioValidationReport {
  status: "passed" | "failed" | "warning";
  blockingPassed: boolean;
  score: number;
  checks: StudioCheckDetail[];
  blockingErrors: string[];
  warnings: string[];
  gridPreview: string[][];
  intersectionCells: Array<{ row: number; col: number; letter: string }>;
  conflictCells: Array<{ row: number; col: number; letters: string[] }>;
  historicalVerificationStatus: "unverified" | "source_linked" | "verified_by_human";
  aiConfidenceNote: string | null;
  estimatedDifficulty: 1 | 2 | 3 | 4 | 5;
}

function nowIso(): string {
  return new Date().toISOString();
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildAuditSql(
  actor: string,
  actorUserId: string | null | undefined,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  metadata?: Record<string, unknown>,
  createdAt = nowIso()
): AtomicSqlStatement {
  return {
    sql: `INSERT INTO content_audit_logs (
            id, actor, actor_user_id, action, entity_type, entity_id, summary, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [
      crypto.randomUUID(),
      actor,
      actorUserId ?? null,
      action,
      entityType,
      entityId,
      summary,
      metadata ? JSON.stringify(metadata) : null,
      createdAt,
    ],
  };
}

function detectScript(str: string): { cyrillic: number; latin: number; hebrew: number } {
  let cyrillic = 0;
  let latin = 0;
  let hebrew = 0;
  for (const ch of str) {
    if (/[А-Яа-яЁё]/.test(ch)) cyrillic++;
    else if (/[A-Za-z]/.test(ch)) latin++;
    else if (/[\u0590-\u05FF]/.test(ch)) hebrew++;
  }
  return { cyrillic, latin, hebrew };
}

function isCleanAnswerWord(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 2 || trimmed.length > 25) return false;
  return /^[А-Яа-яЁёA-Za-z\u0590-\u05FF-]+$/.test(trimmed);
}

function hasAnswerLeak(clue: string, answer: string): boolean {
  const normClue = normalizeCrosswordWord(clue);
  const normAns = normalizeCrosswordWord(answer);
  if (normAns.length < 3) return false;
  // Exact substring match for words >= 4 letters or stem match for >= 5 letters
  const escaped = normAns.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exactRegex = new RegExp(`(^|[^А-ЯA-Z\\u0590-\\u05FF])${escaped}([^А-ЯA-Z\\u0590-\\u05FF]|$)`, "u");
  if (exactRegex.test(normClue)) return true;
  if (normAns.length >= 5) {
    const stem = normAns.slice(0, Math.max(4, normAns.length - 1));
    if (normClue.includes(stem)) return true;
  }
  return false;
}

function estimateDifficulty(words: CrosswordWordInput[], rows: number, cols: number): 1 | 2 | 3 | 4 | 5 {
  if (words.length === 0) return 1;
  const avgLen = words.reduce((s, w) => s + Array.from(w.answer.trim()).length, 0) / words.length;
  const avgClue = words.reduce((s, w) => s + w.clue.trim().length, 0) / words.length;
  let score = 0;
  if (words.length >= 16) score += 2;
  else if (words.length >= 10) score += 1;
  if (avgLen >= 7.5) score += 2;
  else if (avgLen >= 5.5) score += 1;
  if (avgClue >= 80) score += 1;
  if (rows * cols >= 196) score += 1;
  return Math.max(1, Math.min(5, score)) as 1 | 2 | 3 | 4 | 5;
}

export function normalizeWordsToGameStructs(
  rows: number,
  cols: number,
  words: CrosswordWordInput[]
): { content: CrosswordPublicContent; answerKey: CrosswordAnswerKey } {
  const slots: CrosswordPublicSlot[] = [];
  const answerWords: Record<string, CrosswordAnswerEntry> = {};

  words.forEach((w, idx) => {
    const num = Number.isInteger(w.number) && (w.number ?? 0) > 0 ? w.number! : idx + 1;
    const dir: "H" | "V" = w.dir === "V" ? "V" : "H";
    const id = w.id && w.id.trim().length > 0 ? w.id.trim() : `${dir}${num}`;
    const cleanAnswer = w.answer.trim().toUpperCase();
    slots.push({
      id,
      number: num,
      dir,
      row: w.row,
      col: w.col,
      length: Array.from(cleanAnswer).length,
      clue: w.clue.trim(),
    });
    answerWords[id] = {
      answer: cleanAnswer,
      normalizedAnswer: normalizeCrosswordWord(cleanAnswer),
      fact: (w.fact ?? "").trim(),
      row: w.row,
      col: w.col,
      dir,
    };
  });

  return {
    content: { rows, cols, slots },
    answerKey: { words: answerWords },
  };
}

/**
 * Executes all 10 automated Crossword Studio checks.
 * Historical verification is strictly decoupled from AI confidence and solver scores.
 */
export function runCrosswordStudioChecks(
  input: CrosswordStudioPayload,
  options?: {
    existingAnswerPool?: Set<string>;
    humanVerifiedAt?: string | null;
  }
): CrosswordStudioValidationReport {
  const rows = Math.floor(input.rows);
  const cols = Math.floor(input.cols);
  const { content, answerKey } = normalizeWordsToGameStructs(rows, cols, input.words);
  const solver =
    rows > 0 && cols > 0 && rows <= 40 && cols <= 40
      ? validateCrosswordIndependent(content, answerKey)
      : {
          status: "failed" as const,
          score: 0,
          checks: [],
          blockingErrors: [`Invalid grid dimensions: ${rows}x${cols}`],
          warnings: [],
          gridPreview: [],
        };

  const checks: StudioCheckDetail[] = [];
  const blockingErrors: string[] = [];
  const warnings: string[] = [];

  // 1. Grid structure
  const structErrors: string[] = [];
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 5 || cols < 5 || rows > 25 || cols > 25) {
    structErrors.push(`Grid size ${rows}×${cols} must be between 5×5 and 25×25.`);
  }
  if (input.words.length === 0) {
    structErrors.push("Crossword must contain at least 1 word.");
  }
  const seenIds = new Set<string>();
  for (const s of content.slots) {
    if (seenIds.has(s.id)) structErrors.push(`Duplicate slot ID: ${s.id}`);
    seenIds.add(s.id);
    if (!Number.isInteger(s.row) || !Number.isInteger(s.col)) {
      structErrors.push(`Slot ${s.id} has non-integer coordinates.`);
    }
  }
  checks.push({
    code: "grid_structure",
    name: "grid_structure",
    titleRu: "1. Структура сетки",
    titleEn: "1. Grid structure",
    status: structErrors.length === 0 ? "passed" : "failed",
    blocking: true,
    message: structErrors.length === 0 ? `${rows}×${cols}, ${content.slots.length} слотов` : structErrors[0],
    details: structErrors,
  });
  blockingErrors.push(...structErrors);

  // Build detailed cell ownership map for checks 2 & 3
  const cellOwners = new Map<string, Array<{ slotId: string; dir: "H" | "V"; letter: string }>>();
  const placementErrors: string[] = [];
  const placementWarnings: string[] = [];
  const intersectionErrors: string[] = [];
  const intersectionCells: Array<{ row: number; col: number; letter: string }> = [];
  const conflictCells: Array<{ row: number; col: number; letters: string[] }> = [];

  for (const slot of content.slots) {
    const entry = answerKey.words[slot.id];
    const chars = Array.from(normalizeCrosswordWord(entry.answer));
    if (chars.length === 0) continue;
    for (let i = 0; i < chars.length; i++) {
      const r = slot.row + (slot.dir === "V" ? i : 0);
      const c = slot.col + (slot.dir === "H" ? i : 0);
      if (r < 0 || r >= rows || c < 0 || c >= cols) {
        placementErrors.push(`Slot ${slot.id} (${entry.answer}) out of bounds at (${r}, ${c}).`);
        continue;
      }
      const key = `${r},${c}`;
      const list = cellOwners.get(key) ?? [];
      list.push({ slotId: slot.id, dir: slot.dir, letter: chars[i] });
      cellOwners.set(key, list);
    }
  }

  // Check end-cap adjacency (word running straight into another word in same direction)
  const slotByStart = new Set(content.slots.map((s) => `${s.row},${s.col},${s.dir}`));
  for (const slot of content.slots) {
    const entry = answerKey.words[slot.id];
    const len = Array.from(normalizeCrosswordWord(entry.answer)).length;
    const beforeR = slot.row - (slot.dir === "V" ? 1 : 0);
    const beforeC = slot.col - (slot.dir === "H" ? 1 : 0);
    const afterR = slot.row + (slot.dir === "V" ? len : 0);
    const afterC = slot.col + (slot.dir === "H" ? len : 0);
    if (cellOwners.has(`${beforeR},${beforeC}`)) {
      placementWarnings.push(`Slot ${slot.id} directly touches a cell before its start (${beforeR},${beforeC}).`);
    }
    if (cellOwners.has(`${afterR},${afterC}`)) {
      placementWarnings.push(`Slot ${slot.id} directly touches a cell after its end (${afterR},${afterC}).`);
    }
    void slotByStart;
  }

  for (const [key, owners] of cellOwners.entries()) {
    if (owners.length < 2) continue;
    const [rStr, cStr] = key.split(",");
    const r = Number(rStr);
    const c = Number(cStr);
    const uniqueLetters = Array.from(new Set(owners.map((o) => o.letter)));
    const sameDir = owners.length > 1 && owners.every((o) => o.dir === owners[0].dir);
    if (sameDir) {
      placementErrors.push(`Parallel overlap at (${r},${c}) between ${owners.map((o) => o.slotId).join(" & ")}.`);
    }
    if (uniqueLetters.length > 1) {
      conflictCells.push({ row: r, col: c, letters: uniqueLetters });
      intersectionErrors.push(
        `Intersection conflict at (${r},${c}): ${owners.map((o) => `${o.slotId}=${o.letter}`).join(" vs ")}.`
      );
    } else {
      intersectionCells.push({ row: r, col: c, letter: uniqueLetters[0] });
    }
  }

  // 2. Word placement
  const placementStatus =
    placementErrors.length > 0 ? "failed" : placementWarnings.length > 0 ? "warning" : "passed";
  checks.push({
    code: "word_placement",
    name: "word_placement",
    titleRu: "2. Размещение слов",
    titleEn: "2. Word placement",
    status: placementStatus,
    blocking: true,
    message:
      placementErrors.length > 0
        ? placementErrors[0]
        : placementWarnings.length > 0
          ? `${placementWarnings.length} adj. warning(s)`
          : `${content.slots.length} words placed within bounds`,
    details: [...placementErrors, ...placementWarnings],
  });
  blockingErrors.push(...placementErrors);
  warnings.push(...placementWarnings);

  // 3. Horizontal & vertical intersections
  const interWarnings: string[] = [];
  if (content.slots.length > 1 && intersectionCells.length === 0) {
    interWarnings.push("Multi-word crossword has zero intersections (disconnected grid).");
  }
  checks.push({
    code: "intersections",
    name: "intersections",
    titleRu: "3. Пересечения H/V",
    titleEn: "3. H/V intersections",
    status:
      intersectionErrors.length > 0 ? "failed" : interWarnings.length > 0 ? "warning" : "passed",
    blocking: true,
    message:
      intersectionErrors.length > 0
        ? intersectionErrors[0]
        : `${intersectionCells.length} valid intersections`,
    details: [...intersectionErrors, ...interWarnings],
  });
  blockingErrors.push(...intersectionErrors);
  warnings.push(...interWarnings);

  // 4. Answer spelling & alphabet
  const spellErrors: string[] = [];
  const spellWarnings: string[] = [];
  for (const slot of content.slots) {
    const raw = answerKey.words[slot.id].answer;
    if (!isCleanAnswerWord(raw)) {
      spellErrors.push(`Slot ${slot.id} ("${raw}") contains invalid characters or invalid length.`);
    }
    const sc = detectScript(raw);
    const activeScripts = [sc.cyrillic > 0, sc.latin > 0, sc.hebrew > 0].filter(Boolean).length;
    if (activeScripts > 1) {
      spellErrors.push(`Slot ${slot.id} ("${raw}") mixes multiple writing scripts.`);
    }
    if (raw.includes("-")) {
      spellWarnings.push(`Slot ${slot.id} ("${raw}") contains a hyphen — confirm grid convention.`);
    }
  }
  checks.push({
    code: "answer_spelling",
    name: "answer_spelling",
    titleRu: "4. Орфография и алфавит ответов",
    titleEn: "4. Answer spelling & alphabet",
    status: spellErrors.length > 0 ? "failed" : spellWarnings.length > 0 ? "warning" : "passed",
    blocking: true,
    message: spellErrors.length > 0 ? spellErrors[0] : `${content.slots.length} answers clean`,
    details: [...spellErrors, ...spellWarnings],
  });
  blockingErrors.push(...spellErrors);
  warnings.push(...spellWarnings);

  // 5. Clue-to-answer consistency (no empty clues, no answer leak in clue!)
  const clueErrors: string[] = [];
  const clueWarnings: string[] = [];
  for (const slot of content.slots) {
    const clue = slot.clue.trim();
    const ans = answerKey.words[slot.id].answer;
    if (clue.length < 8) {
      clueErrors.push(`Slot ${slot.id}: clue is too short (${clue.length} chars, min 8).`);
    } else if (hasAnswerLeak(clue, ans)) {
      clueErrors.push(`Slot ${slot.id}: clue leaks the answer "${ans}".`);
    }
    if (!answerKey.words[slot.id].fact || answerKey.words[slot.id].fact.trim().length < 5) {
      clueWarnings.push(`Slot ${slot.id}: missing historical fun fact explanation.`);
    }
  }
  checks.push({
    code: "clue_answer_consistency",
    name: "clue_answer_consistency",
    titleRu: "5. Согласованность подсказки и ответа",
    titleEn: "5. Clue-to-answer consistency",
    status: clueErrors.length > 0 ? "failed" : clueWarnings.length > 0 ? "warning" : "passed",
    blocking: true,
    message: clueErrors.length > 0 ? clueErrors[0] : "Clues valid, no answer leaks",
    details: [...clueErrors, ...clueWarnings],
  });
  blockingErrors.push(...clueErrors);
  warnings.push(...clueWarnings);

  // 6. Historical accuracy gate (requires non-placeholder sources; NEVER equates AI confidence with verification!)
  const validSources = (input.sources ?? []).filter((s) => isValidHistoricalCitation(s));
  const rejectedPlaceholders = (input.sources ?? []).filter(
    (s) => s && s.citation && s.citation.trim().length > 0 && !isValidHistoricalCitation(s)
  );
  const histErrors: string[] = [];
  const histWarnings: string[] = [];
  if (validSources.length === 0) {
    histErrors.push(
      rejectedPlaceholders.length > 0
        ? "Placeholder or insufficient historical citation rejected. Provide a real bibliographic/archive citation (>= 12 chars, >= 2 words, or curated JCWC/TERM ref). AI confidence does not replace historical verification."
        : "Missing supporting historical sources (at least 1 substantive citation required). AI confidence does not replace historical verification."
    );
  } else if (rejectedPlaceholders.length > 0) {
    histWarnings.push(`${rejectedPlaceholders.length} placeholder/short citation(s) ignored.`);
  }
  const hasHumanVerification = Boolean(options?.humanVerifiedAt);
  const historicalVerificationStatus: CrosswordStudioValidationReport["historicalVerificationStatus"] =
    hasHumanVerification
      ? "verified_by_human"
      : validSources.length > 0
        ? "source_linked"
        : "unverified";

  if (!hasHumanVerification && validSources.length > 0) {
    histWarnings.push(
      "Sources attached, pending human Historical Fact Checker sign-off (PR 7 workflow)."
    );
  }
  const aiConfidenceNote =
    input.aiConfidence !== undefined && input.aiConfidence !== null
      ? `AI confidence (${Math.round(input.aiConfidence * 100)}%) is informational only and is NOT counted as historical verification.`
      : null;
  if (aiConfidenceNote) {
    histWarnings.push(aiConfidenceNote);
  }

  checks.push({
    code: "historical_accuracy",
    name: "historical_accuracy",
    titleRu: "6. Историческая достоверность и источники",
    titleEn: "6. Historical accuracy & sources",
    status: histErrors.length > 0 ? "failed" : hasHumanVerification ? "passed" : "warning",
    blocking: true,
    message:
      histErrors.length > 0
        ? "Sources required (AI ≠ verification)"
        : hasHumanVerification
          ? "Verified by human fact-checker"
          : `${validSources.length} source(s) linked · pending human verification`,
    details: [...histErrors, ...histWarnings],
  });
  blockingErrors.push(...histErrors);
  warnings.push(...histWarnings);

  // 7. Duplicate detection (intra-puzzle + optional corpus overlap)
  const dupErrors: string[] = [];
  const dupWarnings: string[] = [];
  const seenAnswers = new Map<string, string>();
  for (const slot of content.slots) {
    const norm = normalizeCrosswordWord(answerKey.words[slot.id].answer);
    const prev = seenAnswers.get(norm);
    if (prev) {
      dupErrors.push(`Duplicate answer "${norm}" in slots ${prev} and ${slot.id}.`);
    } else {
      seenAnswers.set(norm, slot.id);
    }
    if (options?.existingAnswerPool?.has(norm)) {
      dupWarnings.push(`Word "${norm}" already appears in an existing crossword issue.`);
    }
  }
  checks.push({
    code: "duplicate_detection",
    name: "duplicate_detection",
    titleRu: "7. Поиск дубликатов",
    titleEn: "7. Duplicate detection",
    status: dupErrors.length > 0 ? "failed" : dupWarnings.length > 0 ? "warning" : "passed",
    blocking: true,
    message:
      dupErrors.length > 0
        ? dupErrors[0]
        : dupWarnings.length > 0
          ? `${dupWarnings.length} overlap warning(s)`
          : "No duplicate words",
    details: [...dupErrors, ...dupWarnings],
  });
  blockingErrors.push(...dupErrors);
  warnings.push(...dupWarnings);

  // 8. Language & grammar heuristics
  const langWarnings: string[] = [];
  for (const slot of content.slots) {
    const clue = slot.clue.trim();
    if (!clue) continue;
    const sc = detectScript(clue);
    if (input.language === "ru" && sc.cyrillic === 0 && sc.latin > 0) {
      langWarnings.push(`Slot ${slot.id}: clue appears non-Cyrillic for language='ru'.`);
    }
    if (input.language === "en" && sc.latin === 0 && sc.cyrillic > 0) {
      langWarnings.push(`Slot ${slot.id}: clue appears non-Latin for language='en'.`);
    }
    if (input.language === "he" && sc.hebrew === 0 && (sc.cyrillic > 0 || sc.latin > 0)) {
      langWarnings.push(`Slot ${slot.id}: clue appears non-Hebrew for language='he'.`);
    }
    if (/\s{2,}/.test(clue)) {
      langWarnings.push(`Slot ${slot.id}: clue contains repeated spaces.`);
    }
    if (!/[.?!…»"]$/.test(clue)) {
      langWarnings.push(`Slot ${slot.id}: clue should end with punctuation.`);
    }
  }
  checks.push({
    code: "language_grammar",
    name: "language_grammar",
    titleRu: "8. Язык и грамотность",
    titleEn: "8. Language & grammar",
    status: langWarnings.length > 0 ? "warning" : "passed",
    blocking: false,
    message:
      langWarnings.length > 0
        ? `${langWarnings.length} style/script note(s)`
        : `Consistent (${input.language.toUpperCase()})`,
    details: langWarnings,
  });
  warnings.push(...langWarnings);

  // 9. Difficulty consistency
  const estDiff = estimateDifficulty(input.words, rows, cols);
  const diffGap = Math.abs(input.difficulty - estDiff);
  const diffWarnings: string[] = [];
  if (diffGap >= 2) {
    diffWarnings.push(
      `Claimed difficulty D${input.difficulty} diverges from estimated D${estDiff} based on length/word count.`
    );
  }
  checks.push({
    code: "difficulty_consistency",
    name: "difficulty_consistency",
    titleRu: "9. Соответствие сложности",
    titleEn: "9. Difficulty consistency",
    status: diffWarnings.length > 0 ? "warning" : "passed",
    blocking: false,
    message: `Claimed D${input.difficulty} · Estimated D${estDiff}`,
    details: diffWarnings,
  });
  warnings.push(...diffWarnings);

  // 10. Mobile usability
  const mobWarnings: string[] = [];
  if (rows > 15 || cols > 15) {
    mobWarnings.push(`Grid ${rows}×${cols} exceeds 15×15 recommended mobile width on 390px screens.`);
  }
  if (content.slots.length > 24) {
    mobWarnings.push(`High word count (${content.slots.length} > 24) increases mobile scroll load.`);
  }
  const longClues = content.slots.filter((s) => s.clue.trim().length > 140);
  if (longClues.length > 0) {
    mobWarnings.push(`${longClues.length} clue(s) exceed 140 chars (may clip on mobile).`);
  }
  checks.push({
    code: "mobile_usability",
    name: "mobile_usability",
    titleRu: "10. Удобство на мобильных",
    titleEn: "10. Mobile usability",
    status: mobWarnings.length > 0 ? "warning" : "passed",
    blocking: false,
    message: mobWarnings.length > 0 ? `${mobWarnings.length} mobile note(s)` : "Mobile-ready (<=15×15)",
    details: mobWarnings,
  });
  warnings.push(...mobWarnings);

  // Combine independent solver errors defensively
  for (const e of solver.blockingErrors) {
    if (!blockingErrors.includes(e)) blockingErrors.push(e);
  }

  const blockingPassed = blockingErrors.length === 0;
  const warningPenalty = Math.min(35, warnings.length * 4);
  const score = blockingPassed ? Math.max(40, Math.min(100, 100 - warningPenalty)) : 0;
  const status: CrosswordStudioValidationReport["status"] = !blockingPassed
    ? "failed"
    : warnings.length > 0
      ? "warning"
      : "passed";

  return {
    status,
    blockingPassed,
    score,
    checks,
    blockingErrors,
    warnings,
    gridPreview: solver.gridPreview,
    intersectionCells,
    conflictCells,
    historicalVerificationStatus,
    aiConfidenceNote,
    estimatedDifficulty: estDiff,
  };
}

function getClassicWordPool(): Set<string> {
  return new Set(CLASSIC_CROSSWORD_PUZZLE.words.map((w) => normalizeCrosswordWord(w.answer)));
}

export function getClassicSeedPayload(): CrosswordStudioPayload {
  const def = classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE);
  return {
    gameId: def.game_id,
    title: CLASSIC_CROSSWORD_PUZZLE.title,
    description: CLASSIC_CROSSWORD_PUZZLE.subtitle,
    theme: "jewish_history_traditions",
    language: "ru",
    difficulty: 3,
    rows: CLASSIC_CROSSWORD_PUZZLE.rows,
    cols: CLASSIC_CROSSWORD_PUZZLE.cols,
    words: CLASSIC_CROSSWORD_PUZZLE.words.map((w) => ({
      id: w.id,
      number: w.number,
      dir: w.dir,
      row: w.row,
      col: w.col,
      answer: w.answer,
      clue: w.clue,
      fact: w.fact,
    })),
    sources: [],
    notes: "Imported from static CLASSIC_CROSSWORD_PUZZLE — requires source citations before publication.",
    aiConfidence: null,
  };
}

export async function listCrosswordStudioOverview() {
  const candidates = await db
    .select({
      candidateId: gameGenerationCandidates.candidateId,
      runId: gameGenerationCandidates.runId,
      gameId: gameGenerationCandidates.gameId,
      version: gameGenerationCandidates.version,
      title: gameGenerationCandidates.title,
      qualityScore: gameGenerationCandidates.qualityScore,
      editorialStatus: gameGenerationCandidates.editorialStatus,
      reviewedBy: gameGenerationCandidates.reviewedBy,
      reviewedAt: gameGenerationCandidates.reviewedAt,
      provenanceJson: gameGenerationCandidates.provenanceJson,
      createdAt: gameGenerationCandidates.createdAt,
      updatedAt: gameGenerationCandidates.updatedAt,
      // Explicitly omit answerKeyJson!
    })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.format, "crossword"))
    .orderBy(desc(gameGenerationCandidates.updatedAt))
    .limit(100)
    .all();

  const candIds = candidates.map((c) => c.candidateId);
  const pubs =
    candIds.length > 0
      ? await db
          .select({
            candidateId: gamePublications.candidateId,
            publicationId: gamePublications.publicationId,
            status: gamePublications.status,
            publishedAt: gamePublications.publishedAt,
          })
          .from(gamePublications)
          .where(inArray(gamePublications.candidateId, candIds))
          .all()
      : [];
  const pubByCand = new Map<string, (typeof pubs)[number]>();
  for (const p of pubs) {
    if (!pubByCand.has(p.candidateId) || p.status === "published") {
      pubByCand.set(p.candidateId, p);
    }
  }

  const latestVals =
    candIds.length > 0
      ? await db
          .select({
            candidateId: gameValidationResults.candidateId,
            status: gameValidationResults.status,
            score: gameValidationResults.score,
            createdAt: gameValidationResults.createdAt,
          })
          .from(gameValidationResults)
          .where(inArray(gameValidationResults.candidateId, candIds))
          .orderBy(desc(gameValidationResults.createdAt))
          .all()
      : [];
  const valByCand = new Map<string, (typeof latestVals)[number]>();
  for (const v of latestVals) {
    if (!valByCand.has(v.candidateId)) valByCand.set(v.candidateId, v);
  }

  const classicDef = classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE);

  return {
    classicIssue: {
      gameId: classicDef.game_id,
      title: CLASSIC_CROSSWORD_PUZZLE.title,
      rows: CLASSIC_CROSSWORD_PUZZLE.rows,
      cols: CLASSIC_CROSSWORD_PUZZLE.cols,
      wordCount: CLASSIC_CROSSWORD_PUZZLE.words.length,
      language: "ru" as const,
      difficulty: 3 as const,
      provenanceStatus: "needs_sources" as const,
    },
    counts: {
      totalCandidates: candidates.length,
      approved: candidates.filter((c) => c.editorialStatus === "approved").length,
      needsRevision: candidates.filter((c) => c.editorialStatus === "needs_revision").length,
      rejected: candidates.filter((c) => c.editorialStatus === "rejected").length,
      published: pubs.filter((p) => p.status === "published").length,
    },
    candidates: candidates.map((c) => {
      const prov = parseJsonSafe<Record<string, unknown>>(c.provenanceJson, {});
      const val = valByCand.get(c.candidateId) ?? null;
      const pub = pubByCand.get(c.candidateId) ?? null;
      const sourceList = Array.isArray(prov.sources) ? prov.sources : [];
      const sourceIds = Array.isArray(prov.source_ids) ? prov.source_ids : [];
      return {
        candidateId: c.candidateId,
        runId: c.runId,
        gameId: c.gameId,
        version: c.version,
        title: c.title,
        qualityScore: c.qualityScore,
        editorialStatus: c.editorialStatus,
        validationStatus: val?.status ?? "pending",
        publicationStatus: pub?.status ?? "draft",
        publicationId: pub?.publicationId ?? null,
        sourceCount: Math.max(sourceList.length, sourceIds.length),
        historicalVerificationStatus:
          prov.human_verified_at
            ? "verified_by_human"
            : sourceList.length > 0 || sourceIds.length > 0
              ? "source_linked"
              : "unverified",
        reviewedBy: c.reviewedBy,
        reviewedAt: c.reviewedAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
    }),
  };
}

export async function getCrosswordStudioCandidate(
  candidateId: string,
  options?: { actor?: string; actorUserId?: string | null; includeAnswerKey?: boolean }
) {
  const row = await db
    .select()
    .from(gameGenerationCandidates)
    .where(
      and(
        eq(gameGenerationCandidates.candidateId, candidateId),
        eq(gameGenerationCandidates.format, "crossword")
      )
    )
    .get();
  if (!row) return null;

  const content = parseJsonSafe<CrosswordPublicContent>(row.contentJson, {
    rows: 13,
    cols: 13,
    slots: [],
  });
  const answerKey = parseJsonSafe<CrosswordAnswerKey>(row.answerKeyJson, { words: {} });
  const provenance = parseJsonSafe<Record<string, unknown>>(row.provenanceJson, {});
  const run = await db
    .select({
      runId: gameGenerationRuns.runId,
      generatorId: gameGenerationRuns.generatorId,
      theme: gameGenerationRuns.theme,
      language: gameGenerationRuns.language,
      difficulty: gameGenerationRuns.difficulty,
      runtime: gameGenerationRuns.runtime,
      seed: gameGenerationRuns.seed,
    })
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, row.runId))
    .get();

  const sources: CrosswordSourceRef[] = Array.isArray(provenance.sources)
    ? (provenance.sources as CrosswordSourceRef[])
    : Array.isArray(provenance.source_ids)
      ? (provenance.source_ids as string[]).map((id) => ({
          id,
          citation: `Source reference ${id}`,
        }))
      : [];

  const words: CrosswordWordInput[] = content.slots.map((slot) => {
    const entry = answerKey.words[slot.id];
    return {
      id: slot.id,
      number: slot.number,
      dir: slot.dir,
      row: slot.row,
      col: slot.col,
      answer: options?.includeAnswerKey ? (entry?.answer ?? "") : "●".repeat(slot.length),
      clue: slot.clue,
      fact: options?.includeAnswerKey ? (entry?.fact ?? "") : "",
    };
  });

  const payload: CrosswordStudioPayload = {
    gameId: row.gameId,
    title: row.title,
    theme: run?.theme ?? "jewish_history",
    language: (run?.language as SupportedLanguage) ?? "ru",
    difficulty: (run?.difficulty ?? 3) as 1 | 2 | 3 | 4 | 5,
    rows: content.rows,
    cols: content.cols,
    words,
    sources,
    notes: typeof provenance.notes === "string" ? provenance.notes : undefined,
    aiConfidence: typeof provenance.ai_confidence === "number" ? provenance.ai_confidence : null,
  };

  // Run checks against the real answer key server-side even when masking answers
  const realPayload: CrosswordStudioPayload = {
    ...payload,
    words: content.slots.map((slot) => {
      const entry = answerKey.words[slot.id];
      return {
        id: slot.id,
        number: slot.number,
        dir: slot.dir,
        row: slot.row,
        col: slot.col,
        answer: entry?.answer ?? "",
        clue: slot.clue,
        fact: entry?.fact ?? "",
      };
    }),
  };

  const validation = runCrosswordStudioChecks(realPayload, {
    existingAnswerPool: getClassicWordPool(),
    humanVerifiedAt:
      typeof provenance.human_verified_at === "string" ? provenance.human_verified_at : null,
  });

  const versions = await db
    .select({
      candidateId: gameGenerationCandidates.candidateId,
      version: gameGenerationCandidates.version,
      title: gameGenerationCandidates.title,
      qualityScore: gameGenerationCandidates.qualityScore,
      editorialStatus: gameGenerationCandidates.editorialStatus,
      createdAt: gameGenerationCandidates.createdAt,
    })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.gameId, row.gameId))
    .orderBy(desc(gameGenerationCandidates.version))
    .all();

  const validations = await db
    .select()
    .from(gameValidationResults)
    .where(eq(gameValidationResults.candidateId, candidateId))
    .orderBy(desc(gameValidationResults.createdAt))
    .limit(10)
    .all();

  const publications = await db
    .select()
    .from(gamePublications)
    .where(eq(gamePublications.candidateId, candidateId))
    .orderBy(desc(gamePublications.publishedAt))
    .all();

  if (options?.includeAnswerKey && options.actor) {
    await writeAuditLog({
      actor: options.actor,
      actorUserId: options.actorUserId ?? null,
      action: "crossword_studio_open_draft",
      entityType: "game_candidate",
      entityId: candidateId,
      summary: `Opened crossword draft ${row.gameId} v${row.version} in Crossword Studio`,
    });
  }

  return {
    candidateId: row.candidateId,
    runId: row.runId,
    gameId: row.gameId,
    version: row.version,
    editorialStatus: row.editorialStatus,
    reviewNote: row.reviewNote,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    runtime: run?.runtime ?? "static_adapter",
    seed: run?.seed ?? null,
    payload,
    validation: {
      ...validation,
      // Never expose real letters via gridPreview when includeAnswerKey is false
      gridPreview: options?.includeAnswerKey ? validation.gridPreview : [],
      intersectionCells: options?.includeAnswerKey
        ? validation.intersectionCells
        : validation.intersectionCells.map((c) => ({ row: c.row, col: c.col, letter: "●" })),
      conflictCells: options?.includeAnswerKey
        ? validation.conflictCells
        : validation.conflictCells.map((c) => ({ row: c.row, col: c.col, letters: ["!"] })),
    },
    versions,
    validationHistory: validations.map((v) => ({
      validationId: v.validationId,
      validatorName: v.validatorName,
      status: v.status,
      score: v.score,
      blockingErrors: parseJsonSafe<string[]>(v.blockingErrorsJson, []),
      warnings: parseJsonSafe<string[]>(v.warningsJson, []),
      createdAt: v.createdAt,
    })),
    publications,
  };
}

export async function saveCrosswordDraft(
  input: CrosswordStudioPayload,
  actor: string,
  actorUserId?: string | null
) {
  await ensureGeneratorRegistrySeeded();

  const gameId =
    input.gameId && input.gameId.trim().length > 0
      ? input.gameId.trim().slice(0, 64)
      : `JHQ-CW-ST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  const maxRow = await db
    .select({ maxVer: sql<number>`COALESCE(MAX(${gameGenerationCandidates.version}), 0)` })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.gameId, gameId))
    .get();
  const nextVersion = Number(maxRow?.maxVer ?? 0) + 1;

  const { content, answerKey } = normalizeWordsToGameStructs(
    Math.floor(input.rows),
    Math.floor(input.cols),
    input.words
  );
  const report = runCrosswordStudioChecks(input, {
    existingAnswerPool: getClassicWordPool(),
  });

  const ts = nowIso();
  const runId = `RUN-CW-${crypto.randomUUID().slice(0, 12)}`;
  const candidateId = `CND-CW-${crypto.randomUUID().slice(0, 12)}`;
  const validationId = `VAL-CW-${crypto.randomUUID().slice(0, 12)}`;
  const seedStr = `manual-${Date.now()}`;
  const validStatus: "passed" | "failed" | "warning" = report.blockingPassed
    ? report.warnings.length > 0
      ? "warning"
      : "passed"
    : "failed";

  // Note: repository transitionCandidateStatus requires validation status === 'passed' for approve;
  // persist 'passed' when all blocking checks pass and store advisory warnings inside warnings_json.
  const persistedValStatus: "passed" | "failed" = report.blockingPassed ? "passed" : "failed";
  void validStatus;

  const provenance = {
    source_ids: input.sources.map((s) => s.id),
    sources: input.sources,
    notes: input.notes ?? "Created/edited in Crossword Studio.",
    ai_confidence:
      typeof input.aiConfidence === "number" ? Math.max(0, Math.min(1, input.aiConfidence)) : null,
    author_actor: actor,
    author_user_id: actorUserId ?? null,
    human_verified_at: null, // NEVER set automatically — reset on every new version!
    human_verified_by: null,
    human_verified_by_user_id: null,
    historical_verification_status: report.historicalVerificationStatus,
  };

  const statements: AtomicSqlStatement[] = [
    {
      sql: `INSERT INTO game_generation_runs (
              run_id, requested_by, format, theme, language, difficulty, requested_count,
              status, generator_id, generator_version, runtime, seed, input_snapshot_json,
              started_at, finished_at
            ) VALUES (?, ?, 'crossword', ?, ?, ?, 1, 'completed', 'crossword_static_adapter', '1.0.0', 'static_adapter', ?, ?, ?, ?)`,
      params: [
        runId,
        actor,
        input.theme ?? "jewish_history",
        input.language,
        input.difficulty,
        seedStr,
        JSON.stringify({ mode: "manual_studio", wordCount: input.words.length, rows: input.rows, cols: input.cols }),
        ts,
        ts,
      ],
    },
    {
      sql: `INSERT INTO game_generation_candidates (
              candidate_id, run_id, game_id, version, format, title,
              content_json, answer_key_json, provenance_json,
              quality_score, editorial_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 'crossword', ?, ?, ?, ?, ?, 'generated', ?, ?)`,
      params: [
        candidateId,
        runId,
        gameId,
        nextVersion,
        input.title.trim(),
        JSON.stringify(content),
        JSON.stringify(answerKey),
        JSON.stringify(provenance),
        report.score,
        ts,
        ts,
      ],
    },
    {
      sql: `INSERT INTO game_validation_results (
              validation_id, candidate_id, validator_name, validator_version,
              status, score, results_json, blocking_errors_json, warnings_json, created_at
            ) VALUES (?, ?, 'crossword_studio_10check', '1.0.0', ?, ?, ?, ?, ?, ?)`,
      params: [
        validationId,
        candidateId,
        persistedValStatus,
        report.score,
        JSON.stringify(report.checks),
        JSON.stringify(report.blockingErrors),
        JSON.stringify(report.warnings),
        ts,
      ],
    },
    buildAuditSql(
      actor,
      actorUserId,
      nextVersion === 1 ? "crossword_studio_create" : "crossword_studio_new_version",
      "game_candidate",
      candidateId,
      `Saved ${gameId} v${nextVersion} (${report.blockingPassed ? "blocking passed" : `${report.blockingErrors.length} blocking errors`})`,
      { gameId, version: nextVersion, score: report.score },
      ts
    ),
  ];

  await runAtomicSqlBatch(statements);

  return {
    candidateId,
    runId,
    gameId,
    version: nextVersion,
    editorialStatus: "generated",
    validation: report,
  };
}

export async function generateCrosswordDraft(
  options: {
    seed?: number;
    size?: number;
    targetWords?: number;
    title?: string;
    theme?: string;
    language?: SupportedLanguage;
    difficulty?: 1 | 2 | 3 | 4 | 5;
    useAiClueAssist?: boolean;
    explicitApprovePaid?: boolean;
  },
  actor: string,
  actorUserId?: string | null
) {
  await ensureGeneratorRegistrySeeded();

  let aiGateNotice: string | null = null;
  if (options.useAiClueAssist) {
    try {
      const route = await resolveGeneratorAiRoute("crossword_csp", {
        useModel: true,
        explicitApprovePaid: Boolean(options.explicitApprovePaid),
      });
      if (!route.decision.allowed) {
        aiGateNotice = `AI clue assist blocked by runtime policy (${route.decision.reason}); fell back to deterministic CSP/verified lexicon.`;
      } else {
        aiGateNotice = `AI clue assist resolved (${route.decision.selectedRuntime}); deterministic CSP grid remains authoritative and unverified until human review.`;
      }
    } catch {
      aiGateNotice =
        "AI clue assist unavailable; used deterministic local CSP generator with curated sources.";
    }
  }

  const seed = Number.isInteger(options.seed) ? Math.abs(options.seed!) : Math.floor(Date.now() % 1000000);
  const size = Math.max(9, Math.min(17, Math.floor(options.size ?? 13)));
  const targetWords = Math.max(3, Math.min(12, Math.floor(options.targetWords ?? 7)));
  const difficulty = (options.difficulty ?? 3) as 1 | 2 | 3 | 4 | 5;
  const language = options.language ?? "ru";

  const generated = generateCrosswordGame({
    seed,
    size,
    targetWords,
    title: options.title,
    theme: options.theme,
    difficulty,
  });

  const sources: CrosswordSourceRef[] = (generated.provenance.provenance_refs ?? []).map((r) => ({
    id: r.id,
    citation: r.source_citation,
    entityType: r.entity_type,
  }));

  const words: CrosswordWordInput[] = generated.content.slots.map((slot) => {
    const entry = generated.answer_key.words[slot.id];
    return {
      id: slot.id,
      number: slot.number,
      dir: slot.dir,
      row: slot.row,
      col: slot.col,
      answer: entry.answer,
      clue: slot.clue,
      fact: entry.fact,
    };
  });

  const saved = await saveCrosswordDraft(
    {
      gameId: `JHQ-CW-GEN-${seed}`,
      title: generated.title,
      description: generated.description,
      theme: generated.theme,
      language,
      difficulty,
      rows: generated.content.rows,
      cols: generated.content.cols,
      words,
      sources,
      notes: aiGateNotice ?? "Deterministic CSP/MRV crossword generated in Crossword Studio.",
      aiConfidence: null,
    },
    actor,
    actorUserId
  );

  return {
    ...saved,
    seed,
    runtime: "local_cpu" as const,
    aiGateNotice,
  };
}

export async function revalidateCrosswordCandidate(
  candidateId: string,
  actor: string,
  actorUserId?: string | null
) {
  const row = await db
    .select()
    .from(gameGenerationCandidates)
    .where(
      and(
        eq(gameGenerationCandidates.candidateId, candidateId),
        eq(gameGenerationCandidates.format, "crossword")
      )
    )
    .get();
  if (!row) throw new Error("CANDIDATE_NOT_FOUND");

  const detail = await getCrosswordStudioCandidate(candidateId, { includeAnswerKey: true });
  if (!detail) throw new Error("CANDIDATE_NOT_FOUND");

  const ts = nowIso();
  const validationId = `VAL-CW-${crypto.randomUUID().slice(0, 12)}`;
  const persistedStatus: "passed" | "failed" = detail.validation.blockingPassed ? "passed" : "failed";
  const demote = row.editorialStatus === "approved" && !detail.validation.blockingPassed;
  const nextStatus = demote ? "needs_revision" : row.editorialStatus;

  await runAtomicSqlBatch([
    {
      sql: `INSERT INTO game_validation_results (
              validation_id, candidate_id, validator_name, validator_version,
              status, score, results_json, blocking_errors_json, warnings_json, created_at
            ) VALUES (?, ?, 'crossword_studio_10check', '1.0.0', ?, ?, ?, ?, ?, ?)`,
      params: [
        validationId,
        candidateId,
        persistedStatus,
        detail.validation.score,
        JSON.stringify(detail.validation.checks),
        JSON.stringify(detail.validation.blockingErrors),
        JSON.stringify(detail.validation.warnings),
        ts,
      ],
    },
    {
      sql: `UPDATE game_generation_candidates
            SET quality_score = ?, editorial_status = ?, updated_at = ?
            WHERE candidate_id = ?`,
      params: [detail.validation.score, nextStatus, ts, candidateId],
    },
    buildAuditSql(
      actor,
      actorUserId,
      "crossword_studio_revalidate",
      "game_candidate",
      candidateId,
      `Revalidated crossword ${row.gameId} v${row.version}: ${persistedStatus} (score=${detail.validation.score})`,
      { demoted: demote, blockingErrors: detail.validation.blockingErrors.length },
      ts
    ),
  ]);

  return {
    candidateId,
    editorialStatus: nextStatus,
    demoted: demote,
    validation: detail.validation,
  };
}

export async function compareCrosswordVersions(candidateIdA: string, candidateIdB: string) {
  const [a, b] = await Promise.all([
    getCrosswordStudioCandidate(candidateIdA, { includeAnswerKey: true }),
    getCrosswordStudioCandidate(candidateIdB, { includeAnswerKey: true }),
  ]);
  if (!a || !b) throw new Error("CANDIDATE_NOT_FOUND");

  const mapA = new Map(a.payload.words.map((w) => [w.id ?? `${w.dir}${w.number}`, w]));
  const mapB = new Map(b.payload.words.map((w) => [w.id ?? `${w.dir}${w.number}`, w]));

  const added: string[] = [];
  const removed: string[] = [];
  const changed: Array<{
    slotId: string;
    changes: string[];
  }> = [];

  for (const [id, wb] of mapB.entries()) {
    const wa = mapA.get(id);
    if (!wa) {
      added.push(`${id}: ${wb.answer}`);
      continue;
    }
    const diffs: string[] = [];
    if (normalizeCrosswordWord(wa.answer) !== normalizeCrosswordWord(wb.answer)) {
      diffs.push(`answer: ${wa.answer} → ${wb.answer}`);
    }
    if (wa.clue.trim() !== wb.clue.trim()) diffs.push("clue changed");
    if (wa.row !== wb.row || wa.col !== wb.col || wa.dir !== wb.dir) {
      diffs.push(`pos: (${wa.row},${wa.col},${wa.dir}) → (${wb.row},${wb.col},${wb.dir})`);
    }
    if ((wa.fact ?? "").trim() !== (wb.fact ?? "").trim()) diffs.push("fact changed");
    if (diffs.length > 0) changed.push({ slotId: id, changes: diffs });
  }
  for (const [id, wa] of mapA.entries()) {
    if (!mapB.has(id)) removed.push(`${id}: ${wa.answer}`);
  }

  return {
    left: {
      candidateId: a.candidateId,
      gameId: a.gameId,
      version: a.version,
      title: a.payload.title,
      rows: a.payload.rows,
      cols: a.payload.cols,
      difficulty: a.payload.difficulty,
      score: a.validation.score,
      sourceCount: a.payload.sources.length,
    },
    right: {
      candidateId: b.candidateId,
      gameId: b.gameId,
      version: b.version,
      title: b.payload.title,
      rows: b.payload.rows,
      cols: b.payload.cols,
      difficulty: b.payload.difficulty,
      score: b.validation.score,
      sourceCount: b.payload.sources.length,
    },
    summary: {
      titleChanged: a.payload.title !== b.payload.title,
      dimensionsChanged: a.payload.rows !== b.payload.rows || a.payload.cols !== b.payload.cols,
      difficultyChanged: a.payload.difficulty !== b.payload.difficulty,
      sourceCountDelta: b.payload.sources.length - a.payload.sources.length,
      added,
      removed,
      changed,
    },
  };
}

export async function reviewCrosswordCandidate(
  candidateId: string,
  action: "approve" | "reject" | "revise" | "verify_history" | "publish",
  actor: string,
  note?: string,
  actorUserId?: string | null
) {
  const cand = await db
    .select()
    .from(gameGenerationCandidates)
    .where(
      and(
        eq(gameGenerationCandidates.candidateId, candidateId),
        eq(gameGenerationCandidates.format, "crossword")
      )
    )
    .get();
  if (!cand) throw new Error("CANDIDATE_NOT_FOUND");

  const run = await db
    .select({ requestedBy: gameGenerationRuns.requestedBy })
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, cand.runId))
    .get();

  const provenance = parseJsonSafe<Record<string, unknown>>(cand.provenanceJson, {});
  const authorUserId =
    typeof provenance.author_user_id === "string" ? provenance.author_user_id : null;
  const authorActor =
    typeof provenance.author_actor === "string"
      ? provenance.author_actor
      : (run?.requestedBy ?? null);

  const isAuthor =
    (Boolean(actorUserId) && Boolean(authorUserId) && actorUserId === authorUserId) ||
    (actor.length > 0 && authorActor !== null && actor.toLowerCase() === authorActor.toLowerCase());

  if (action === "verify_history") {
    if (isAuthor) {
      throw new Error("SELF_VERIFICATION_FORBIDDEN");
    }
    const sources: CrosswordSourceRef[] = Array.isArray(provenance.sources)
      ? (provenance.sources as CrosswordSourceRef[])
      : [];
    const validSources = sources.filter((s) => isValidHistoricalCitation(s));
    if (validSources.length === 0) {
      throw new Error("VALID_SOURCES_REQUIRED");
    }
    const ts = nowIso();
    const updatedProv = {
      ...provenance,
      human_verified_at: ts,
      human_verified_by: actor,
      human_verified_by_user_id: actorUserId ?? null,
      historical_verification_status: "verified_by_human",
      historical_verification_note: (note ?? "").trim().slice(0, 500) || null,
    };
    await db
      .update(gameGenerationCandidates)
      .set({ provenanceJson: JSON.stringify(updatedProv), updatedAt: ts })
      .where(eq(gameGenerationCandidates.candidateId, candidateId))
      .run();

    await writeAuditLog({
      actor,
      actorUserId: actorUserId ?? null,
      action: "crossword_studio_verify_history",
      entityType: "game_candidate",
      entityId: candidateId,
      summary: `Fact-checker verified historical sources (${validSources.length}) on crossword ${candidateId} (publication unchanged)`,
    });
    return {
      candidateId,
      historicalVerificationStatus: "verified_by_human" as const,
      humanVerifiedAt: ts,
      humanVerifiedBy: actor,
    };
  }

  if (action === "approve" && isAuthor) {
    throw new Error("SELF_APPROVAL_FORBIDDEN");
  }

  if (action === "publish") {
    const humanVerifiedAt =
      typeof provenance.human_verified_at === "string" ? provenance.human_verified_at : null;
    if (!humanVerifiedAt) {
      throw new Error("HUMAN_VERIFICATION_REQUIRED");
    }
    const verifierUserId =
      typeof provenance.human_verified_by_user_id === "string"
        ? provenance.human_verified_by_user_id
        : null;
    if (verifierUserId && authorUserId && verifierUserId === authorUserId) {
      throw new Error("SELF_VERIFICATION_FORBIDDEN");
    }
    const sources: CrosswordSourceRef[] = Array.isArray(provenance.sources)
      ? (provenance.sources as CrosswordSourceRef[])
      : [];
    if (!sources.some((s) => isValidHistoricalCitation(s))) {
      throw new Error("VALID_SOURCES_REQUIRED");
    }

    const res = await publishCandidate(candidateId, actor);
    await writeAuditLog({
      actor,
      actorUserId: actorUserId ?? null,
      action: "crossword_studio_publish",
      entityType: "game_candidate",
      entityId: candidateId,
      summary: `Published crossword candidate ${candidateId} (verified at ${humanVerifiedAt})`,
    });
    return res;
  }

  const res = await transitionCandidateStatus(candidateId, action, actor, note);
  await writeAuditLog({
    actor,
    actorUserId: actorUserId ?? null,
    action: `crossword_studio_${action}`,
    entityType: "game_candidate",
    entityId: candidateId,
    summary: `Crossword candidate ${candidateId} -> ${action}${note ? `: ${note.slice(0, 120)}` : ""}`,
  });
  return res;
}
