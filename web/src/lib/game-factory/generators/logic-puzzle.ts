// ============================================================================
// JHQ GAME FACTORY — PHASE 5 LOGIC GRID PUZZLE (CSP SOLVER & GENERATOR)
// Exhaustively solves constraint assignments via backtracking to GUARANTEE
// existence AND uniqueness (solutionCount === 1).
// ============================================================================

import type { GameDefinition } from "../types";

export interface LogicConstraint {
  id: string;
  text: string;
  check: (assignment: Record<string, string>) => boolean;
}

export interface LogicPublicContent {
  entities: string[];
  attributeLabel: string;
  values: string[];
  clues: Array<{ id: string; text: string }>;
}

export interface LogicAnswerKey {
  assignment: Record<string, string>;
  solutionCount: number;
}

/**
 * Independent exhaustive backtracking solver for bijection logic puzzles.
 */
export function solveLogicPuzzle(
  entities: string[],
  values: string[],
  constraints: LogicConstraint[]
): Array<Record<string, string>> {
  const solutions: Array<Record<string, string>> = [];
  const used = new Set<string>();
  const current: Record<string, string> = {};

  function backtrack(idx: number) {
    if (idx === entities.length) {
      if (constraints.every((c) => c.check(current))) {
        solutions.push({ ...current });
      }
      return;
    }
    const entity = entities[idx];
    for (const val of values) {
      if (used.has(val)) continue;
      used.add(val);
      current[entity] = val;
      backtrack(idx + 1);
      delete current[entity];
      used.delete(val);
    }
  }

  backtrack(0);
  return solutions;
}

export function buildHistoricalLogicPuzzle(): GameDefinition<
  LogicPublicContent,
  LogicAnswerKey
> {
  const entities = ["Маймонид", "Спиноза", "Эйнштейн"];
  const attributeLabel = "Город";
  const values = ["Каир", "Амстердам", "Берлин"];

  const constraints: LogicConstraint[] = [
    {
      id: "C1",
      text: "Философ, шлифовавший оптические линзы, жил в Амстердаме, но это не Маймонид и не Эйнштейн.",
      check: (a) => a["Маймонид"] !== "Амстердам" && a["Эйнштейн"] !== "Амстердам",
    },
    {
      id: "C2",
      text: "Автор патента 1930 года на холодильник жил в Берлине.",
      check: (a) => a["Эйнштейн"] === "Берлин",
    },
  ];

  const solutions = solveLogicPuzzle(entities, values, constraints);
  const unique = solutions.length === 1;

  return {
    schema_version: "1.0",
    game_id: "JHQ-LOGIC-CITIES-01",
    version: 1,
    format: "logic_puzzle",
    title: "Три мыслителя и три города",
    language: "ru",
    theme: "history_logic",
    description: "Сопоставьте каждого мыслителя с городом, где он создал главные труды.",
    difficulty: 2,
    estimated_duration_minutes: 3,
    content: {
      entities,
      attributeLabel,
      values,
      clues: constraints.map((c) => ({ id: c.id, text: c.text })),
    },
    answer_key: {
      assignment: unique ? solutions[0] : {},
      solutionCount: solutions.length,
    },
    provenance: {
      source_ids: ["JCWC-0017", "JCWC-0030", "JCWC-0065"],
      fact_ids: [],
    },
    generation: {
      run_id: null,
      generator_id: "logic_csp",
      generator_version: "1.0.0",
      model_id: null,
      seed: 1,
      runtime: "local_cpu",
    },
    validation: {
      status: unique ? "passed" : "failed",
      validator_version: "1.0.0",
      checks: [
        {
          name: "unique_solution_solver",
          status: unique ? "passed" : "failed",
          blocking: true,
          message: `Exhaustive solver found ${solutions.length} solution(s)`,
        },
      ],
    },
    publication: { status: "draft" },
  };
}
