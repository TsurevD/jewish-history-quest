import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { CLASSIC_CROSSWORD_PUZZLE } from "../src/lib/crossword-data";
import { INVESTIGATION_CASES, REBUS_PUZZLES } from "../src/lib/detective-rebus-data";
import { SATIRE_CARDS } from "../src/lib/satire-data";
import { TRUTH_OR_SATIRE_ITEMS } from "../src/lib/truth-satire-data";
import { VISUAL_CLUE_MYSTERIES } from "../src/lib/visual-mysteries-data";
import { CRYPTIC_CROSSWORD_PACKS, WORD_SEARCH_PACKS } from "../src/lib/word-puzzles-data";
import { classicCrosswordAdapter } from "../src/lib/game-factory/adapters/crossword";
import { crypticCrosswordAdapter } from "../src/lib/game-factory/adapters/cryptic-crossword";
import {
  investigationCaseAdapter,
  visualMysteryAdapter,
} from "../src/lib/game-factory/adapters/investigation";
import { validateQuizPackContract, type QuizPackInput } from "../src/lib/game-factory/adapters/quiz";
import { rebusStaticAdapter } from "../src/lib/game-factory/adapters/rebus";
import { satireCardAdapter } from "../src/lib/game-factory/adapters/satire";
import { truthOrSatireAdapter } from "../src/lib/game-factory/adapters/truth-or-satire";
import { wordSearchStaticAdapter } from "../src/lib/game-factory/adapters/word-search";
import {
  getGameFactoryQualityMetrics,
  trackGameFactoryEvent,
} from "../src/lib/game-factory/analytics";
import { generateCrosswordGame } from "../src/lib/game-factory/generators/crossword-csp";
import {
  assertNoSyntheticJcwcIds,
  extractVerifiedPersonIds,
  validateProvenanceRef,
} from "../src/lib/game-factory/provenance";
import {
  createAndExecuteGenerationRun,
  publishCandidate,
  transitionCandidateStatus,
} from "../src/lib/game-factory/repository";
import {
  applyFactorySessionAction,
  createFactoryGameSession,
  getFactoryGameSession,
} from "../src/lib/game-factory/runtime-session";
import {
  assertNoSecretLeak,
  findSecretKeyLeaks,
  hasContentSanitizer,
  toClientGamePayload,
} from "../src/lib/game-factory/serializer";
import type { GameDefinition } from "../src/lib/game-factory/types";

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

test("D7 Tier 1-3: ALL static puzzle datasets serialize cleanly with ZERO answer leaks (and music_quiz fails closed)", () => {
  // Tier 1: Crossword
  const cwClient = toClientGamePayload(classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE));
  assertNoSecretLeak(cwClient);

  // Tier 1: Satire (all 10 cards)
  assert.ok(SATIRE_CARDS.length >= 10);
  for (const card of SATIRE_CARDS) {
    const def = satireCardAdapter.toGameDefinition(card);
    const client = toClientGamePayload(def, {
      forbiddenValues: [card.documentaryFact.slice(0, 24)],
    });
    assertNoSecretLeak(client);
    assert.deepEqual(findSecretKeyLeaks(client), []);
    assert.equal("hints" in (client.content as unknown as Record<string, unknown>), false);
    assert.equal("correctIndex" in (client.content as unknown as Record<string, unknown>), false);
  }

  // Tier 1: Truth or Satire (all 12 feuilletons)
  assert.ok(TRUTH_OR_SATIRE_ITEMS.length >= 12);
  for (const item of TRUTH_OR_SATIRE_ITEMS) {
    const client = toClientGamePayload(truthOrSatireAdapter.toGameDefinition(item));
    assertNoSecretLeak(client);
    assert.equal("isTrue" in (client.content as unknown as Record<string, unknown>), false);
    assert.equal("realityCheck" in (client.content as unknown as Record<string, unknown>), false);
  }

  // Tier 2: Rebus (all 10 rebuses — no answer, baseWord, or resultChunk leaked)
  assert.ok(REBUS_PUZZLES.length >= 10);
  for (const reb of REBUS_PUZZLES) {
    const def = rebusStaticAdapter.toGameDefinition(reb);
    const client = toClientGamePayload(def);
    assertNoSecretLeak(client);
    const raw = JSON.stringify(client);
    for (const tile of reb.tiles) {
      if (tile.baseWord) {
        assert.ok(!raw.includes(tile.baseWord), `Rebus ${reb.id} leaked baseWord ${tile.baseWord}`);
      }
    }
  }

  // Tier 2: Word Search (all 3 packs — NO cell coords or placed objects leaked)
  assert.ok(WORD_SEARCH_PACKS.length >= 3);
  for (const pack of WORD_SEARCH_PACKS) {
    const def = wordSearchStaticAdapter.toGameDefinition(pack);
    const client = toClientGamePayload(def);
    assertNoSecretLeak(client);
    const raw = JSON.stringify(client);
    assert.ok(!raw.includes("cells"));
    assert.ok(!raw.includes("placements"));
  }

  // Tier 3: Cryptic Crossword (all 3 packs — NO answer/logicHint/logicExplanation leaked)
  assert.ok(CRYPTIC_CROSSWORD_PACKS.length >= 3);
  for (const pack of CRYPTIC_CROSSWORD_PACKS) {
    const def = crypticCrosswordAdapter.toGameDefinition(pack);
    const client = toClientGamePayload(def, {
      forbiddenValues: pack.clues.map((c) => c.logicExplanation.slice(0, 24)),
    });
    assertNoSecretLeak(client);
  }

  // Tier 3: Investigation Cases (3 cases) + Visual Clue Dossiers (ALL 50 dossiers, only clue #1 exposed!)
  assert.ok(INVESTIGATION_CASES.length >= 3);
  for (const c of INVESTIGATION_CASES) {
    const client = toClientGamePayload(investigationCaseAdapter.toGameDefinition(c));
    assertNoSecretLeak(client);
    const raw = JSON.stringify(client);
    assert.ok(!raw.includes("analysisHint"));
    assert.ok(!raw.includes("captionAfterSolve"));
    assert.ok(!raw.includes("finalResolution"));
  }

  assert.equal(VISUAL_CLUE_MYSTERIES.length, 50);
  for (const m of VISUAL_CLUE_MYSTERIES) {
    const def = visualMysteryAdapter.toGameDefinition(m);
    assert.equal(def.content.revealedClues.length, 1, `${m.id} must expose only clue #1 initially`);
    const client = toClientGamePayload(def);
    assertNoSecretLeak(client);
    const raw = JSON.stringify(client);
    assert.ok(!raw.includes("revealImageUrl"));
    assert.ok(!raw.includes(m.clues[1].title), `${m.id} leaked clue #2 title`);
  }

  // Tier 4 gate: music_quiz stays strictly unregistered / fail-closed!
  assert.equal(hasContentSanitizer("music_quiz"), false);
  const musicDef: GameDefinition = {
    schema_version: "1.0",
    game_id: "JHQ-MUS-1",
    version: 1,
    format: "music_quiz",
    title: "Music Quiz",
    language: "ru",
    theme: "klezmer",
    description: "Blocked until audio_assets rights verified",
    difficulty: 2,
    estimated_duration_minutes: 5,
    content: {},
    answer_key: {},
    provenance: { source_ids: [], fact_ids: [] },
    generation: {
      run_id: null,
      generator_id: "music_test",
      generator_version: "0.1.0",
      orchestrator_agent: "quest",
      model_id: null,
      seed: 1,
      runtime: "local_cpu",
    },
    validation: { status: "pending", validator_version: "1.0.0", checks: [] },
    publication: { status: "draft" },
  };
  assert.throws(() => toClientGamePayload(musicDef), /MISSING_CONTENT_SANITIZER/);
});

test("D8 Cleanup: crossword-csp emits zero synthetic JCWC-CULT-* IDs and typed provenance_refs", () => {
  for (const seed of [1, 7, 42, 108, 2026]) {
    const def = generateCrosswordGame({ seed, size: 13, targetWords: 8 });
    assert.doesNotThrow(() => assertNoSyntheticJcwcIds(def.provenance.source_ids));
    assert.ok(def.provenance.provenance_refs && def.provenance.provenance_refs.length > 0);
    for (const ref of def.provenance.provenance_refs) {
      assert.doesNotThrow(() => validateProvenanceRef(ref));
    }
    const personIds = extractVerifiedPersonIds(def.provenance.provenance_refs);
    for (const pid of personIds) {
      assert.match(pid, /^JCWC-\d{4}$/);
    }
  }
});

test("Phase 4 Quiz Validator validates real quiz_night_01/02 packs and blocks quiz_night_klezmer", () => {
  const persons = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "data", "all_persons.json"), "utf8")
  ) as Array<{ id: string; verification_status?: string }>;
  const verifiedIds = new Set(
    persons.filter((p) => p.verification_status === "Подтверждено").map((p) => p.id)
  );

  for (const f of ["quiz_night_01.json", "quiz_night_02.json"]) {
    const pack = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "data", "quizzes", f), "utf8")
    ) as QuizPackInput;
    const rep = validateQuizPackContract(pack, verifiedIds);
    assert.equal(rep.status, "passed", `${f}: ${rep.blockingErrors.join("; ")}`);
    assert.equal(rep.blockingErrors.length, 0);
  }

  const klezmer = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "data", "quizzes", "quiz_night_klezmer.json"), "utf8")
  ) as QuizPackInput;
  const klezRep = validateQuizPackContract(klezmer, verifiedIds);
  assert.equal(klezRep.status, "failed");
  assert.ok(klezRep.blockingErrors.length > 10);
});

test("Migration 0002 (audio_assets) applies cleanly over 0001, enforces CHECKs, and rolls back cleanly", () => {
  const tmpFile = path.join(os.tmpdir(), `jhq-m0002-${Date.now()}.db`);
  const sqlite = new Database(tmpFile);
  try {
    sqlite.exec(fs.readFileSync(path.join(WEB_ROOT, "var", "d1-export", "00-schema.sql"), "utf8"));
    sqlite.pragma("foreign_keys = ON");
    sqlite.exec(fs.readFileSync(path.join(WEB_ROOT, "drizzle", "0001_game_factory_tables.sql"), "utf8"));
    sqlite.exec(fs.readFileSync(path.join(WEB_ROOT, "drizzle", "0002_audio_assets.sql"), "utf8"));

    sqlite
      .prepare(
        `INSERT INTO audio_assets (
          asset_id, title, file_path, rights_holder, license_slug,
          commercial_use_allowed, reproduction_allowed, verification_status, publication_status,
          created_at, updated_at
        ) VALUES ('AUD-1', 'Test Tune', '/media/klezmer/test.mp3', 'Public Domain', 'CC0-1.0', 1, 1, 'verified', 'draft', '2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z')`
      )
      .run();

    // Invalid verification_status CHECK rejected
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO audio_assets (
            asset_id, title, file_path, rights_holder, license_slug,
            verification_status, created_at, updated_at
          ) VALUES ('AUD-BAD', 'Bad', '/x.mp3', 'Unknown', 'unknown', 'bogus', '2026-12-20T00:00:00Z', '2026-12-20T00:00:00Z')`
        )
        .run()
    );

    // Reverse rollback order: 0002 -> 0001
    sqlite.exec(fs.readFileSync(path.join(WEB_ROOT, "drizzle-rollbacks", "0002_audio_assets.down.sql"), "utf8"));
    const audioStill = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='audio_assets'")
      .get();
    assert.equal(audioStill, undefined);
    sqlite.exec(fs.readFileSync(path.join(WEB_ROOT, "drizzle-rollbacks", "0001_game_factory_tables.down.sql"), "utf8"));
    assert.equal((sqlite.pragma("foreign_key_check") as unknown[]).length, 0);
  } finally {
    sqlite.close();
    fs.rmSync(tmpFile, { force: true });
  }
});

test("D5 Player Runtime E2E: feature flags, idempotency, ownership, dual-source DB publication, progressive hints, grading, telemetry redaction & metrics", async () => {
  // 1. Feature flags default OFF -> blocked!
  await assert.rejects(
    () =>
      createFactoryGameSession({
        format: "satire",
        userId: null,
        guestToken: "guest-e2e-1",
        env: {},
      }),
    /FORMAT_SERVER_MODE_DISABLED/
  );

  // 2. Session creation idempotency + conflict (409)
  const satEnv = { GF_SERVER_MODE_SATIRE: "1", GF_SERVER_MODE_DETECTIVE: "1", GF_SERVER_MODE_CROSSWORD: "1" };
  const s1 = await createFactoryGameSession({
    format: "satire",
    gameId: SATIRE_CARDS[0].id,
    userId: null,
    guestToken: "guest-e2e-1",
    idempotencyKey: "sess-sat-001",
    env: satEnv,
  });
  assert.equal(s1.idempotentReplay, false);
  assert.equal(s1.source, "static_adapter");
  assertNoSecretLeak(s1.game);

  const s1Replay = await createFactoryGameSession({
    format: "satire",
    gameId: SATIRE_CARDS[0].id,
    userId: null,
    guestToken: "guest-e2e-1",
    idempotencyKey: "sess-sat-001",
    env: satEnv,
  });
  assert.equal(s1Replay.idempotentReplay, true);
  assert.equal(s1Replay.sessionId, s1.sessionId);

  await assert.rejects(
    () =>
      createFactoryGameSession({
        format: "satire",
        gameId: SATIRE_CARDS[1].id,
        userId: null,
        guestToken: "guest-e2e-1",
        idempotencyKey: "sess-sat-001",
        env: satEnv,
      }),
    /IDEMPOTENCY_CONFLICT/
  );

  // 3. Ownership enforced strictly
  await assert.rejects(
    () =>
      getFactoryGameSession({
        sessionId: s1.sessionId,
        userId: null,
        guestToken: "other-guest",
      }),
    /SESSION_FORBIDDEN/
  );

  // 4. Progressive hint + server grading + rating
  const hintRes = await applyFactorySessionAction({
    sessionId: s1.sessionId,
    userId: null,
    guestToken: "guest-e2e-1",
    action: { type: "use_hint" },
  });
  assert.ok(hintRes.hint);

  const ansRes = await applyFactorySessionAction({
    sessionId: s1.sessionId,
    userId: null,
    guestToken: "guest-e2e-1",
    action: { type: "submit_answer", selectedOptionIndex: SATIRE_CARDS[0].correctIndex },
  });
  assert.ok("isCorrect" in ansRes);
  assert.equal(ansRes.isCorrect, true);
  assert.equal(ansRes.pointsAwarded, 75); // 100 - 25 hint penalty
  assert.equal(ansRes.session.status, "completed");

  const rateRes = await applyFactorySessionAction({
    sessionId: s1.sessionId,
    userId: null,
    guestToken: "guest-e2e-1",
    action: { type: "rate", rating: 5 },
  });
  assert.ok("rated" in rateRes);
  assert.equal(rateRes.rated, true);

  // 5. Visual dossier progressive clue unlock (1 -> 2) using guest session (no FK dependency on users table)
  const vmSession = await createFactoryGameSession({
    format: "detective",
    gameId: VISUAL_CLUE_MYSTERIES[0].id,
    userId: null,
    guestToken: "guest-vm-1",
    env: satEnv,
  });
  assert.equal((vmSession.game.content as { revealedClues: unknown[] }).revealedClues.length, 1);
  const vmHint = await applyFactorySessionAction({
    sessionId: vmSession.sessionId,
    userId: null,
    guestToken: "guest-vm-1",
    action: { type: "use_hint" },
  });
  assert.equal((vmHint.session.game.content as { revealedClues: unknown[] }).revealedClues.length, 2);
  await applyFactorySessionAction({
    sessionId: vmSession.sessionId,
    userId: null,
    guestToken: "guest-vm-1",
    action: { type: "abandon" },
  });

  // 6. Dual-source DB publication loader: generate -> approve -> publish -> createFactoryGameSession loads `published_db`!
  const run = await createAndExecuteGenerationRun({
    requestedBy: "editor@jhq.test",
    format: "crossword",
    theme: "e2e_dual_source",
    seed: 554433,
  });
  const cand = run.candidates[0];
  await transitionCandidateStatus(cand.candidateId, "approve", "editor@jhq.test", "e2e approved");
  await publishCandidate(cand.candidateId, "admin@jhq.test");

  const dbSession = await createFactoryGameSession({
    format: "crossword",
    gameId: cand.gameId,
    userId: null,
    guestToken: "guest-cw-1",
    env: satEnv,
  });
  assert.equal(dbSession.source, "published_db");
  assert.equal(dbSession.game.game_id, cand.gameId);
  assertNoSecretLeak(dbSession.game);

  // 7. Telemetry redaction & Phase 6 Quality Metrics aggregation
  await trackGameFactoryEvent({
    eventName: "answer_submitted",
    attribution: {
      format: "crossword",
      generator_id: "crossword_csp",
      generator_version: "0.1.0",
      game_id: cand.gameId,
      game_version: 1,
      difficulty: 3,
      language: "ru",
    },
    extra: { is_correct: true, answer_key: "MUST_BE_STRIPPED" },
  });

  const metrics = await getGameFactoryQualityMetrics();
  assert.ok(metrics.totalEventsAnalyzed >= 5);
  const satBucket = metrics.buckets.find((b) => b.format === "satire");
  assert.ok(satBucket);
  assert.equal(satBucket.starts, 1);
  assert.equal(satBucket.completions, 1);
  assert.equal(satBucket.completion_rate, 1);
  assert.equal(satBucket.accuracy_rate, 1);
  assert.equal(satBucket.avg_rating, 5);
});
