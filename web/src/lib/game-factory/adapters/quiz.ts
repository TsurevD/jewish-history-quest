// ============================================================================
// JHQ GAME FACTORY — PHASE 4 QUIZ VALIDATOR ADAPTER
// Mirrors scripts/validate_quiz.py contract verbatim in TypeScript so Game
// Factory can run fail-closed quiz validation inside Node/Next.js without
// breaking the existing Python validator CLI.
// ============================================================================

import type { GameValidationCheck } from "../types";

export const VALID_QUIZ_DIFFICULTIES = new Set([
  "Beginner",
  "Intermediate",
  "Advanced",
  "Expert",
]);

export const VALID_QUIZ_TYPES = new Set([
  "single_choice",
  "multi_choice",
  "true_false",
  "order",
  "matching",
  "media_photo",
  "media_audio",
  "progressive_hints",
  "open_text",
]);

const REQUIRED_TOP_FIELDS = [
  "quiz_id",
  "title",
  "theme",
  "description",
  "mode",
  "duration_minutes",
  "rounds_count",
  "team_rules",
  "scoring_summary",
  "host_instructions",
  "rounds",
  "tie_breaker",
] as const;

export interface QuizQuestionInput {
  id?: string;
  difficulty?: string;
  question_type?: string;
  person_ids?: string[];
  sources?: string[];
  answer?: string;
  explanation?: string;
  options?: string[];
  correct_indices?: number[];
  hints?: string[];
}

export interface QuizPackInput {
  quiz_id?: string;
  title?: string;
  theme?: string;
  description?: string;
  mode?: string;
  duration_minutes?: number;
  rounds_count?: number;
  team_rules?: unknown;
  scoring_summary?: unknown;
  host_instructions?: unknown;
  rounds?: Array<{ questions?: QuizQuestionInput[] }>;
  tie_breaker?: { person_ids?: string[] };
  [key: string]: unknown;
}

export interface QuizValidationReport {
  status: "passed" | "failed";
  score: number;
  checks: GameValidationCheck[];
  blockingErrors: string[];
  warnings: string[];
  questionsCount: number;
  uniquePersonIds: string[];
}

export function validateQuizPackContract(
  quiz: QuizPackInput,
  verifiedPersonIds: Set<string>
): QuizValidationReport {
  const blockingErrors: string[] = [];
  const warnings: string[] = [];
  const seenQids = new Set<string>();
  const usedPersons = new Set<string>();
  let questionsCount = 0;

  for (const field of REQUIRED_TOP_FIELDS) {
    if (quiz[field] === undefined || quiz[field] === null) {
      blockingErrors.push(`Missing top-level field: ${field}`);
    }
  }

  const rounds = Array.isArray(quiz.rounds) ? quiz.rounds : [];
  if (rounds.length !== quiz.rounds_count) {
    blockingErrors.push(
      `rounds_count (${String(quiz.rounds_count)}) != len(rounds) (${rounds.length})`
    );
  }

  for (const round of rounds) {
    for (const q of round.questions ?? []) {
      questionsCount++;
      const qid = q.id ?? "<missing>";
      if (seenQids.has(qid)) {
        blockingErrors.push(`Duplicate question id: ${qid}`);
      }
      seenQids.add(qid);

      if (!q.difficulty || !VALID_QUIZ_DIFFICULTIES.has(q.difficulty)) {
        blockingErrors.push(`[${qid}] Invalid difficulty: ${String(q.difficulty)}`);
      }
      if (!q.question_type || !VALID_QUIZ_TYPES.has(q.question_type)) {
        blockingErrors.push(`[${qid}] Invalid question_type: ${String(q.question_type)}`);
      }

      const pids = q.person_ids ?? [];
      if (pids.length === 0) {
        blockingErrors.push(`[${qid}] Empty person_ids`);
      }
      for (const pid of pids) {
        if (!verifiedPersonIds.has(pid)) {
          blockingErrors.push(`[${qid}] Unverified or missing person_id: ${pid}`);
        } else {
          usedPersons.add(pid);
        }
      }

      if (!q.sources || q.sources.length === 0) {
        blockingErrors.push(`[${qid}] Missing sources`);
      }
      if (!q.answer || !q.explanation) {
        blockingErrors.push(`[${qid}] Missing answer or explanation`);
      }

      if (
        q.question_type === "single_choice" ||
        q.question_type === "multi_choice" ||
        q.question_type === "true_false"
      ) {
        const opts = q.options ?? [];
        const cidx = q.correct_indices ?? [];
        if (opts.length === 0 || cidx.length === 0) {
          blockingErrors.push(`[${qid}] Missing options or correct_indices`);
        } else {
          if (cidx.some((i) => i < 0 || i >= opts.length)) {
            blockingErrors.push(`[${qid}] correct_indices out of range`);
          }
          const lowerOpts = opts.map((o) => o.trim().toLowerCase());
          if (new Set(lowerOpts).size !== lowerOpts.length) {
            warnings.push(`[${qid}] Duplicate answer option text detected`);
          }
        }
      }

      if (q.question_type === "progressive_hints" && (q.hints ?? []).length < 3) {
        blockingErrors.push(`[${qid}] progressive_hints must have at least 3 hints`);
      }
    }
  }

  for (const pid of quiz.tie_breaker?.person_ids ?? []) {
    if (!verifiedPersonIds.has(pid)) {
      blockingErrors.push(`[tie_breaker] Unverified person_id: ${pid}`);
    } else {
      usedPersons.add(pid);
    }
  }

  const passed = blockingErrors.length === 0;
  const checks: GameValidationCheck[] = [
    {
      name: "validate_quiz_py_contract",
      status: passed ? "passed" : "failed",
      blocking: true,
      message: passed
        ? `${questionsCount} questions validated across ${usedPersons.size} verified persons`
        : `${blockingErrors.length} blocking validation error(s)`,
    },
    {
      name: "duplicate_options_check",
      status: warnings.length === 0 ? "passed" : "warning",
      blocking: false,
      message: warnings.length === 0 ? "No duplicate options" : `${warnings.length} warning(s)`,
    },
  ];

  return {
    status: passed ? "passed" : "failed",
    score: passed ? Math.max(70, 100 - warnings.length * 5) : 0,
    checks,
    blockingErrors,
    warnings,
    questionsCount,
    uniquePersonIds: Array.from(usedPersons),
  };
}
