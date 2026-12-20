// ============================================================================
// JHQ GAME FACTORY — CLASSIC QUIZ COMPATIBILITY ADAPTER (PR 1A)
// Non-invasively wraps existing `game-engine.ts` ServerQuestionBase records
// into the canonical GameDefinition / ClientGamePayload / ServerAnswerKey
// contract while delegating public question sanitization directly to
// `sanitizeQuestionForClient()` (zero duplicated filtering logic).
// ============================================================================

import {
  sanitizeQuestionForClient,
  type ClientQuestion,
  type GameMode,
  type ServerQuestionBase,
} from "@/lib/game-engine";
import { sanitizeQuizContent } from "../sanitizers";
import type { GameAdapter, GameDefinition } from "../types";

export interface ClassicQuizAdapterInput {
  gameId: string;
  mode: GameMode;
  title: string;
  description: string;
  language?: "ru" | "he" | "en";
  theme?: string;
  difficulty?: 1 | 2 | 3 | 4 | 5;
  questions: ServerQuestionBase[];
  publicationStatus?: "draft" | "published";
}

export interface QuizPublicContent {
  mode: GameMode;
  questions: ClientQuestion[];
}

export interface QuizAnswerEntry {
  correctOptionIndex?: number;
  correctAnswer: string;
  timelineOrder?: string[];
  explanation: string;
  littleKnownFact?: string;
  originConfirmation?: string;
  personId: string | null;
}

export interface QuizAnswerKey {
  questions: Record<string, QuizAnswerEntry>;
}

export const classicQuizAdapter: GameAdapter<
  ClassicQuizAdapterInput,
  QuizPublicContent,
  QuizAnswerKey
> = {
  format: "quiz",
  adapterId: "quiz_verified_adapter",
  adapterVersion: "1.0.0",
  sanitizeContent: (raw) =>
    sanitizeQuizContent(
      raw as unknown as Record<string, unknown>
    ) as unknown as QuizPublicContent,

  toGameDefinition(
    source: ClassicQuizAdapterInput
  ): GameDefinition<QuizPublicContent, QuizAnswerKey> {
    const clientQuestions: ClientQuestion[] = [];
    const answers: Record<string, QuizAnswerEntry> = {};
    const sourceIds = new Set<string>();

    source.questions.forEach((q, idx) => {
      clientQuestions.push(sanitizeQuestionForClient(q, idx));
      if (q.personId) sourceIds.add(q.personId);

      const timelineOrder = q.timelineItems
        ? [...q.timelineItems]
            .sort((a, b) => a.eraSortYear - b.eraSortYear)
            .map((item) => item.personId)
        : undefined;

      answers[q.questionId] = {
        ...(q.correctOptionIndex !== undefined
          ? { correctOptionIndex: q.correctOptionIndex }
          : {}),
        correctAnswer: q.correctAnswer,
        ...(timelineOrder ? { timelineOrder } : {}),
        explanation: q.explanation,
        ...(q.littleKnownFact ? { littleKnownFact: q.littleKnownFact } : {}),
        ...(q.originConfirmation ? { originConfirmation: q.originConfirmation } : {}),
        personId: q.personId,
      };
    });

    return {
      schema_version: "1.0",
      game_id: source.gameId,
      version: 1,
      format: "quiz",
      title: source.title,
      language: source.language ?? "ru",
      theme: source.theme ?? source.mode,
      description: source.description,
      difficulty: source.difficulty ?? 3,
      estimated_duration_minutes: Math.max(2, source.questions.length),
      content: {
        mode: source.mode,
        questions: clientQuestions,
      },
      answer_key: {
        questions: answers,
      },
      provenance: {
        source_ids: Array.from(sourceIds),
        fact_ids: source.questions.map((q) => q.questionId),
        notes: "Wrapped from existing SQLite-backed game-engine.ts session questions.",
      },
      generation: {
        run_id: null,
        generator_id: "quiz_verified_adapter",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: null,
        runtime: "static_adapter",
      },
      validation: {
        status: "passed",
        validator_name: "quiz_adapter_integrity",
        validator_version: "1.0.0",
        score: 100,
        checks: [
          {
            name: "client_question_sanitized",
            status: "passed",
            blocking: true,
            message: `${clientQuestions.length} question(s) sanitized via game-engine.ts allowlist`,
          },
        ],
        blocking_errors: [],
        warnings: [],
      },
      // Default to "draft" unless caller explicitly marks an already-published legacy session.
      publication: {
        status: source.publicationStatus ?? "draft",
      },
    };
  },
};
