import test from "node:test";
import assert from "node:assert/strict";
import { CLASSIC_CROSSWORD_PUZZLE } from "../src/lib/crossword-data";
import {
  classicCrosswordAdapter,
  crosswordSessionGrader,
} from "../src/lib/game-factory/adapters/crossword";
import { classicQuizAdapter } from "../src/lib/game-factory/adapters/classic-quiz";
import {
  ALL_GAME_FORMATS,
  formatEnvFlagName,
  getGameFactoryFeatureFlags,
  isGameFormatServerEnabled,
} from "../src/lib/game-factory/feature-flags";
import {
  buildStructuredLogEvent,
  computeRequestFingerprint,
  createIdempotencyRecord,
  normalizeIdempotencyKey,
} from "../src/lib/game-factory/logging";
import {
  defaultGeneratorRegistry,
  FIVE_AI_AGENTS,
  GeneratorRegistry,
  KNOWN_AGENT_ROUTES,
  resolveGeneratorRuntimePolicy,
} from "../src/lib/game-factory/registry";
import {
  assertNoSecretLeak,
  findAnswerValueLeaks,
  findSecretKeyLeaks,
  FORBIDDEN_CLIENT_KEYS,
  getRegisteredSanitizerFormats,
  hasContentSanitizer,
  toClientGamePayload,
  toServerAnswerKey,
} from "../src/lib/game-factory/serializer";
import type { GameDefinition, GameFormat } from "../src/lib/game-factory/types";
import type { ServerQuestionBase } from "../src/lib/game-engine";
import {
  assertNoSyntheticJcwcIds,
  CURATED_CULTURAL_TERMS,
  extractVerifiedPersonIds,
  isSyntheticJcwcId,
  isVerifiedPersonId,
  isVerifiedPersonRef,
  toCulturalTermProvenanceRef,
  validateProvenanceRef,
  type ProvenanceRef,
} from "../src/lib/game-factory/provenance";

test("Classic Crossword adapter produces valid GameDefinition with separated client payload and server answer key", () => {
  const def = classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE);
  assert.equal(def.format, "crossword");
  assert.equal(def.generation.orchestrator_agent, "quest");
  assert.equal(def.content.slots.length, CLASSIC_CROSSWORD_PUZZLE.words.length);
  assert.equal(
    Object.keys(def.answer_key.words).length,
    CLASSIC_CROSSWORD_PUZZLE.words.length
  );

  const clientPayload = toClientGamePayload(def);
  const serverKey = toServerAnswerKey(def);

  assert.equal(serverKey.schema_version, "1.0");
  assertNoSecretLeak(clientPayload);
  assert.deepEqual(findSecretKeyLeaks(clientPayload), []);

  const clientJson = JSON.stringify(clientPayload);
  assert.ok(!clientJson.includes("answer_key"), "client payload must not reference answer_key");
  for (const w of CLASSIC_CROSSWORD_PUZZLE.words) {
    assert.ok(serverKey.answer_key.words[w.id], `missing server answer for ${w.id}`);
    assert.equal(serverKey.answer_key.words[w.id].answer, w.answer);
  }

  // Verify grader works strictly against ServerAnswerKey
  const sample = CLASSIC_CROSSWORD_PUZZLE.words[0];
  const ok = crosswordSessionGrader.grade({
    serverKey,
    submission: { slotId: sample.id, guess: sample.answer.toLowerCase() },
    hintsUsed: 1,
    timeMs: 12000,
  });
  assert.equal(ok.isCorrect, true);
  assert.equal(ok.pointsAwarded, 80);
  assert.ok(ok.feedback.fact);

  const bad = crosswordSessionGrader.grade({
    serverKey,
    submission: { slotId: sample.id, guess: "НЕВЕРНО" },
    hintsUsed: 0,
    timeMs: 5000,
  });
  assert.equal(bad.isCorrect, false);
  assert.equal(bad.pointsAwarded, 0);
  assert.equal(bad.feedback.fact, undefined);
});

test("Classic Quiz adapter delegates to sanitizeQuestionForClient and leaks zero secrets", () => {
  const sampleQuestions: ServerQuestionBase[] = [
    {
      questionId: "JCWC-0065-Q1",
      kind: "choice",
      personId: "JCWC-0065",
      personName: "Альберт Эйнштейн",
      era: "XX век",
      category: "Физика",
      prompt: "Кто сформулировал специальную теорию относительности?",
      options: ["Ньютон", "Эйнштейн", "Максвелл", "Кеплер"],
      correctOptionIndex: 1,
      correctAnswer: "Эйнштейн",
      explanation: "Опубликована в 1905 году.",
      littleKnownFact: "Запатентовал холодильник без мотора.",
      originConfirmation: "Подтверждено",
      maxPoints: 100,
      visualUrl: null,
    },
    {
      questionId: "TL-1",
      kind: "timeline",
      personId: null,
      prompt: "Расставьте мыслителей в хронологическом порядке",
      timelineItems: [
        {
          personId: "JCWC-0030",
          fullName: "Спиноза",
          profession: "Философ",
          eraSortYear: 1632,
          lifespan: "1632–1677",
        },
        {
          personId: "JCWC-0017",
          fullName: "Маймонид",
          profession: "Врач и философ",
          eraSortYear: 1138,
          lifespan: "1138–1204",
        },
      ],
      correctAnswer: "JCWC-0017,JCWC-0030",
      explanation: "Маймонид жил раньше Спинозы.",
      maxPoints: 120,
      visualUrl: null,
    },
  ];

  const def = classicQuizAdapter.toGameDefinition({
    gameId: "JHQ-QZ-TEST-1",
    mode: "classic",
    title: "Тестовая викторина",
    description: "Проверка контракта",
    questions: sampleQuestions,
  });

  // Generated/wrapped quiz defaults to draft (no automatic publication)
  assert.equal(def.publication.status, "draft");
  assert.equal(def.generation.orchestrator_agent, "quest");

  const clientPayload = toClientGamePayload(def);
  const serverKey = toServerAnswerKey(def);

  assertNoSecretLeak(clientPayload);
  const raw = JSON.stringify(clientPayload);
  assert.ok(!raw.includes("correctOptionIndex"));
  assert.ok(!raw.includes("eraSortYear"));
  assert.ok(!raw.includes("1632–1677"));
  assert.ok(!raw.includes("Опубликована в 1905 году"));

  assert.equal(serverKey.answer_key.questions["JCWC-0065-Q1"].correctOptionIndex, 1);
  assert.deepEqual(serverKey.answer_key.questions["TL-1"].timelineOrder, [
    "JCWC-0017",
    "JCWC-0030",
  ]);
});

test("toClientGamePayload enforces strict allowlist, deep clones, and fails closed for missing sanitizers", () => {
  const def = classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE);
  const withExtra = {
    ...def,
    internal_scoring: { formula: "secret" },
    hidden_hints: ["do not send"],
    content: {
      ...def.content,
      secretNested: "drop-me",
      slots: def.content.slots.map((s) => ({
        ...s,
        answer: "SHOULD_BE_DROPPED",
        fact: "SHOULD_BE_DROPPED",
      })),
    },
  };

  const clientPayload = toClientGamePayload(withExtra);
  assert.equal("answer_key" in clientPayload, false);
  assert.equal("internal_scoring" in clientPayload, false);
  assert.equal("hidden_hints" in clientPayload, false);
  assert.equal("provenance" in clientPayload, false);
  assert.equal("secretNested" in (clientPayload.content as unknown as Record<string, unknown>), false);
  assert.equal(
    "answer" in (clientPayload.content.slots[0] as unknown as Record<string, unknown>),
    false
  );
  assert.equal(
    "fact" in (clientPayload.content.slots[0] as unknown as Record<string, unknown>),
    false
  );
  assertNoSecretLeak(clientPayload);

  // Mutating client payload must not mutate original GameDefinition
  clientPayload.content.slots[0].clue = "MUTATED";
  assert.notEqual(def.content.slots[0].clue, "MUTATED");

  // Formats without verified rights/adapters MUST remain fail-closed (`music_quiz` waits for audio_assets rights)
  const unregisteredFormats: GameFormat[] = ["music_quiz"];
  for (const fmt of unregisteredFormats) {
    assert.equal(hasContentSanitizer(fmt), false, `${fmt} should not have a sanitizer yet`);
    const fakeDef: GameDefinition = {
      schema_version: "1.0",
      game_id: `TEST-${fmt}`,
      version: 1,
      format: fmt,
      title: "Unregistered format",
      language: "ru",
      theme: "test",
      description: "Must fail closed",
      difficulty: 2,
      estimated_duration_minutes: 5,
      content: { prompt: "hi" },
      answer_key: { answer: "secret" },
      provenance: { source_ids: [], fact_ids: [] },
      generation: {
        run_id: null,
        generator_id: "test",
        generator_version: "1.0.0",
        orchestrator_agent: "quest",
        model_id: null,
        seed: 1,
        runtime: "local_cpu",
      },
      validation: {
        status: "pending",
        validator_version: "1.0.0",
        checks: [],
      },
      publication: { status: "draft" },
    };
    assert.throws(
      () => toClientGamePayload(fakeDef),
      /MISSING_CONTENT_SANITIZER/,
      `${fmt} must throw when sanitizer missing`
    );
  }

  assert.deepEqual(
    getRegisteredSanitizerFormats().sort(),
    [
      "crossword",
      "cryptic_crossword",
      "detective",
      "logic_puzzle",
      "photo_quiz",
      "quiz",
      "quiz_night",
      "rebus",
      "satire",
      "truth_or_satire",
      "word_search",
    ]
  );
});

test("assertNoSecretLeak catches all verified repo secret keys at any depth and value canary catches answer strings", () => {
  const keysToVerify = [
    "answer_key",
    "correctOptionIndex",
    "isTrue",
    "cells",
    "placed",
    "placements",
    "assignment",
    "solutionCount",
    "normalizedAnswer",
    "alternatives",
    "baseWord",
    "resultChunk",
    "logicHint",
    "logicExplanation",
    "analysisHint",
    "captionAfterSolve",
    "finalResolution",
    "revealPortraitUrl",
    "revealPhotoUrl",
    "revealImageUrl",
    "documentaryFact",
    "originNote",
    "verdictBadge",
    "realityCheck",
    "explanation",
    "eraSortYear",
  ];
  for (const key of keysToVerify) {
    assert.ok(FORBIDDEN_CLIENT_KEYS.has(key), `FORBIDDEN_CLIENT_KEYS missing '${key}'`);
    const nested = { game_id: "T", content: { items: [{ [key]: "leak" }] } };
    assert.deepEqual(findSecretKeyLeaks(nested), [`$.content.items[0].${key}`]);
    assert.throws(() => assertNoSecretLeak(nested), /CLIENT_PAYLOAD_SECRET_LEAK/);
  }

  // Value canary catches normalized Cyrillic ё->е case-insensitive answer leaks
  const def = classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE);
  const leakyDef = {
    ...def,
    description: "Подсказка случайно содержит слово менора прямо здесь",
  };
  assert.deepEqual(
    findAnswerValueLeaks({ description: leakyDef.description }, ["МЕНОРА"]),
    ["МЕНОРА"]
  );
  assert.throws(
    () => toClientGamePayload(leakyDef, { forbiddenValues: ["МЕНОРА"] }),
    /CLIENT_PAYLOAD_VALUE_LEAK/
  );
});

test("GeneratorRegistry enforces 5-agent compatibility, lookup, filtering, and duplicate protection", () => {
  assert.equal(FIVE_AI_AGENTS.length, 5);
  assert.equal(KNOWN_AGENT_ROUTES.size, 21);

  for (const entry of defaultGeneratorRegistry.list()) {
    assert.equal(entry.agent_binding.orchestrator_agent, "quest");
    assert.equal(entry.agent_binding.requires_human_review, true);
    for (const task of entry.agent_binding.agent_tasks) {
      assert.ok(
        KNOWN_AGENT_ROUTES.has(`${task.agent}:${task.task}`),
        `Invalid route ${task.agent}:${task.task} on ${entry.generator_id}`
      );
    }
  }

  const activeCrossword = defaultGeneratorRegistry.list({
    format: "crossword",
    status: "active",
  });
  assert.equal(activeCrossword.length, 1);
  assert.equal(activeCrossword[0].generator_id, "crossword_static_adapter");

  const reg = new GeneratorRegistry([]);
  reg.register({
    generator_id: "test_gen",
    format: "crossword",
    name: "Test",
    version: "1.0.0",
    status: "experimental",
    deterministic: true,
    requires_solver: true,
    description: "Test generator",
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [{ agent: "quest", task: "question-generation", optional: false }],
      requires_model: true,
      allowed_runtimes: ["local_cpu", "kaggle_batch", "hf_provider"],
      require_commercial_license: true,
      requires_human_review: true,
    },
  });
  assert.equal(reg.get("test_gen")?.version, "1.0.0");

  // Duplicate rejected
  assert.throws(
    () =>
      reg.register({
        generator_id: "test_gen",
        format: "crossword",
        name: "Dup",
        version: "1.0.0",
        status: "disabled",
        deterministic: true,
        requires_solver: false,
        description: "Duplicate",
        agent_binding: {
          orchestrator_agent: "quest",
          agent_tasks: [],
          requires_model: false,
          allowed_runtimes: ["local_cpu"],
          require_commercial_license: true,
          requires_human_review: true,
        },
      }),
    /GENERATOR_ALREADY_REGISTERED/
  );

  // Unknown agent route rejected
  assert.throws(
    () =>
      reg.register({
        generator_id: "bad_route_gen",
        format: "crossword",
        name: "Bad",
        version: "1.0.0",
        status: "disabled",
        deterministic: true,
        requires_solver: false,
        description: "Bad route",
        agent_binding: {
          orchestrator_agent: "quest",
          agent_tasks: [{ agent: "quest", task: "nonexistent-task", optional: false }],
          requires_model: false,
          allowed_runtimes: ["local_cpu"],
          require_commercial_license: true,
          requires_human_review: true,
        },
      }),
    /INVALID_AGENT_ROUTE_BINDING/
  );

  // Paid runtime on non-model generator rejected
  assert.throws(
    () =>
      reg.register({
        generator_id: "bad_paid_gen",
        format: "crossword",
        name: "Bad Paid",
        version: "1.0.0",
        status: "disabled",
        deterministic: true,
        requires_solver: false,
        description: "Paid without model",
        agent_binding: {
          orchestrator_agent: "quest",
          agent_tasks: [],
          requires_model: false,
          allowed_runtimes: ["hf_provider"],
          require_commercial_license: true,
          requires_human_review: true,
        },
      }),
    /PAID_RUNTIME_FOR_NON_MODEL_GENERATOR/
  );

  // 4-way paid inference gate & cost priority verification
  const gen = reg.get("test_gen")!;
  const pickLocal = resolveGeneratorRuntimePolicy(gen, {
    useModel: true,
    availableRuntimes: ["hf_provider", "kaggle_batch", "local_cpu"],
    commercialUseAllowed: 1,
  });
  assert.equal(pickLocal.allowed, true);
  assert.equal(pickLocal.selectedRuntime, "local_cpu");
  assert.equal(pickLocal.paidInferenceActive, false);
  assert.equal(pickLocal.autoPublishAllowed, false);

  // Non-commercial license blocked
  const nonComm = resolveGeneratorRuntimePolicy(gen, {
    useModel: true,
    availableRuntimes: ["local_cpu"],
    commercialUseAllowed: 0,
  });
  assert.equal(nonComm.allowed, false);
  assert.equal(nonComm.reason, "COMMERCIAL_LICENSE_REQUIRED");

  // Paid runtime blocked unless ALL 5 conditions (4 gates + explicit per-request approval) hold
  const fullPaidBase = {
    useModel: true,
    availableRuntimes: ["hf_provider" as const],
    commercialUseAllowed: 1 as const,
    hasHfToken: true,
    providerEnabled: true,
    providerPaidApproved: true,
    envAllowPaidInference: true,
    explicitApprovePaid: true,
  };
  assert.equal(resolveGeneratorRuntimePolicy(gen, fullPaidBase).allowed, true);
  assert.equal(resolveGeneratorRuntimePolicy(gen, fullPaidBase).paidInferenceActive, true);
  assert.equal(
    resolveGeneratorRuntimePolicy(gen, { ...fullPaidBase, hasHfToken: false }).reason,
    "PAID_INFERENCE_GATE_BLOCKED"
  );
  assert.equal(
    resolveGeneratorRuntimePolicy(gen, { ...fullPaidBase, providerEnabled: false }).reason,
    "PAID_INFERENCE_GATE_BLOCKED"
  );
  assert.equal(
    resolveGeneratorRuntimePolicy(gen, { ...fullPaidBase, providerPaidApproved: false }).reason,
    "PAID_INFERENCE_GATE_BLOCKED"
  );
  assert.equal(
    resolveGeneratorRuntimePolicy(gen, { ...fullPaidBase, envAllowPaidInference: false }).reason,
    "PAID_INFERENCE_GATE_BLOCKED"
  );
  assert.equal(
    resolveGeneratorRuntimePolicy(gen, { ...fullPaidBase, explicitApprovePaid: false }).reason,
    "PAID_INFERENCE_GATE_BLOCKED"
  );
});

test("Independent per-format feature flags default to false and toggle independently", () => {
  const defaults = getGameFactoryFeatureFlags({});
  for (const fmt of ALL_GAME_FORMATS) {
    assert.equal(defaults[fmt], false, `${fmt} must default to false (legacy preserved)`);
  }

  const env = {
    GF_SERVER_MODES: "crossword,satire",
    [formatEnvFlagName("satire")]: "0",
    [formatEnvFlagName("rebus")]: "1",
  };
  assert.equal(isGameFormatServerEnabled("crossword", env), true);
  assert.equal(isGameFormatServerEnabled("satire", env), false);
  assert.equal(isGameFormatServerEnabled("rebus", env), true);
  assert.equal(isGameFormatServerEnabled("word_search", env), false);
});

test("Structured logging carries traceability fields, redacts secret keys, and idempotency fingerprints are deterministic", () => {
  const entry = buildStructuredLogEvent(
    "info",
    "candidate_validated",
    {
      run_id: "RUN-123",
      candidate_id: "CAND-456",
      generator_id: "crossword_static_adapter",
      generator_version: "1.0.0",
      seed: 42,
      validation_status: "passed",
      format: "crossword",
    },
    {
      note: "ok",
      answer_key: { secret: "LEAK" },
      nested: { placements: [[0, 1]] },
    }
  );
  assert.equal(entry.run_id, "RUN-123");
  assert.equal(entry.candidate_id, "CAND-456");
  assert.equal(entry.generator_version, "1.0.0");
  assert.equal(entry.seed, 42);
  assert.equal(entry.validation_status, "passed");
  assert.equal(entry.data.answer_key, undefined);
  assert.equal((entry.data.nested as Record<string, unknown>).placements, undefined);
  assert.deepEqual(entry.redacted_fields, ["$.answer_key", "$.nested.placements"]);
  assert.deepEqual(findSecretKeyLeaks(entry.data), []);
  assert.ok(!JSON.stringify(entry.data).includes("LEAK"));
  assert.ok(!JSON.stringify(entry.data).includes("answer_key"));
  assert.ok(!JSON.stringify(entry.data).includes("placements"));

  const fpA = computeRequestFingerprint({ b: 2, a: { y: true, x: 1 } });
  const fpB = computeRequestFingerprint({ a: { x: 1, y: true }, b: 2 });
  assert.equal(fpA, fpB);

  const rec = createIdempotencyRecord("generation", "  idem-01:abc  ", { format: "crossword" });
  assert.equal(rec.key, "idem-01:abc");
  assert.equal(normalizeIdempotencyKey("pub_v2.1"), "pub_v2.1");
  assert.throws(() => normalizeIdempotencyKey("a"), /INVALID_IDEMPOTENCY_KEY/);
  assert.throws(() => normalizeIdempotencyKey("bad key!"), /INVALID_IDEMPOTENCY_KEY/);
});

test("Serializer security edge cases: short/one-word answers, nested arrays/objects, unexpected fields, Unicode, metadata/hints/explanations, unknown formats", () => {
  // 1. Short answers (1-3 chars) with Unicode word-token matching (no false positives)
  const shortClean = { description: "В доме жили учёные и работал мастер." };
  assert.deepEqual(findAnswerValueLeaks(shortClean, ["ОМ", "РА"], 4, true), []);
  const shortLeak = { clue: "Древний слог ом встречается в тексте" };
  assert.deepEqual(findAnswerValueLeaks(shortLeak, ["ОМ"], 4, true), ["ОМ"]);
  assert.deepEqual(findAnswerValueLeaks({ clue: "אב" }, ["אב"], 4, true), ["אב"]);

  // 2. One-word answer + case & Unicode normalization (Cyrillic ё/е, NFD vs NFC, Hebrew niqqud & final forms)
  assert.deepEqual(findAnswerValueLeaks({ clue: "вклад нётер в науку" }, ["НЕТЕР"]), ["НЕТЕР"]);
  assert.deepEqual(
    findAnswerValueLeaks({ clue: "Cafe\u0301 theory" }, ["CAFÉ"]),
    ["CAFÉ"]
  );
  // Hebrew with niqqud ("שְׁפִּינוֹזָה") vs plain ("שפינוזה") and final-form normalization ("מנורם" vs "מנורמ")
  assert.deepEqual(
    findAnswerValueLeaks({ clue: "הפילוסוף שְׁפִּינוֹזָה מאמסטרדם" }, ["שפינוזה"]),
    ["שפינוזה"]
  );
  assert.deepEqual(
    findAnswerValueLeaks({ clue: "שם סופי: רמבם" }, ["רמבמ"]),
    ["רמבמ"]
  );

  // 3. Deeply nested objects & arrays: unexpected fields & leaked keys
  const deepLeak = {
    a: [{ b: { c: [{ d: { explanation: "hidden text" } }] } }],
  };
  assert.deepEqual(findSecretKeyLeaks(deepLeak), ["$.a[0].b.c[0].d.explanation"]);
  assert.throws(() => assertNoSecretLeak(deepLeak), /CLIENT_PAYLOAD_SECRET_LEAK/);

  // 4. Primary allowlist boundary drops unexpected fields & metadata BEFORE canary runs
  const quizDef = classicQuizAdapter.toGameDefinition({
    gameId: "JHQ-QZ-SEC-1",
    mode: "detective",
    title: "Проверка утечек",
    description: "Описание без ответа",
    questions: [
      {
        questionId: "SEC-Q1",
        kind: "detective",
        personId: "JCWC-0017",
        era: "XII век",
        category: "Медицина",
        prompt: "Кто написал медицинские трактаты?",
        clues: ["Жил в Кордове и Каире", "Врач династии Саладина"],
        options: ["Раши", "Маймонид", "Спиноза", "Гаон"],
        correctOptionIndex: 1,
        correctAnswer: "Маймонид",
        explanation: "Маймонид — автор «Путеводителя растерянных».",
        maxPoints: 100,
      },
    ],
  });
  const injectedQuizDef = {
    ...quizDef,
    validation: {
      ...quizDef.validation,
      internal_note: "Маймонид",
    },
    content: {
      ...quizDef.content,
      extraTopLevel: "Маймонид",
      questions: [
        {
          ...quizDef.content.questions[0],
          explanation: "Маймонид explanation leak",
          hidden_hints: ["Маймонид secret hint"],
          unexpectedMeta: { leaked: "Маймонид" },
        },
      ],
    },
  };
  // Works even WITHOUT value canary because allowlist sanitizer is primary boundary
  const sanitizedQuiz = toClientGamePayload(injectedQuizDef);
  const q0 = sanitizedQuiz.content.questions[0] as unknown as Record<string, unknown>;
  assert.equal("extraTopLevel" in (sanitizedQuiz.content as unknown as Record<string, unknown>), false);
  assert.equal("explanation" in q0, false);
  assert.equal("hidden_hints" in q0, false);
  assert.equal("unexpectedMeta" in q0, false);
  assert.equal("validation" in sanitizedQuiz, false);
  assert.equal("provenance" in sanitizedQuiz, false);
  assert.equal("answer_key" in sanitizedQuiz, false);
  assertNoSecretLeak(sanitizedQuiz);

  // 5. Answer leakage via public clues / metaLabel / title caught by supplementary value canary
  const leakedInClue = {
    ...quizDef,
    content: {
      ...quizDef.content,
      questions: [
        {
          ...quizDef.content.questions[0],
          clues: ["Подсказка случайно называет Маймонида"],
        },
      ],
    },
  };
  assert.throws(
    () => toClientGamePayload(leakedInClue, { forbiddenValues: ["Маймонид"] }),
    /CLIENT_PAYLOAD_VALUE_LEAK/
  );
  const leakedInMetaLabel = {
    ...quizDef,
    content: {
      ...quizDef.content,
      questions: [
        {
          ...quizDef.content.questions[0],
          metaLabel: "XII век · Маймонид",
        },
      ],
    },
  };
  assert.throws(
    () => toClientGamePayload(leakedInMetaLabel, { forbiddenValues: ["Маймонид"] }),
    /CLIENT_PAYLOAD_VALUE_LEAK/
  );

  // 6. Unknown format (not even in union) fails closed
  const unknownFormatDef = {
    ...quizDef,
    format: "totally_unknown_format" as unknown as GameFormat,
  };
  assert.throws(
    () => toClientGamePayload(unknownFormatDef),
    /MISSING_CONTENT_SANITIZER/
  );
});

test("D8 provenance identity model separates person, riddle, cultural_term, and historical_event and forbids synthetic JCWC IDs", () => {
  // Valid distinct namespaces
  const personRef: ProvenanceRef = {
    id: "JCWC-0017",
    entity_type: "person",
    verification_status: "verified",
    source_citation: "Encyclopaedia Judaica / JCWC verified dossier",
  };
  const riddleRef: ProvenanceRef = {
    id: "JCWC-0017-Q1",
    entity_type: "riddle",
    verification_status: "verified",
    source_citation: "data/all_quiz.json",
  };
  const culturalRef = toCulturalTermProvenanceRef(CURATED_CULTURAL_TERMS[0]);
  const eventRef: ProvenanceRef = {
    id: "EVT-TEMPLE-DESTRUCTION-70",
    entity_type: "historical_event",
    verification_status: "editorial_reviewed",
    source_citation: "Josephus, The Jewish War",
  };
  const unverifiedPersonRef: ProvenanceRef = {
    id: "JCWC-0030",
    entity_type: "person",
    verification_status: "needs_review",
    source_citation: "Draft archival citation",
  };

  for (const r of [personRef, riddleRef, culturalRef, eventRef, unverifiedPersonRef]) {
    assert.doesNotThrow(() => validateProvenanceRef(r));
  }

  // Only verified `person` refs pass isVerifiedPersonRef / extractVerifiedPersonIds
  assert.equal(isVerifiedPersonId("JCWC-0017"), true);
  assert.equal(isVerifiedPersonId("JCWC-CULT-01"), false);
  assert.equal(isVerifiedPersonId("TERM-MENORAH"), false);
  assert.equal(isVerifiedPersonId("EVT-TEMPLE-DESTRUCTION-70"), false);
  assert.equal(isVerifiedPersonRef(personRef), true);
  assert.equal(isVerifiedPersonRef(riddleRef), false);
  assert.equal(isVerifiedPersonRef(culturalRef), false);
  assert.equal(isVerifiedPersonRef(eventRef), false);
  assert.equal(isVerifiedPersonRef(unverifiedPersonRef), false);

  assert.deepEqual(
    extractVerifiedPersonIds([personRef, riddleRef, culturalRef, eventRef, unverifiedPersonRef]),
    ["JCWC-0017"]
  );

  // Synthetic JCWC IDs (like legacy drafts JCWC-CULT-01 / JCWC-CULT-02) are rejected
  assert.equal(isSyntheticJcwcId("JCWC-CULT-01"), true);
  assert.equal(isSyntheticJcwcId("JCWC-CULT-02"), true);
  assert.equal(isSyntheticJcwcId("JCWC-0017"), false);
  assert.equal(isSyntheticJcwcId("JCWC-0017-Q1"), false);
  assert.throws(
    () => assertNoSyntheticJcwcIds(["JCWC-0017", "JCWC-CULT-01", "JCWC-CULT-02"]),
    /SYNTHETIC_JCWC_ID_FORBIDDEN/
  );

  // Cultural terms cannot masquerade as persons (and persons cannot use cultural_term namespace)
  assert.throws(
    () =>
      validateProvenanceRef({
        id: "TERM-MENORAH",
        entity_type: "person",
        verification_status: "verified",
        source_citation: "Jewish Encyclopedia",
      }),
    /INVALID_PERSON_ID/
  );
  assert.throws(
    () =>
      validateProvenanceRef({
        id: "JCWC-0017",
        entity_type: "cultural_term",
        verification_status: "editorial_reviewed",
        source_citation: "JCWC",
      }),
    /INVALID_CULTURAL_TERM_ID/
  );
  assert.throws(
    () =>
      validateProvenanceRef({
        id: "JCWC-CULT-01",
        entity_type: "cultural_term",
        verification_status: "editorial_reviewed",
        source_citation: "Legacy draft",
      }),
    /SYNTHETIC_JCWC_ID_FORBIDDEN/
  );
  assert.throws(
    () =>
      validateProvenanceRef({
        id: "TERM-TORAH",
        entity_type: "cultural_term",
        verification_status: "editorial_reviewed",
        source_citation: "",
      }),
    /source_citation is required/
  );
});
