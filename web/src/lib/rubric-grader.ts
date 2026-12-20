// ============================================================================
// JHQ SERVER-SIDE RUBRIC / PHOTO / KLEZMER / MYTHS ANSWER GRADER (PR 4)
// Eliminates client-trusted `isCorrect` spoofing on `/api/rubrics/answer`.
// Builds an in-memory answer-key lookup map once per process (server-only).
// ============================================================================

import { PHOTO_QUIZ_PACKS } from "@/lib/photo-quizzes";
import { KLEZMER_QUIZ_PACKS } from "@/lib/klezmer-quizzes";
import { CALENDAR_QUIZZES } from "@/lib/rubrics/calendar";
import { CINEMA_QUIZZES } from "@/lib/rubrics/cinema";
import { CUISINE_QUIZZES } from "@/lib/rubrics/cuisine";
import { INVENTIONS_QUIZZES } from "@/lib/rubrics/inventions";
import { ISRAEL_QUIZZES } from "@/lib/rubrics/israel";
import { MYTHS_DECKS } from "@/lib/rubrics/myths";
import { PARASHA_QUIZZES } from "@/lib/rubrics/parasha";
import { VAYIGASH_30_QUESTIONS } from "@/lib/rubrics/parasha-weekly-30";
import { WORDS_QUIZZES } from "@/lib/rubrics/words";

export type RubricAnswerTruth =
  | { kind: "choice"; correctIndex: number; slug: string }
  | { kind: "boolean"; isTrue: boolean; slug: string };

let cachedMap: Map<string, RubricAnswerTruth> | null = null;

function indexChoicePacks(
  map: Map<string, RubricAnswerTruth>,
  slug: string,
  packs: Array<{ questions: Array<{ id: string; correctIndex: number }> }>
) {
  for (const pack of packs) {
    for (const q of pack.questions) {
      map.set(`${slug}|${q.id}`, {
        kind: "choice",
        correctIndex: q.correctIndex,
        slug,
      });
    }
  }
}

export function getRubricAnswerKeyMap(): ReadonlyMap<string, RubricAnswerTruth> {
  if (cachedMap) return cachedMap;
  const map = new Map<string, RubricAnswerTruth>();

  indexChoicePacks(map, "photo-quiz", PHOTO_QUIZ_PACKS);
  indexChoicePacks(map, "photo-contest", PHOTO_QUIZ_PACKS);
  indexChoicePacks(map, "klezmer", KLEZMER_QUIZ_PACKS);
  indexChoicePacks(map, "klezmer-contest", KLEZMER_QUIZ_PACKS);
  indexChoicePacks(map, "calendar", CALENDAR_QUIZZES);
  indexChoicePacks(map, "cinema", CINEMA_QUIZZES);
  indexChoicePacks(map, "cuisine", CUISINE_QUIZZES);
  indexChoicePacks(map, "inventions", INVENTIONS_QUIZZES);
  indexChoicePacks(map, "israel", ISRAEL_QUIZZES);
  indexChoicePacks(map, "parasha", PARASHA_QUIZZES);
  indexChoicePacks(map, "words", WORDS_QUIZZES);

  for (const q of VAYIGASH_30_QUESTIONS) {
    map.set(`parasha|${q.id}`, {
      kind: "choice",
      correctIndex: q.correctIndex,
      slug: "parasha",
    });
  }

  for (const deck of MYTHS_DECKS) {
    for (const card of deck.cards) {
      map.set(`myths|${card.id}`, {
        kind: "boolean",
        isTrue: card.isTrue,
        slug: "myths",
      });
    }
  }

  cachedMap = map;
  return map;
}

export interface GradeRubricInput {
  rubricSlug: string;
  questionId: string;
  selectedIndex?: number | null;
  selectedBoolean?: boolean | null;
}

export type GradeRubricResult =
  | { ok: true; isCorrect: boolean }
  | { ok: false; code: "QUESTION_NOT_FOUND" | "ANSWER_PAYLOAD_MISMATCH" };

/**
 * Strictly grades a rubric/photo/klezmer/myths submission on the server.
 * Ignores any client-supplied `isCorrect` field.
 */
export function gradeRubricAnswer(input: GradeRubricInput): GradeRubricResult {
  const key = `${input.rubricSlug.trim()}|${input.questionId.trim()}`;
  const truth = getRubricAnswerKeyMap().get(key);
  if (!truth) {
    return { ok: false, code: "QUESTION_NOT_FOUND" };
  }

  if (truth.kind === "choice") {
    if (typeof input.selectedIndex !== "number" || !Number.isInteger(input.selectedIndex)) {
      return { ok: false, code: "ANSWER_PAYLOAD_MISMATCH" };
    }
    return { ok: true, isCorrect: input.selectedIndex === truth.correctIndex };
  }

  if (typeof input.selectedBoolean !== "boolean") {
    return { ok: false, code: "ANSWER_PAYLOAD_MISMATCH" };
  }
  return { ok: true, isCorrect: input.selectedBoolean === truth.isTrue };
}
