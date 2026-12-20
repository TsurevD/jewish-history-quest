// ============================================================================
// JHQ GAME FACTORY — PHASE 5 RULE-BASED REBUS SOLVER & VALIDATOR
// Independently reconstructs the expected word from formal tile operations
// (drop_leading, drop_trailing, replace, literal).
// ============================================================================

import type { GameDefinition } from "../types";

export type RebusOperation =
  | { kind: "literal"; text: string }
  | {
      kind: "image";
      symbol: string;
      word: string;
      dropLeading?: number;
      dropTrailing?: number;
      replace?: [string, string];
    };

export interface RebusPublicContent {
  clueTitle: string;
  answerLength: number;
  operations: Array<
    | { kind: "literal"; text: string }
    | {
        kind: "image";
        symbol: string;
        dropLeading?: number;
        dropTrailing?: number;
        replace?: [string, string];
      }
  >;
}

export interface RebusAnswerKey {
  normalizedAnswer: string;
  alternatives: string[];
  explanation: string;
}

export function normalizeRebusWord(raw: string): string {
  return raw.toUpperCase().replace(/Ё/g, "Е").replace(/[^А-ЯA-Z]/g, "");
}

/**
 * Independent deterministic solver deriving the rebus answer strictly from its
 * formal transformation rules.
 */
export function solveRebusRules(ops: RebusOperation[]): string {
  let out = "";
  for (const op of ops) {
    if (op.kind === "literal") {
      out += normalizeRebusWord(op.text);
      continue;
    }
    let chunk = normalizeRebusWord(op.word);
    if (op.dropLeading && op.dropLeading > 0) {
      chunk = chunk.slice(op.dropLeading);
    }
    if (op.dropTrailing && op.dropTrailing > 0) {
      chunk = chunk.slice(0, Math.max(0, chunk.length - op.dropTrailing));
    }
    if (op.replace) {
      const [from, to] = op.replace;
      chunk = chunk.replaceAll(normalizeRebusWord(from), normalizeRebusWord(to));
    }
    out += chunk;
  }
  return out;
}

export function buildValidatedRebusGame(options: {
  id: string;
  title: string;
  clueTitle: string;
  operations: RebusOperation[];
  expectedAnswer: string;
  alternatives?: string[];
  explanation: string;
  sourceId: string;
}): GameDefinition<RebusPublicContent, RebusAnswerKey> {
  const derived = solveRebusRules(options.operations);
  const expected = normalizeRebusWord(options.expectedAnswer);
  const valid = derived === expected && derived.length > 0;

  return {
    schema_version: "1.0",
    game_id: options.id,
    version: 1,
    format: "rebus",
    title: options.title,
    language: "ru",
    theme: "visual_rebus",
    description: options.clueTitle,
    difficulty: 3,
    estimated_duration_minutes: 2,
    content: {
      clueTitle: options.clueTitle,
      answerLength: expected.length,
      // Strict public allowlist: strip source `word` behind image operations!
      operations: options.operations.map((op) =>
        op.kind === "literal"
          ? { kind: "literal", text: op.text }
          : {
              kind: "image",
              symbol: op.symbol,
              dropLeading: op.dropLeading,
              dropTrailing: op.dropTrailing,
              replace: op.replace,
            }
      ),
    },
    answer_key: {
      normalizedAnswer: expected,
      alternatives: (options.alternatives ?? []).map(normalizeRebusWord),
      explanation: options.explanation,
    },
    provenance: {
      source_ids: [options.sourceId],
      fact_ids: [],
    },
    generation: {
      run_id: null,
      generator_id: "rebus_template",
      generator_version: "1.0.0",
      model_id: null,
      seed: null,
      runtime: "local_cpu",
    },
    validation: {
      status: valid ? "passed" : "failed",
      validator_version: "1.0.0",
      checks: [
        {
          name: "rule_solver_exact_match",
          status: valid ? "passed" : "failed",
          blocking: true,
          message: valid
            ? `Derived '${derived}' matches expected '${expected}'`
            : `Mismatch: derived '${derived}' != expected '${expected}'`,
        },
      ],
    },
    publication: { status: "draft" },
  };
}
