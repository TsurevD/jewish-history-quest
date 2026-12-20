// ============================================================================
// JHQ GAME FACTORY — CLASSIC CROSSWORD STATIC ADAPTER (PR 1A)
// Wraps existing web/src/lib/crossword-data.ts into GameDefinition without
// modifying existing crossword behavior or exposing answers to clients.
// ============================================================================

import type { CrosswordDirection, CrosswordPuzzle } from "@/lib/crossword-data";
import { sanitizeCrosswordContent } from "../sanitizers";
import type {
  GameAdapter,
  GameDefinition,
  GameSessionGrader,
  ServerAnswerKey,
} from "../types";

export interface CrosswordPublicSlot {
  id: string;
  number: number;
  dir: CrosswordDirection;
  row: number;
  col: number;
  length: number;
  clue: string;
}

export interface CrosswordPublicContent {
  rows: number;
  cols: number;
  slots: CrosswordPublicSlot[];
}

export interface CrosswordAnswerEntry {
  answer: string;
  normalizedAnswer?: string;
  fact: string;
  row: number;
  col: number;
  dir: CrosswordDirection;
}

export interface CrosswordAnswerKey {
  words: Record<string, CrosswordAnswerEntry>;
}

export function normalizeCrosswordWord(raw: string): string {
  return raw.trim().toUpperCase().replace(/Ё/g, "Е");
}

export const classicCrosswordAdapter: GameAdapter<
  CrosswordPuzzle,
  CrosswordPublicContent,
  CrosswordAnswerKey
> = {
  format: "crossword",
  adapterId: "crossword_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeCrosswordContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as CrosswordPublicContent,

  toGameDefinition(
    puzzle: CrosswordPuzzle
  ): GameDefinition<CrosswordPublicContent, CrosswordAnswerKey> {
    const slots: CrosswordPublicSlot[] = [];
    const words: Record<string, CrosswordAnswerEntry> = {};

    for (const w of puzzle.words) {
      slots.push({
        id: w.id,
        number: w.number,
        dir: w.dir,
        row: w.row,
        col: w.col,
        length: Array.from(w.answer).length,
        clue: w.clue,
      });

      words[w.id] = {
        answer: w.answer,
        normalizedAnswer: normalizeCrosswordWord(w.answer),
        fact: w.fact,
        row: w.row,
        col: w.col,
        dir: w.dir,
      };
    }

    const slotCountOk = slots.length === puzzle.words.length;

    return {
      schema_version: "1.0",
      game_id: `JHQ-CW-${puzzle.id}`,
      version: 1,
      format: "crossword",
      title: puzzle.title,
      language: "ru",
      theme: "jewish_history_traditions",
      description: puzzle.subtitle,
      difficulty: 3,
      estimated_duration_minutes: 10,
      content: {
        rows: puzzle.rows,
        cols: puzzle.cols,
        slots,
      },
      answer_key: {
        words,
      },
      provenance: {
        source_ids: [],
        fact_ids: [],
        notes:
          "Adapted from static web/src/lib/crossword-data.ts; requires JCWC/cultural provenance links in Phase 3.",
      },
      generation: {
        run_id: null,
        generator_id: "crossword_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "pending",
        validator_name: "crossword_adapter_integrity",
        validator_version: "1.0.0",
        score: slotCountOk ? 100 : 0,
        checks: [
          {
            name: "slot_count_match",
            status: slotCountOk ? "passed" : "failed",
            blocking: true,
          },
        ],
        blocking_errors: slotCountOk ? [] : ["slot_count_mismatch"],
        warnings: [],
      },
      // Legacy static puzzle already live at /crossword (generated candidates always start as "draft").
      publication: {
        status: "published",
      },
    };
  },
};

export interface CrosswordSubmission {
  slotId: string;
  guess: string;
}

export interface CrosswordFeedback {
  slotId: string;
  correct: boolean;
  fact?: string;
}

/**
 * Pure server-side grader skeleton ready for PR 1B / Phase 3 session runtime.
 */
export const crosswordSessionGrader: GameSessionGrader<
  CrosswordAnswerKey,
  CrosswordSubmission,
  CrosswordFeedback
> = {
  format: "crossword",
  grade(params: {
    serverKey: ServerAnswerKey<CrosswordAnswerKey>;
    submission: CrosswordSubmission;
    hintsUsed: number;
    timeMs: number;
  }) {
    const entry = params.serverKey.answer_key.words[params.submission.slotId];
    if (!entry) {
      throw new Error(`CROSSWORD_SLOT_NOT_FOUND: ${params.submission.slotId}`);
    }
    const expected = entry.normalizedAnswer ?? normalizeCrosswordWord(entry.answer);
    const actual = normalizeCrosswordWord(params.submission.guess);
    const isCorrect = actual === expected;
    const basePoints = params.serverKey.scoring_rules?.max_points ?? 100;
    const penalty = Math.max(0, Math.min(3, params.hintsUsed)) * 20;
    const pointsAwarded = isCorrect ? Math.max(10, basePoints - penalty) : 0;

    return {
      isCorrect,
      pointsAwarded,
      feedback: {
        slotId: params.submission.slotId,
        correct: isCorrect,
        ...(isCorrect ? { fact: entry.fact } : {}),
      },
      ...(isCorrect ? { revealPayload: { answer: entry.answer, fact: entry.fact } } : {}),
    };
  },
};
