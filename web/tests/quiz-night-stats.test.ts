import assert from "node:assert/strict";
import test from "node:test";
import { buildQuizNightStats, type QuizNightPackPayload } from "../src/lib/quiz-night";

const pack = {
  rounds: [
    {
      round_number: 1,
      title: "Личности",
      subtitle: "",
      timer_seconds: 30,
      points_per_question: 1,
      questions: [{ id: "q1" }, { id: "q2" }],
    },
  ],
} as unknown as QuizNightPackPayload;

test("round stats pick the leader, round winner, percent and fastest team", () => {
  const stats = buildQuizNightStats({
    pack,
    teams: [
      { id: "a", name: "Алеф", score: 3 },
      { id: "b", name: "Бет", score: 1 },
    ],
    submissions: [
      {
        id: "s1",
        teamId: "a",
        roundNumber: 1,
        questionId: "q1",
        answerText: "да",
        betPoints: 0,
        isCorrect: true,
        pointsAwarded: 1,
        submittedAt: "2027-01-02T10:00:05.000Z",
      },
      {
        id: "s2",
        teamId: "b",
        roundNumber: 1,
        questionId: "q1",
        answerText: "нет",
        betPoints: 0,
        isCorrect: false,
        pointsAwarded: 0,
        submittedAt: "2027-01-02T10:00:08.000Z",
      },
    ],
    currentRoundNumber: 1,
    currentQuestionId: "q1",
    questionStartedAt: "2027-01-02T10:00:00.000Z",
  });

  assert.equal(stats.leader?.name, "Алеф");
  assert.equal(stats.leader?.leadBy, 2);
  assert.equal(stats.answeredCount, 2);
  assert.equal(stats.questionPercentCorrect, 50);
  assert.equal(stats.fastest?.name, "Алеф");
  assert.equal(stats.fastest?.seconds, 5);
  assert.deepEqual(stats.rounds[0]?.winners, ["Алеф"]);
  assert.equal(stats.standings[1]?.gapToLeader, 2);
});
