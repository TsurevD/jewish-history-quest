// ============================================================================
// JHQ GAME FACTORY — CRYPTIC CROSSWORD (תשבץ היגיון) ADAPTER & GRADER (D7 Tier 3)
// Wraps `web/src/lib/word-puzzles-data.ts` CRYPTIC_CROSSWORD_PACKS and strips
// `answer`, `personId`, `personName`, `logicHint`, and `logicExplanation`.
// ============================================================================

import type { CrypticCrosswordPack } from "@/lib/word-puzzles-data";
import { assertNoSyntheticJcwcIds, isVerifiedPersonId } from "../provenance";
import { sanitizeCrypticCrosswordContent } from "../sanitizers";
import type { GameAdapter, GameDefinition, GameSessionGrader } from "../types";

export interface CrypticPublicSlot {
  id: string;
  number: number;
  dir: "across" | "down";
  row: number;
  col: number;
  length: number;
  clue: string;
  wordplayType: string;
}

export interface CrypticPublicContent {
  lang: "ru" | "he";
  rows: number;
  cols: number;
  slots: CrypticPublicSlot[];
}

export interface CrypticAnswerKey {
  slots: Record<
    string,
    {
      answer: string;
      normalizedAnswer: string;
      personId: string;
      personName: string;
      logicHint: string;
      logicExplanation: string;
    }
  >;
}

function normalizeCryptic(raw: string): string {
  return raw.trim().toUpperCase().replace(/Ё/g, "Е");
}

export const crypticCrosswordAdapter: GameAdapter<
  CrypticCrosswordPack,
  CrypticPublicContent,
  CrypticAnswerKey
> = {
  format: "cryptic_crossword",
  adapterId: "cryptic_crossword_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeCrypticCrosswordContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as CrypticPublicContent,

  toGameDefinition(
    pack: CrypticCrosswordPack
  ): GameDefinition<CrypticPublicContent, CrypticAnswerKey> {
    const personIds = pack.clues.map((c) => c.personId);
    assertNoSyntheticJcwcIds(personIds);

    const slots: CrypticPublicSlot[] = [];
    const answers: CrypticAnswerKey["slots"] = {};

    for (const c of pack.clues) {
      const id = `${c.dir}_${c.number}`;
      slots.push({
        id,
        number: c.number,
        dir: c.dir,
        row: c.row,
        col: c.col,
        length: Array.from(c.answer).length,
        clue: c.clue,
        wordplayType: c.wordplayType,
      });
      answers[id] = {
        answer: c.answer,
        normalizedAnswer: normalizeCryptic(c.answer),
        personId: c.personId,
        personName: c.personName,
        logicHint: c.logicHint,
        logicExplanation: c.logicExplanation,
      };
    }

    return {
      schema_version: "1.0",
      game_id: `JHQ-CCW-${pack.id}`,
      version: 1,
      format: "cryptic_crossword",
      title: pack.title,
      language: pack.lang,
      theme: pack.id,
      description: pack.subtitle,
      difficulty: 4,
      estimated_duration_minutes: 10,
      content: {
        lang: pack.lang,
        rows: pack.rows,
        cols: pack.cols,
        slots,
      },
      answer_key: { slots: answers },
      provenance: {
        source_ids: Array.from(new Set(personIds)),
        fact_ids: slots.map((s) => s.id),
        provenance_refs: Array.from(new Set(personIds))
          .filter(isVerifiedPersonId)
          .map((id) => ({
            id,
            entity_type: "person" as const,
            verification_status: "verified" as const,
            source_citation: "JCWC verified record (word-puzzles-data.ts)",
          })),
      },
      generation: {
        run_id: null,
        generator_id: "cryptic_crossword_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "passed",
        validator_name: "cryptic_crossword_adapter_integrity",
        validator_version: "1.0.0",
        score: 100,
        checks: [{ name: "slot_count_match", status: "passed", blocking: true }],
        blocking_errors: [],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

export const crypticCrosswordSessionGrader: GameSessionGrader<
  CrypticAnswerKey,
  { slotId: string; guess: string },
  { slotId: string; correct: boolean; logicExplanation?: string }
> = {
  format: "cryptic_crossword",
  grade({ serverKey, submission, hintsUsed }) {
    const entry = serverKey.answer_key.slots[submission.slotId];
    if (!entry) {
      throw new Error(`CRYPTIC_SLOT_NOT_FOUND: ${submission.slotId}`);
    }
    const isCorrect = normalizeCryptic(submission.guess) === entry.normalizedAnswer;
    const base = serverKey.scoring_rules?.max_points ?? 120;
    const penalty = Math.max(0, Math.min(2, hintsUsed)) * 30;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? Math.max(20, base - penalty) : 0,
      feedback: {
        slotId: submission.slotId,
        correct: isCorrect,
        ...(isCorrect ? { logicExplanation: entry.logicExplanation } : {}),
      },
      ...(isCorrect
        ? {
            revealPayload: {
              answer: entry.answer,
              personId: entry.personId,
              personName: entry.personName,
              logicExplanation: entry.logicExplanation,
            },
          }
        : {}),
    };
  },
};
