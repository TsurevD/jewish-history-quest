import test from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import {
  contentAuditLogs,
  db,
  gameGenerationCandidates,
  gamePublications,
  gameValidationResults,
  persons,
} from "../src/db";
import { generateCrosswordGame } from "../src/lib/game-factory/generators/crossword-csp";
import { validateCrosswordIndependent } from "../src/lib/game-factory/solvers/crossword-solver";
import {
  generateWordSearchGame,
  solveWordSearchIndependent,
} from "../src/lib/game-factory/generators/word-search";
import {
  buildValidatedRebusGame,
  solveRebusRules,
} from "../src/lib/game-factory/generators/rebus";
import { buildHistoricalLogicPuzzle } from "../src/lib/game-factory/generators/logic-puzzle";
import { validateQuizPackContract } from "../src/lib/game-factory/adapters/quiz";
import {
  assertNoSecretLeak,
  toClientGamePayload,
} from "../src/lib/game-factory/serializer";
import {
  createAndExecuteGenerationRun,
  ensureGeneratorRegistrySeeded,
  listFactoryOverview,
  publishCandidate,
  reviewCandidate,
  rollbackPublication,
} from "../src/lib/game-factory/store";
import { trackGameFactoryEvent } from "../src/lib/game-factory/analytics";

test("Phase 3 Crossword CSP generator passes independent solver across 5 seeds with zero leaks", () => {
  for (const seed of [1, 7, 42, 108, 2026]) {
    const game = generateCrosswordGame({ seed, size: 13, targetWords: 6 });
    const report = validateCrosswordIndependent(game.content, game.answer_key);
    assert.equal(report.status, "passed", `seed ${seed}: ${report.blockingErrors.join("; ")}`);
    assert.ok(game.content.slots.length >= 4, `seed ${seed}: expected >=4 placed words`);
    assertNoSecretLeak(toClientGamePayload(game));
  }
});

test("Phase 4 Quiz validator mirrors validate_quiz.py (passes valid pack, blocks bad IDs)", async () => {
  const verified = new Set(["JCWC-0017", "JCWC-0065"]);
  const validQuiz = {
    quiz_id: "QN-TEST",
    title: "Test Quiz",
    theme: "Science",
    description: "Valid pack",
    mode: "quiz_night",
    duration_minutes: 60,
    rounds_count: 1,
    team_rules: {},
    scoring_summary: {},
    host_instructions: "Host guide",
    rounds: [
      {
        questions: [
          {
            id: "Q1",
            difficulty: "Beginner",
            question_type: "single_choice",
            person_ids: ["JCWC-0065"],
            sources: ["NobelPrize.org"],
            answer: "Эйнштейн",
            explanation: "Нобелевский лауреат 1921 г.",
            options: ["Бор", "Эйнштейн", "Борн", "Дирак"],
            correct_indices: [1],
          },
        ],
      },
    ],
    tie_breaker: { person_ids: ["JCWC-0017"] },
  };
  const okReport = validateQuizPackContract(validQuiz, verified);
  assert.equal(okReport.status, "passed");
  assert.equal(okReport.blockingErrors.length, 0);

  const badQuiz = {
    ...validQuiz,
    rounds: [
      {
        questions: [
          {
            id: "Q-BAD",
            difficulty: "Expert",
            question_type: "progressive_hints",
            person_ids: ["JCWC-9999"],
            sources: [],
            answer: "",
            explanation: "",
            hints: ["one"],
          },
        ],
      },
    ],
  };
  const badReport = validateQuizPackContract(badQuiz, verified);
  assert.equal(badReport.status, "failed");
  assert.ok(badReport.blockingErrors.length >= 4);

  // Sanity check that real DB still works via Drizzle
  const anyPerson = await db.select({ id: persons.id }).from(persons).limit(1).get();
  assert.ok(anyPerson === undefined || typeof anyPerson.id === "string");
});

test("Phase 5 Word Search generator strips coords from client payload & passes independent solver", () => {
  const ws = generateWordSearchGame({
    seed: 77,
    size: 12,
    language: "ru",
    words: [
      { word: "МАЙМОНИД", hint: "Врач из Каира", sourceId: "JCWC-0017" },
      { word: "СПИНОЗА", hint: "Философ", sourceId: "JCWC-0030" },
      { word: "АРЕНДТ", hint: "Мыслитель", sourceId: "JCWC-0081" },
    ],
  });
  assert.equal(ws.validation.status, "passed");
  for (const t of ws.content.targetWords) {
    assert.ok(solveWordSearchIndependent(ws.content.grid, t.word));
  }
  const client = toClientGamePayload(ws);
  assertNoSecretLeak(client);
  assert.equal("placements" in client.content, false);
});

test("Phase 5 Rebus solver independently derives expected word and hides source image words", () => {
  const rebus = buildValidatedRebusGame({
    id: "REB-T1",
    title: "Test Rebus",
    clueTitle: "Средневековый врач",
    operations: [
      { kind: "image", symbol: "🌸", word: "МАЙ" },
      { kind: "image", symbol: "🪙", word: "МОНЕТА", dropTrailing: 3 },
      { kind: "literal", text: "ИД" },
    ],
    expectedAnswer: "МАЙМОНИД",
    explanation: "МАЙ + МОН + ИД",
    sourceId: "JCWC-0017",
  });
  assert.equal(rebus.validation.status, "passed");
  assert.equal(solveRebusRules([
    { kind: "image", symbol: "🌸", word: "МАЙ" },
    { kind: "image", symbol: "🪙", word: "МОНЕТА", dropTrailing: 3 },
    { kind: "literal", text: "ИД" },
  ]), "МАЙМОНИД");

  const client = toClientGamePayload(rebus);
  assertNoSecretLeak(client);
  const serialized = JSON.stringify(client);
  assert.ok(!serialized.includes("МОНЕТА"), "client payload must not expose image source word");
});

test("Phase 5 Logic Puzzle solver guarantees exact unique solution (solutionCount === 1)", () => {
  const logic = buildHistoricalLogicPuzzle();
  assert.equal(logic.validation.status, "passed");
  assert.equal(logic.answer_key.solutionCount, 1);
  assert.equal(logic.answer_key.assignment["Маймонид"], "Каир");
  assert.equal(logic.answer_key.assignment["Спиноза"], "Амстердам");
  assert.equal(logic.answer_key.assignment["Эйнштейн"], "Берлин");
  assertNoSecretLeak(toClientGamePayload(logic));
});

test("Phase 2 Persistence lifecycle: generate -> fail-closed publish block -> approve -> publish -> rollback + audit logs", async () => {
  await ensureGeneratorRegistrySeeded();
  const idem = `idem-test-${Date.now()}`;
  const runDetail = await createAndExecuteGenerationRun({
    requestedBy: "auditor@jhq.test",
    format: "crossword",
    theme: "test_suite",
    seed: 123456,
    idempotencyKey: idem,
  });
  assert.ok(runDetail);
  const candId = runDetail.candidates[0].candidateId;

  // Idempotency check: same key + SAME payload returns same run; different payload throws IDEMPOTENCY_CONFLICT
  const replay = await createAndExecuteGenerationRun({
    requestedBy: "auditor@jhq.test",
    format: "crossword",
    theme: "test_suite",
    seed: 123456,
    idempotencyKey: idem,
  });
  assert.equal(replay?.run.runId, runDetail.run.runId);

  await assert.rejects(
    () =>
      createAndExecuteGenerationRun({
        requestedBy: "auditor@jhq.test",
        format: "crossword",
        theme: "test_suite",
        seed: 999999,
        idempotencyKey: idem,
      }),
    /IDEMPOTENCY_CONFLICT/
  );

  // Fail-closed: publishing before editorial approve MUST fail
  await assert.rejects(
    () => publishCandidate(candId, "auditor@jhq.test"),
    /APPROVAL_REQUIRED_BEFORE_PUBLISH/
  );

  // Approve -> publish -> rollback
  const approved = await reviewCandidate(candId, "approve", "editor@jhq.test", "Looks solid");
  assert.equal(approved?.editorialStatus, "approved");

  const pub = await publishCandidate(candId, "admin@jhq.test");
  assert.equal(pub.status, "published");

  const rolled = await rollbackPublication(pub.publicationId, "admin@jhq.test");
  assert.equal(rolled.status, "unpublished");

  // Verify persistence rows exist
  const vals = await db
    .select()
    .from(gameValidationResults)
    .where(eq(gameValidationResults.candidateId, candId))
    .all();
  assert.ok(vals.length >= 1);

  const pubRow = await db
    .select()
    .from(gamePublications)
    .where(eq(gamePublications.publicationId, pub.publicationId))
    .get();
  assert.equal(pubRow?.status, "unpublished");

  const candRow = await db
    .select()
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, candId))
    .get();
  assert.equal(candRow?.editorialStatus, "approved");

  const auditRows = await db.select().from(contentAuditLogs).all();
  assert.ok(auditRows.some((a) => a.action === "gf_publish" && a.entityId === pub.publicationId));
  assert.ok(auditRows.some((a) => a.action === "gf_rollback" && a.entityId === pub.publicationId));

  const overview = await listFactoryOverview();
  assert.ok(overview.registry.length >= 7);
});

test("Phase 6 Analytics attribution helper records event cleanly", async () => {
  await assert.doesNotReject(() =>
    trackGameFactoryEvent({
      eventName: "game_start",
      attribution: {
        format: "crossword",
        generator_id: "crossword_csp",
        generator_version: "1.0.0",
        game_id: "JHQ-CW-GEN-42",
        game_version: 1,
        difficulty: 3,
        language: "ru",
      },
    })
  );
});
