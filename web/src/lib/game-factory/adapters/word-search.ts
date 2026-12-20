// ============================================================================
// JHQ GAME FACTORY — STATIC WORD SEARCH (תפזורת) ADAPTER & GRADER (D7 Tier 2)
// Uses `generateWordSearchGrid()` server-side and strips placed coordinates
// from `ClientGamePayload`.
// ============================================================================

import {
  generateWordSearchGrid,
  type WordSearchPack,
} from "@/lib/word-puzzles-data";
import { assertNoSyntheticJcwcIds, isVerifiedPersonId } from "../provenance";
import { sanitizeWordSearchContent } from "../sanitizers";
import type { GameAdapter, GameDefinition, GameSessionGrader } from "../types";

export interface WordSearchStaticPublicContent {
  size: number;
  language: "ru" | "he";
  allowDiagonal: boolean;
  allowReverse: boolean;
  grid: string[][];
  targetWords: Array<{ id: string; word: string; display: string; hint: string; length: number }>;
}

export interface WordSearchStaticAnswerKey {
  placements: Record<
    string,
    {
      word: string;
      personId: string;
      fact: string;
      cells: Array<{ r: number; c: number }>;
    }
  >;
}

export const wordSearchStaticAdapter: GameAdapter<
  WordSearchPack,
  WordSearchStaticPublicContent,
  WordSearchStaticAnswerKey
> = {
  format: "word_search",
  adapterId: "word_search_static_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeWordSearchContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as WordSearchStaticPublicContent,

  toGameDefinition(
    pack: WordSearchPack
  ): GameDefinition<WordSearchStaticPublicContent, WordSearchStaticAnswerKey> {
    const personIds = pack.words.map((w) => w.personId);
    assertNoSyntheticJcwcIds(personIds);

    const generated = generateWordSearchGrid(pack, 0);
    const targetByWord = new Map(pack.words.map((w) => [w.word, w]));
    const targetWords: WordSearchStaticPublicContent["targetWords"] = [];
    const placements: WordSearchStaticAnswerKey["placements"] = {};

    for (const pw of generated.placed) {
      const target = targetByWord.get(pw.word);
      if (!target) continue;
      const id = `ws_${pw.word}`;
      targetWords.push({
        id,
        word: target.word,
        display: target.display,
        hint: target.clue,
        length: Array.from(target.word).length,
      });
      placements[id] = {
        word: target.word,
        personId: target.personId,
        fact: target.fact,
        cells: pw.cells.map((pt) => ({ r: pt.r, c: pt.c })),
      };
    }

    const allPlaced = targetWords.length === pack.words.length;
    return {
      schema_version: "1.0",
      game_id: `JHQ-WS-${pack.id}`,
      version: 1,
      format: "word_search",
      title: pack.title,
      language: pack.lang,
      theme: pack.id,
      description: pack.subtitle,
      difficulty: 2,
      estimated_duration_minutes: 6,
      content: {
        size: pack.size,
        language: pack.lang,
        allowDiagonal: pack.allowDiagonal,
        allowReverse: pack.allowReverse,
        grid: generated.grid.map((row) => [...row]),
        targetWords,
      },
      answer_key: { placements },
      provenance: {
        source_ids: Array.from(new Set(personIds)),
        fact_ids: targetWords.map((t) => t.id),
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
        generator_id: "word_search_static_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: pack.seed,
        runtime: "static_adapter",
      },
      validation: {
        status: allPlaced ? "passed" : "failed",
        validator_name: "word_search_placement_check",
        validator_version: "1.0.0",
        score: allPlaced ? 100 : 0,
        checks: [
          {
            name: "all_words_placed",
            status: allPlaced ? "passed" : "failed",
            blocking: true,
            message: `${targetWords.length}/${pack.words.length} words placed`,
          },
        ],
        blocking_errors: allPlaced ? [] : ["incomplete_word_placement"],
        warnings: [],
      },
      publication: { status: "draft" },
    };
  },
};

function pathMatches(
  submitted: Array<{ r: number; c: number }>,
  expected: Array<{ r: number; c: number }>
): boolean {
  if (submitted.length !== expected.length) return false;
  const fwd = submitted.every((pt, i) => pt.r === expected[i].r && pt.c === expected[i].c);
  if (fwd) return true;
  return submitted.every((pt, i) => {
    const rev = expected[expected.length - 1 - i];
    return pt.r === rev.r && pt.c === rev.c;
  });
}

export const wordSearchSessionGrader: GameSessionGrader<
  WordSearchStaticAnswerKey,
  { targetId: string; cells: Array<{ r: number; c: number }> },
  { targetId: string; correct: boolean; fact?: string }
> = {
  format: "word_search",
  grade({ serverKey, submission, hintsUsed }) {
    const entry = serverKey.answer_key.placements[submission.targetId];
    if (!entry) {
      throw new Error(`WORD_SEARCH_TARGET_NOT_FOUND: ${submission.targetId}`);
    }
    const isCorrect = pathMatches(submission.cells, entry.cells);
    const base = serverKey.scoring_rules?.max_points ?? 100;
    const penalty = Math.max(0, Math.min(3, hintsUsed)) * 20;
    return {
      isCorrect,
      pointsAwarded: isCorrect ? Math.max(15, base - penalty) : 0,
      feedback: {
        targetId: submission.targetId,
        correct: isCorrect,
        ...(isCorrect ? { fact: entry.fact } : {}),
      },
      ...(isCorrect
        ? { revealPayload: { word: entry.word, personId: entry.personId, fact: entry.fact } }
        : {}),
    };
  },
};
