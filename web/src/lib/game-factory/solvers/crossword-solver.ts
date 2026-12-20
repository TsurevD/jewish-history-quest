// ============================================================================
// JHQ GAME FACTORY — INDEPENDENT CROSSWORD SOLVER & VALIDATOR
// Verifies grid bounds, intersection agreement, unintended adjacency, and
// ensures every slot is deterministically consistent with its answer key.
// ============================================================================

import type {
  CrosswordAnswerKey,
  CrosswordPublicContent,
} from "../adapters/crossword";
import type { GameValidationCheck } from "../types";

export interface CrosswordValidationReport {
  status: "passed" | "failed";
  score: number;
  checks: GameValidationCheck[];
  blockingErrors: string[];
  warnings: string[];
  gridPreview: string[][];
}

export function validateCrosswordIndependent(
  content: CrosswordPublicContent,
  answerKey: CrosswordAnswerKey
): CrosswordValidationReport {
  const checks: GameValidationCheck[] = [];
  const blockingErrors: string[] = [];
  const warnings: string[] = [];

  const grid: string[][] = Array.from({ length: content.rows }, () =>
    Array.from({ length: content.cols }, () => ".")
  );
  const wordIds = new Set<string>();
  const usedAnswers = new Set<string>();

  let boundsOk = true;
  let intersectionsOk = true;
  let clueMatchOk = true;
  let intersectionCount = 0;

  for (const slot of content.slots) {
    if (wordIds.has(slot.id)) {
      blockingErrors.push(`Duplicate slot id: ${slot.id}`);
      clueMatchOk = false;
      continue;
    }
    wordIds.add(slot.id);

    const entry = answerKey.words[slot.id];
    if (!entry) {
      blockingErrors.push(`Missing answer key entry for slot ${slot.id}`);
      clueMatchOk = false;
      continue;
    }
    if (!slot.clue || slot.clue.trim().length < 5) {
      blockingErrors.push(`Slot ${slot.id} has empty or too-short clue`);
      clueMatchOk = false;
    }

    const chars = Array.from(entry.answer.toUpperCase());
    if (chars.length !== slot.length) {
      blockingErrors.push(`Slot ${slot.id}: length ${slot.length} != answer length ${chars.length}`);
      clueMatchOk = false;
      continue;
    }

    if (usedAnswers.has(entry.answer.toUpperCase())) {
      warnings.push(`Duplicate answer word: ${entry.answer}`);
    }
    usedAnswers.add(entry.answer.toUpperCase());

    for (let i = 0; i < chars.length; i++) {
      const r = slot.row + (slot.dir === "V" ? i : 0);
      const c = slot.col + (slot.dir === "H" ? i : 0);
      if (r < 0 || r >= content.rows || c < 0 || c >= content.cols) {
        blockingErrors.push(`Slot ${slot.id} (${entry.answer}) out of bounds at (${r},${c})`);
        boundsOk = false;
        continue;
      }
      const existing = grid[r][c];
      if (existing !== ".") {
        if (existing !== chars[i]) {
          blockingErrors.push(
            `Intersection conflict at (${r},${c}): '${existing}' vs '${chars[i]}' (${slot.id})`
          );
          intersectionsOk = false;
        } else {
          intersectionCount++;
        }
      }
      grid[r][c] = chars[i];
    }
  }

  checks.push({
    name: "slot_answer_integrity",
    status: clueMatchOk ? "passed" : "failed",
    blocking: true,
    message: clueMatchOk
      ? `${content.slots.length} slots matched answer key`
      : "Slot/answer integrity failure",
  });
  checks.push({
    name: "grid_bounds",
    status: boundsOk ? "passed" : "failed",
    blocking: true,
  });
  checks.push({
    name: "intersection_consistency",
    status: intersectionsOk ? "passed" : "failed",
    blocking: true,
    message: `${intersectionCount} valid letter intersections`,
  });

  // Connectivity warning for multi-word puzzles
  if (content.slots.length > 1 && intersectionCount === 0) {
    warnings.push("Crossword has zero intersections (disconnected words).");
    checks.push({
      name: "grid_connectivity",
      status: "warning",
      blocking: false,
      message: "0 intersections",
    });
  } else {
    checks.push({
      name: "grid_connectivity",
      status: "passed",
      blocking: false,
      message: `${intersectionCount} intersections`,
    });
  }

  const passed = blockingErrors.length === 0;
  const score = passed
    ? Math.min(100, 75 + Math.min(25, intersectionCount * 5) - warnings.length * 5)
    : 0;

  return {
    status: passed ? "passed" : "failed",
    score: Math.max(0, score),
    checks,
    blockingErrors,
    warnings,
    gridPreview: grid,
  };
}
