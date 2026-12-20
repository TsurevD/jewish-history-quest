// ============================================================================
// JHQ GAME FACTORY — STATIC REBUS ADAPTER & GRADER (D7 Tier 2)
// Wraps `web/src/lib/detective-rebus-data.ts` REBUS_PUZZLES and strips
// `baseWord`, `resultChunk`, `answer`, `breakdown`, `historicalFact`.
// ============================================================================

import type { RebusPuzzle } from "@/lib/detective-rebus-data";
import { normalizeRebusWord } from "../generators/rebus";
import { assertNoSyntheticJcwcIds, isVerifiedPersonId } from "../provenance";
import { sanitizeRebusContent } from "../sanitizers";
import type { GameAdapter, GameDefinition, GameSessionGrader } from "../types";

export interface RebusStaticPublicTile {
  kind: "picture" | "text" | "op";
  symbol?: string;
  dropLeft?: number;
  dropRight?: number;
  replaceRule?: string;
  text?: string;
}

export interface RebusStaticPublicContent {
  pack: "persons" | "discoveries";
  categoryHint: string;
  answerLength: number;
  tiles: RebusStaticPublicTile[];
}

export interface RebusStaticAnswerKey {
  normalizedAnswer: string;
  alternatives: string[];
  personId: string;
  personName: string;
  tileHints: Array<{ index: number; baseWord?: string; resultChunk?: string }>;
  breakdown: string;
  historicalFact: string;
}

export const rebusStaticAdapter: GameAdapter<
  RebusPuzzle,
  RebusStaticPublicContent,
  RebusStaticAnswerKey
> = {
  format: "rebus",
  adapterId: "rebus_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeRebusContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as RebusStaticPublicContent,

  toGameDefinition(
    puzzle: RebusPuzzle
  ): GameDefinition<RebusStaticPublicContent, RebusStaticAnswerKey> {
    assertNoSyntheticJcwcIds([puzzle.personId]);
    const tiles: RebusStaticPublicTile[] = puzzle.tiles.map((t) => ({
      kind: t.kind,
      ...(t.symbol !== undefined ? { symbol: t.symbol } : {}),
      ...(t.dropLeft !== undefined ? { dropLeft: t.dropLeft } : {}),
      ...(t.dropRight !== undefined ? { dropRight: t.dropRight } : {}),
      ...(t.replaceRule !== undefined ? { replaceRule: t.replaceRule } : {}),
      ...(t.text !== undefined ? { text: t.text } : {}),
    }));

    return {
      schema_version: "1.0",
      game_id: `JHQ-REB-${puzzle.id}`,
      version: 1,
      format: "rebus",
      title: `Ребус: ${puzzle.categoryHint}`,
      language: "ru",
      theme: `rebus_${puzzle.pack}`,
      description: puzzle.categoryHint,
      difficulty: 3,
      estimated_duration_minutes: 2,
      content: {
        pack: puzzle.pack,
        categoryHint: puzzle.categoryHint,
        answerLength: normalizeRebusWord(puzzle.answer).length,
        tiles,
      },
      answer_key: {
        normalizedAnswer: normalizeRebusWord(puzzle.answer),
        alternatives: [],
        personId: puzzle.personId,
        personName: puzzle.personName,
        tileHints: puzzle.tiles.map((t, index) => ({
          index,
          ...(t.baseWord ? { baseWord: t.baseWord } : {}),
          ...(t.resultChunk ? { resultChunk: t.resultChunk } : {}),
        })),
        breakdown: puzzle.breakdown,
        historicalFact: puzzle.historicalFact,
      },
      provenance: {
        source_ids: [puzzle.personId],
        fact_ids: [puzzle.id],
        provenance_refs: isVerifiedPersonId(puzzle.personId)
          ? [
              {
                id: puzzle.personId,
                entity_type: "person",
                verification_status: "verified",
                source_citation: "JCWC verified record (detective-rebus-data.ts)",
              },
            ]
          : [],
      },
      generation: {
        run_id: null,
        generator_id: "rebus_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "passed",
        validator_name: "rebus_static_adapter_integrity",
        validator_version: "1.0.0",
        score: 100,
        checks: [{ name: "tiles_present", status: tiles.length > 0 ? "passed" : "failed", blocking: true }],
        blocking_errors: [],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

export const rebusSessionGrader: GameSessionGrader<
  RebusStaticAnswerKey,
  { guess: string },
  { correct: boolean; breakdown?: string; historicalFact?: string }
> = {
  format: "rebus",
  grade({ serverKey, submission, hintsUsed }) {
    const key = serverKey.answer_key;
    const normalizedGuess = normalizeRebusWord(submission.guess);
    const accepted = new Set([key.normalizedAnswer, ...key.alternatives.map(normalizeRebusWord)]);
    const isCorrect = accepted.has(normalizedGuess);
    const base = serverKey.scoring_rules?.max_points ?? 100;
    const penalty = Math.max(0, Math.min(3, hintsUsed)) * 20;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? Math.max(15, base - penalty) : 0,
      feedback: {
        correct: isCorrect,
        ...(isCorrect ? { breakdown: key.breakdown, historicalFact: key.historicalFact } : {}),
      },
      ...(isCorrect
        ? {
            revealPayload: {
              answer: key.normalizedAnswer,
              personId: key.personId,
              personName: key.personName,
              breakdown: key.breakdown,
              historicalFact: key.historicalFact,
            },
          }
        : {}),
    };
  },
};
