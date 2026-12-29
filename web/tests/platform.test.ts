import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { db, gameSessions, persons, quests, riddles, visualAssets, quizNightPacks } from "../src/db";
import { importCoreDatasets } from "../src/lib/importer";
import { createGameSession, submitGameAnswer } from "../src/lib/game-engine";
import { hashPassword, verifyPassword } from "../src/lib/auth";
import { resolveGeoPoint } from "../src/lib/geo-coords";
import { createQuizNightRoom, getRoomSnapshot } from "../src/lib/quiz-night";
import { computeExplorerRank, getPlayerCabinetSummary } from "../src/lib/achievements";

test("1. Core datasets validate cleanly against JSON Schemas and keep new batches in draft", () => {
  const res = importCoreDatasets({ publishVerified: true, actor: "test:suite" });
  assert.equal(res.validationErrors.length, 0);
  assert.ok(res.batchesProcessed.includes("batch_01"));
  assert.ok(res.batchesProcessed.includes("batch_02"));
  assert.ok(res.personsImported >= 200);
  assert.ok(res.riddlesImported >= 600);
  assert.equal(res.questsImported, 20);
  assert.ok(res.visualAssetsImported >= 48);
  assert.ok(res.quizNightPacksImported >= 1);

  // Governance check: every published record must have verificationStatus === 'Подтверждено'
  const pubPersons = db
    .select()
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .all();
  assert.ok(pubPersons.length >= 100);
  assert.ok(pubPersons.every((p) => p.verificationStatus === "Подтверждено"));

  const pubRiddles = db
    .select()
    .from(riddles)
    .where(eq(riddles.publicationStatus, "published"))
    .all();
  assert.ok(pubRiddles.length >= 300);

  const pubQuests = db
    .select()
    .from(quests)
    .where(eq(quests.publicationStatus, "published"))
    .all();
  assert.equal(pubQuests.length, 20);

  const readyVisuals = db
    .select()
    .from(visualAssets)
    .where(eq(visualAssets.publicationStatus, "published"))
    .all();
  assert.ok(readyVisuals.length >= 45);
  for (const v of readyVisuals) {
    assert.equal(v.readinessStatus, "ready");
    assert.ok(
      v.verificationStatus === "verified_archival" ||
        v.verificationStatus === "verified_ai_reconstruction"
    );
  }

  const qnPacks = db.select().from(quizNightPacks).all();
  assert.ok(qnPacks.length >= 1);
});

test("2. Game Engine enforces anti-cheat (no answer leakage) and grades on server", async () => {
  const guestToken = "test-guest-" + Date.now();
  const started = await createGameSession({
    config: { mode: "classic", count: 3 },
    userId: null,
    guestToken,
  });

  assert.equal(started.totalQuestions, 3);
  const clientQ = started.currentQuestion as unknown as Record<string, unknown>;
  assert.equal(clientQ.correctOptionIndex, undefined, "Client must never receive correctOptionIndex");
  assert.equal(clientQ.correctAnswer, undefined, "Client must never receive correctAnswer");
  assert.equal(clientQ.explanation, undefined, "Client must never receive explanation early");

  const ans = await submitGameAnswer({
    sessionId: started.sessionId,
    questionIndex: 0,
    selectedOptionIndex: 0,
    userId: null,
    guestToken,
  });

  assert.equal(typeof ans.isCorrect, "boolean");
  assert.ok(ans.correctAnswer.length > 0);
  assert.ok(ans.explanation.length > 0);
  assert.equal(ans.session.currentIndex, 1);
});

test("3. All 6 game modes start cleanly without errors", async () => {
  const modes = [
    "classic",
    "detective",
    "timeline",
    "who_among_them",
    "geo",
    "pilot_quest",
  ] as const;

  for (const mode of modes) {
    const s = await createGameSession({
      config: { mode, count: 2 },
      userId: null,
      guestToken: `test-mode-${mode}`,
    });
    assert.ok(s.sessionId);
    assert.ok(s.currentQuestion);
  }
});

test("4. Auth scrypt password hashing verifies correctly and rejects wrong passwords", () => {
  const hash = hashPassword("StrongPass!2026");
  assert.ok(hash.includes(":"));
  assert.equal(verifyPassword("StrongPass!2026", hash), true);
  assert.equal(verifyPassword("WrongPass", hash), false);
});

test("5. Quiz Night hides answers on projector/team views until host reveals", async () => {
  const room = await createQuizNightRoom({
    packId: "QUIZ_NIGHT_01",
    title: "QA Verification Room",
    hostUserId: null,
  });

  const screenView = await getRoomSnapshot({
    code: room.code,
    isHost: false,
    teamTokenCookie: null,
  });
  const hostView = await getRoomSnapshot({
    code: room.code,
    isHost: true,
    teamTokenCookie: null,
  });

  assert.ok(screenView);
  assert.ok(hostView);
  assert.equal(screenView.currentQuestion?.answer, null, "Screen must hide answer before reveal");
  assert.ok(
    hostView.currentQuestion?.answer && hostView.currentQuestion.answer.length > 0,
    "Host must see answer key"
  );
});

test("6. Geo coordinate resolver maps all imported personalities to valid coordinates", () => {
  const all = db.select().from(persons).all();
  assert.ok(all.length >= 200);
  for (const p of all) {
    const pt = resolveGeoPoint(p.birthPlace, p.countryRegion);
    assert.ok(pt.lat >= -90 && pt.lat <= 90, `Invalid lat for ${p.id}`);
    assert.ok(pt.lng >= -180 && pt.lng <= 180, `Invalid lng for ${p.id}`);
    if (p.batchId === "batch_01" || p.batchId === "batch_02") {
      assert.ok(
        !(pt.lat === 48.8 && pt.lng === 14.0),
        `Fell back to generic Europe default for ${p.id}: ${p.birthPlace}`
      );
    }
  }
});

test("7. Who-among-them & Detective use curated distractors without lifespan spoilers", async () => {
  const lifespanPattern = /\(\s*(?:ок\.|до н\.|ныне|вторая|первая|\d{3,4}|[IVX]+\s+в\.)/i;
  for (const mode of ["who_among_them", "detective"] as const) {
    const started = await createGameSession({
      config: { mode, count: 5 },
      userId: null,
      guestToken: `test-curated-${mode}-${Date.now()}`,
    });
    assert.ok(started.currentQuestion);
    const opts = started.currentQuestion.options ?? [];
    assert.equal(opts.length, 4, `${mode} must return 4 options`);
    assert.equal(new Set(opts).size, 4, `${mode} options must be unique`);
    for (const opt of opts) {
      assert.equal(
        lifespanPattern.test(opt),
        false,
        `${mode} option must not leak lifespan: ${opt}`
      );
    }
  }
});

test("8. All 12 batches (1,200 personalities) resolve to non-fallback historical geo coordinates", () => {
  const all = db.select().from(persons).all();
  assert.ok(all.length >= 1200, `Expected >=1200 imported persons, got ${all.length}`);
  for (const p of all) {
    const pt = resolveGeoPoint(p.birthPlace, p.countryRegion);
    assert.ok(
      !(pt.lat === 48.8 && pt.lng === 14.0),
      `Personality ${p.id} (${p.birthPlace} | ${p.countryRegion}) fell back to generic coordinate`
    );
    const bpOnly = resolveGeoPoint(p.birthPlace, "");
    assert.ok(
      !(bpOnly.lat === 48.8 && bpOnly.lng === 14.0),
      `Personality ${p.id} (${p.birthPlace}) fell through birthPlace to countryRegion`
    );
  }

  // Regression checks for immigrant birthplaces & historical false-prefix collisions
  const berlinImmigrant = resolveGeoPoint(
    "Берлин, Германская империя (ныне Германия)",
    "Германия / США"
  );
  assert.ok(Math.abs(berlinImmigrant.lat - 52.52) < 0.2, "Berlin birthplace must not map to NYC");

  const babyloniaSage = resolveGeoPoint("Вавилония", "Вавилония / Земля Израиля");
  assert.ok(Math.abs(babyloniaSage.lng - 44.42) < 1.5, "Babylonia must map to Iraq, not Jerusalem");

  const speyerHre = resolveGeoPoint(
    "Шпайер, Священная Римская империя (ныне Германия)",
    "Германия (Священная Римская империя)"
  );
  assert.ok(Math.abs(speyerHre.lat - 49.32) < 0.2, "Speyer in Holy Roman Empire must not map to Rome");

  const wiesbaden = resolveGeoPoint("Висбаден, Германия", "Германия");
  assert.ok(Math.abs(wiesbaden.lng - 8.24) < 0.2, "Wiesbaden must not match Baden in Austria");

  const amsterdamNy = resolveGeoPoint("Амстердам, штат Нью-Йорк, США", "США");
  assert.equal(amsterdamNy.regionGroup, "americas", "Amsterdam, NY must map to americas");

  const oranAlgeria = resolveGeoPoint("Оран, Французский Алжир (ныне Алжир)", "Алжир / Франция");
  assert.ok(Math.abs(oranAlgeria.lng - -0.63) < 0.2, "Oran must map to Oran, not Algiers");
});

test("9. Geo mode generates 4 distinct non-overlapping macro-region options", async () => {
  const started = await createGameSession({
    config: { mode: "geo", count: 12 },
    userId: null,
    guestToken: `test-geo-distinct-${Date.now()}`,
  });

  const stored = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, started.sessionId))
    .get();
  assert.ok(stored);
  const questions = JSON.parse(stored.questionPayloadJson) as Array<{ options: string[] }>;
  assert.equal(questions.length, 12);

  for (const q of questions) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    const germanyVariants = q.options.filter((o) => /герман|прусс/i.test(o));
    assert.ok(
      germanyVariants.length <= 1,
      `Geo options contained multiple Germany synonyms: ${JSON.stringify(q.options)}`
    );
    const iraqVariants = q.options.filter((o) => /вавилон|месопотам|ирак/i.test(o));
    assert.ok(
      iraqVariants.length <= 1,
      `Geo options contained multiple Babylonia/Iraq synonyms: ${JSON.stringify(q.options)}`
    );
  }
});

test("10. Blitz Survival mode enforces 3 lives, speed/combo bonus, timeout loss, and session ownership", async () => {
  const guestToken = `test-blitz-${Date.now()}`;
  const started = await createGameSession({
    config: { mode: "blitz", count: 10 },
    userId: null,
    guestToken,
  });

  assert.equal(started.livesRemaining, 3);
  assert.equal(started.maxLives, 3);
  assert.equal(started.currentQuestion.timeLimitSec, 20);

  // Cross-guest AND logged-in-without-guest-cookie tampering must be rejected with SESSION_FORBIDDEN
  await assert.rejects(
    () =>
      submitGameAnswer({
        sessionId: started.sessionId,
        questionIndex: 0,
        selectedOptionIndex: 0,
        userId: null,
        guestToken: "attacker-guest-token",
      }),
    /SESSION_FORBIDDEN/
  );
  await assert.rejects(
    () =>
      submitGameAnswer({
        sessionId: started.sessionId,
        questionIndex: 0,
        selectedOptionIndex: 0,
        userId: "attacker-logged-in-user-id",
        guestToken: null,
      }),
    /SESSION_FORBIDDEN/
  );

  const stored = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, started.sessionId))
    .get();
  assert.ok(stored);
  const payload = JSON.parse(stored.questionPayloadJson) as Array<{
    personId: string;
    correctOptionIndex: number;
  }>;
  assert.equal(
    new Set(payload.map((q) => q.personId)).size,
    payload.length,
    "Blitz must not repeat the same personality within one session"
  );

  // 1st answer: fast correct answer (2 seconds) -> should earn >100 pts (speed bonus)
  const r0 = await submitGameAnswer({
    sessionId: started.sessionId,
    questionIndex: 0,
    selectedOptionIndex: payload[0].correctOptionIndex,
    timeMs: 2000,
    userId: null,
    guestToken,
  });
  assert.equal(r0.isCorrect, true);
  assert.ok(r0.pointsAwarded > 100, `Expected speed bonus >100, got ${r0.pointsAwarded}`);
  assert.equal(r0.session.livesRemaining, 3);

  // 2nd answer: consecutive fast correct answer -> should earn both speedBonus and comboBonus
  const r1 = await submitGameAnswer({
    sessionId: started.sessionId,
    questionIndex: 1,
    selectedOptionIndex: payload[1].correctOptionIndex,
    timeMs: 2500,
    userId: null,
    guestToken,
  });
  assert.equal(r1.isCorrect, true);
  assert.ok(r1.comboBonus > 0, "Expected positive streak comboBonus on 2nd consecutive hit");

  // 3 mistakes (1 server-enforced overtime >22s even with correct option + 2 wrong choices) -> terminates session early with 0 lives
  const r2 = await submitGameAnswer({
    sessionId: started.sessionId,
    questionIndex: 2,
    selectedOptionIndex: payload[2].correctOptionIndex,
    timeMs: 25000,
    userId: null,
    guestToken,
  });
  assert.equal(r2.isCorrect, false);
  assert.equal(r2.timedOut, true);
  assert.equal(r2.session.livesRemaining, 2);
  assert.equal(r2.session.status, "active");

  const wrong3 = (payload[3].correctOptionIndex + 1) % 4;
  const r3 = await submitGameAnswer({
    sessionId: started.sessionId,
    questionIndex: 3,
    selectedOptionIndex: wrong3,
    userId: null,
    guestToken,
  });
  assert.equal(r3.session.livesRemaining, 1);
  assert.equal(r3.session.status, "active");

  const wrong4 = (payload[4].correctOptionIndex + 1) % 4;
  const r4 = await submitGameAnswer({
    sessionId: started.sessionId,
    questionIndex: 4,
    selectedOptionIndex: wrong4,
    userId: null,
    guestToken,
  });
  assert.equal(r4.isCorrect, false);
  assert.equal(r4.outOfLives, true);
  assert.equal(r4.session.livesRemaining, 0);
  assert.equal(r4.session.status, "completed");
  assert.equal(r4.nextQuestion, null);
});

test("11. Daily Challenge mode is deterministic per UTC date and mixes mechanics including un-sorted Timeline", async () => {
  const s1 = await createGameSession({
    config: { mode: "daily", dailyDate: "2026-12-08" },
    userId: null,
    guestToken: `test-daily-a-${Date.now()}`,
  });
  const s2 = await createGameSession({
    config: { mode: "daily", dailyDate: "2026-12-08" },
    userId: null,
    guestToken: `test-daily-b-${Date.now()}`,
  });
  const sNextDay = await createGameSession({
    config: { mode: "daily", dailyDate: "2026-12-09" },
    userId: null,
    guestToken: `test-daily-c-${Date.now()}`,
  });

  assert.equal(s1.totalQuestions, 7);
  assert.equal(s2.totalQuestions, 7);
  assert.equal(s1.currentQuestion.questionId, s2.currentQuestion.questionId);
  assert.deepEqual(s1.currentQuestion.options, s2.currentQuestion.options);
  assert.notEqual(s1.currentQuestion.questionId, sNextDay.currentQuestion.questionId);

  const row1 = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, s1.sessionId))
    .get();
  const row2 = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, s2.sessionId))
    .get();
  assert.ok(row1 && row2);
  const q1 = JSON.parse(row1.questionPayloadJson) as Array<{
    questionId: string;
    kind: string;
    timelineItems?: Array<{ eraSortYear: number }>;
  }>;
  const q2 = JSON.parse(row2.questionPayloadJson) as Array<{ questionId: string }>;
  assert.deepEqual(
    q1.map((q) => q.questionId),
    q2.map((q) => q.questionId)
  );

  const timelineQ = q1.find((q) => q.kind === "timeline");
  assert.ok(timelineQ && timelineQ.timelineItems && timelineQ.timelineItems.length === 4);
  const years = timelineQ.timelineItems.map((i) => i.eraSortYear);
  const sortedYears = [...years].sort((a, b) => a - b);
  assert.notDeepEqual(years, sortedYears, "Timeline items must not start already sorted");
});

test("12. Achievements, Explorer Ranks, and QUIZ_NIGHT_02 pack verify cleanly", async () => {
  const rank1 = computeExplorerRank(0);
  assert.equal(rank1.level, 1);
  const rankMax = computeExplorerRank(20000);
  assert.equal(rankMax.level, 10);
  assert.equal(rankMax.nextTierXp, null);
  assert.equal(rankMax.title, "Гений (גאון)");

  const guestToken = `test-cabinet-${Date.now()}`;
  const session = await createGameSession({
    config: { mode: "daily", dailyDate: "2026-12-10", count: 2 },
    userId: null,
    guestToken,
  });
  const stored = db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, session.sessionId))
    .get()!;
  const qs = JSON.parse(stored.questionPayloadJson) as Array<{ correctOptionIndex: number }>;

  await submitGameAnswer({
    sessionId: session.sessionId,
    questionIndex: 0,
    selectedOptionIndex: qs[0].correctOptionIndex,
    userId: null,
    guestToken,
  });
  await submitGameAnswer({
    sessionId: session.sessionId,
    questionIndex: 1,
    selectedOptionIndex: qs[1].correctOptionIndex,
    userId: null,
    guestToken,
  });

  const summary = await getPlayerCabinetSummary({ guestToken });
  assert.equal(summary.completedGames, 1);
  assert.equal(summary.accuracyPct, 100);
  assert.ok(summary.cardsCollected >= 1);
  assert.ok(summary.achievements.find((a) => a.id === "first_game")?.unlocked);
  assert.ok(summary.achievements.find((a) => a.id === "daily_chronicler")?.unlocked);

  // Replaying the exact same UTC dailyDate must be flagged dailyAlreadyCompleted and must NOT farm XP/score
  const replay = await createGameSession({
    config: { mode: "daily", dailyDate: "2026-12-10", count: 2 },
    userId: null,
    guestToken,
  });
  assert.equal(replay.dailyAlreadyCompleted, true);
  await submitGameAnswer({
    sessionId: replay.sessionId,
    questionIndex: 0,
    selectedOptionIndex: qs[0].correctOptionIndex,
    userId: null,
    guestToken,
  });
  await submitGameAnswer({
    sessionId: replay.sessionId,
    questionIndex: 1,
    selectedOptionIndex: qs[1].correctOptionIndex,
    userId: null,
    guestToken,
  });
  const afterReplay = await getPlayerCabinetSummary({ guestToken });
  assert.equal(afterReplay.completedGames, 1, "Same-day Daily replay must not double-count completedGames");
  assert.equal(afterReplay.totalScore, summary.totalScore, "Same-day Daily replay must not farm totalScore");
  assert.equal(afterReplay.rank.xp, summary.rank.xp, "Same-day Daily replay must not farm XP");

  const room2 = await createQuizNightRoom({
    packId: "QUIZ_NIGHT_02",
    title: "QA Pack 2 Room",
    hostUserId: null,
  });
  const snap2 = await getRoomSnapshot({ code: room2.code, isHost: false, teamTokenCookie: null });
  assert.ok(snap2);
  assert.equal(snap2.currentQuestion?.answer, null);
});

test("13. «Поле чудес» hides the answer, draws spins on the server, and scores letters/sectors correctly", async () => {
  const { createWheelGame, applyWheelAction, getWheelGame, maskAnswerInText } = await import(
    "../src/lib/wheel-game"
  );
  const { WHEEL_SECTORS, WHEEL_LIVES_PER_ROUND, WHEEL_SOLVE_BONUS, WHEEL_DOUBLE_BASE } = await import(
    "../src/lib/wheel-sectors"
  );
  const idx = (kind: string, value?: number) =>
    WHEEL_SECTORS.findIndex((s) => s.kind === kind && (value === undefined || s.value === value));

  const guestToken = `test-wheel-${Date.now()}`;
  const started = await createWheelGame({ userId: null, guestToken });
  assert.equal(started.totalRounds, 3);
  assert.equal(started.phase, "spin");

  const stored = db.select().from(gameSessions).where(eq(gameSessions.id, started.sessionId)).get()!;
  assert.equal(stored.mode, "wheel");
  const truth = JSON.parse(stored.questionPayloadJson) as {
    rounds: Array<{ answer: string; fullName: string; personId: string }>;
  };

  // Governance: only verified + published persons are used.
  for (const r of truth.rounds) {
    const p = db.select().from(persons).where(eq(persons.id, r.personId)).get()!;
    assert.equal(p.verificationStatus, "Подтверждено");
    assert.equal(p.publicationStatus, "published");
    assert.match(r.answer, /^[А-Я]{5,11}$/);
  }

  // Anti-cheat: nothing secret in the client payload.
  const leakCheck = JSON.stringify(started);
  assert.ok(!leakCheck.includes(truth.rounds[0].personId));
  assert.ok(!leakCheck.includes(truth.rounds[0].fullName));
  assert.ok(started.round.board.every((c) => c === null));
  assert.equal(started.round.reveal, null);
  assert.ok(
    !started.round.hint.achievement
      .split(/\s+/)
      .some((tok) => normalizeForTest(tok) === truth.rounds[0].answer)
  );

  // Ownership
  await assert.rejects(
    () => getWheelGame({ sessionId: started.sessionId, userId: null, guestToken: "intruder" }),
    /SESSION_FORBIDDEN/
  );
  // Phase enforcement: cannot guess a letter before spinning
  await assert.rejects(
    () => applyWheelAction({ sessionId: started.sessionId, userId: null, guestToken, action: { type: "letter", letter: "А" } }),
    /PHASE_MISMATCH/
  );

  const act = (action: Parameters<typeof applyWheelAction>[0]["action"], forceSectorIndex?: number) =>
    applyWheelAction({ sessionId: started.sessionId, userId: null, guestToken, action, forceSectorIndex });

  const answer0 = truth.rounds[0].answer;
  const letters = [...new Set(answer0.split(""))];
  const missing = "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ".split("").filter((l) => !answer0.includes(l));

  // Points sector: 10 × occurrences
  let res = await act({ type: "spin" }, idx("points", 10));
  assert.equal(res.state.phase, "letter");
  const l1 = letters[0];
  const count1 = answer0.split("").filter((c) => c === l1).length;
  res = await act({ type: "letter", letter: l1.toLowerCase() });
  assert.equal(res.state.round.roundScore, 10 * count1);
  assert.equal(res.state.round.board.filter((c) => c === l1).length, count1);
  assert.equal(res.state.phase, "spin");

  // Same letter twice is rejected
  await act({ type: "spin" }, idx("points", 25));
  await assert.rejects(() => act({ type: "letter", letter: l1 }), /LETTER_ALREADY_USED/);
  // Wrong letter costs a life
  res = await act({ type: "letter", letter: missing[0] });
  assert.equal(res.state.round.lives, WHEEL_LIVES_PER_ROUND - 1);
  assert.ok(res.state.round.wrongLetters.includes(missing[0]));

  // Bankrupt wipes round score
  res = await act({ type: "spin" }, idx("bankrupt"));
  assert.equal(res.state.round.roundScore, 0);
  assert.equal(res.state.phase, "spin");

  // Plus: open a chosen hidden position
  res = await act({ type: "spin" }, idx("plus"));
  assert.equal(res.state.phase, "plus");
  const hiddenPos = res.state.round.board.findIndex((c) => c === null);
  res = await act({ type: "open", position: hiddenPos });
  assert.equal(res.state.round.board[hiddenPos], answer0[hiddenPos]);

  // Zero costs a life; second wrong letter then ends the round (3 lives total)
  if (res.state.phase === "spin") {
    res = await act({ type: "spin" }, idx("zero"));
    assert.equal(res.state.round.lives, WHEEL_LIVES_PER_ROUND - 2);
    await act({ type: "spin" }, idx("points", 40));
    res = await act({ type: "letter", letter: missing[1] });
    assert.equal(res.state.round.status, "lost");
    assert.equal(res.state.phase, "round_over");
    assert.equal(res.state.round.reveal?.answer, answer0);
    assert.equal(res.state.totalScore, 0);
    assert.equal(res.state.round.roundScore, 0);
  }

  // Next round
  res = await act({ type: "next" });
  assert.equal(res.state.roundIndex, 1);
  assert.equal(res.state.phase, "spin");
  assert.equal(res.state.round.reveal, null);

  // Double sector: (score + 20·n) × 2
  const answer1 = truth.rounds[1].answer;
  const l2 = answer1[0];
  const n2 = answer1.split("").filter((c) => c === l2).length;
  await act({ type: "spin" }, idx("double"));
  res = await act({ type: "letter", letter: l2 });
  const expectedAfterDouble = WHEEL_DOUBLE_BASE * n2 * 2;
  if (res.state.round.status === "playing") {
    assert.equal(res.state.round.roundScore, expectedAfterDouble);
    // Whole word: bonus per hidden letter + solve bonus, card unlocked
    const hidden = res.state.round.board.filter((c) => c === null).length;
    res = await act({ type: "word", word: ` ${answer1.toLowerCase()} ` });
    assert.equal(res.state.round.status, "won");
    assert.equal(res.state.round.solvedBy, "word");
    assert.equal(res.state.round.roundScore, expectedAfterDouble + hidden * 20 + WHEEL_SOLVE_BONUS);
    assert.equal(res.state.totalScore, res.state.round.roundScore);
    const won = res.events.find((e) => e.type === "round_won");
    assert.ok(won);
  }
  assert.equal(res.state.roundsWon, 1);

  // Round 3: wrong word loses the round and completes the session
  res = await act({ type: "next" });
  const scoreBefore = res.state.totalScore;
  res = await act({ type: "word", word: "НЕВЕРНОСЛОВО" });
  assert.equal(res.state.round.status, "lost");
  assert.equal(res.state.phase, "finished");
  assert.equal(res.state.status, "completed");
  assert.equal(res.state.totalScore, scoreBefore);
  await assert.rejects(() => act({ type: "spin" }), /SESSION_NOT_ACTIVE/);

  const final = db.select().from(gameSessions).where(eq(gameSessions.id, started.sessionId)).get()!;
  assert.equal(final.status, "completed");
  assert.equal(final.correctCount, 1);

  const summary = await getPlayerCabinetSummary({ guestToken });
  const wheelStats = summary.modeStats.find((m) => m.mode === "wheel");
  assert.equal(wheelStats?.gamesCompleted, 1);
  assert.ok(summary.cardsCollected >= 1);

  // Masking helper hides inflected surname forms
  assert.equal(maskAnswerInText("Теория Эйнштейна и Эйнштейну", "ЭЙНШТЕЙН").includes("Эйнштейн"), false);
});

function normalizeForTest(s: string) {
  return s.toUpperCase().replace(/Ё/g, "Е").replace(/[^А-Я]/g, "");
}

test("14. «Поле чудес»: accuracy ≤ 100 %, bounded ×2 chains, guessable words only", async () => {
  const { createWheelGame, applyWheelAction, listWheelCandidates } = await import("../src/lib/wheel-game");
  const { WHEEL_SECTORS, WHEEL_DOUBLE_BASE, WHEEL_DOUBLE_MAX_GAIN, WHEEL_SOLVE_BONUS } = await import(
    "../src/lib/wheel-sectors"
  );
  const doubleIdx = WHEEL_SECTORS.findIndex((s) => s.kind === "double");

  // Content: no genitive place names («из Вормса») and no bare epithets («Старший»).
  const candidates = await listWheelCandidates();
  assert.ok(candidates.length >= 3);
  for (const c of candidates) {
    const tokens = c.fullName.replace(/\(.*?\)/g, " ").trim().split(/\s+/);
    assert.notEqual(tokens.at(-2)?.toLowerCase(), "из", `${c.fullName} → ${c.answer}`);
    assert.ok(!["СТАРШИЙ", "МЛАДШИЙ", "ПЕРВЫЙ", "ПЕРВАЯ", "ПРАВЕДНЫЙ"].includes(c.answer), `${c.fullName} → ${c.answer}`);
  }
  const gillel = candidates.find((c) => c.fullName === "Гиллель Старший");
  if (gillel) assert.equal(gillel.answer, "ГИЛЛЕЛЬ");

  // Win every round by repeatedly hitting «×2» and check the score stays bounded.
  const guestToken = `test-wheel-acc-${Date.now()}`;
  const started = await createWheelGame({ userId: null, guestToken });
  const truth = JSON.parse(
    db.select().from(gameSessions).where(eq(gameSessions.id, started.sessionId)).get()!.questionPayloadJson
  ) as { rounds: Array<{ answer: string }> };

  const act = (action: Parameters<typeof applyWheelAction>[0]["action"], forceSectorIndex?: number) =>
    applyWheelAction({ sessionId: started.sessionId, userId: null, guestToken, action, forceSectorIndex });

  let res: ReturnType<typeof act> | null = null;
  for (let r = 0; r < truth.rounds.length; r++) {
    if (r > 0) await act({ type: "next" });
    const answer = truth.rounds[r].answer;
    let expected = 0;
    for (const letter of [...new Set(answer.split(""))]) {
      await act({ type: "spin" }, doubleIdx);
      const n = answer.split("").filter((c) => c === letter).length;
      const base = expected + WHEEL_DOUBLE_BASE * n;
      expected += WHEEL_DOUBLE_BASE * n + Math.min(base, WHEEL_DOUBLE_MAX_GAIN);
      res = await act({ type: "letter", letter });
    }
    assert.equal(res!.state.round.status, "won");
    assert.equal(res!.state.round.roundScore, expected + WHEEL_SOLVE_BONUS);
    // Linear bound: no exponential growth even with ×2 on every letter.
    assert.ok(res!.state.round.roundScore <= answer.length * (WHEEL_DOUBLE_BASE + WHEEL_DOUBLE_MAX_GAIN) + WHEEL_SOLVE_BONUS);
  }
  assert.equal(res!.state.status, "completed");
  assert.equal(res!.state.roundsWon, truth.rounds.length);
  // Client view is still on the last round after completion.
  assert.equal(res!.state.roundIndex, truth.rounds.length - 1);

  const final = db.select().from(gameSessions).where(eq(gameSessions.id, started.sessionId)).get()!;
  assert.equal(final.currentIndex, final.totalQuestions);
  const summary = await getPlayerCabinetSummary({ guestToken });
  assert.equal(summary.accuracyPct, 100);
  const wheelStats = summary.modeStats.find((m) => m.mode === "wheel");
  assert.equal(wheelStats?.accuracyPct, 100);
});

test("15. Personalities catalog paginates on the server with slim rows and keeps every personality reachable", async () => {
  const { getAllPublishedPersons, queryCatalogPage, CATALOG_PAGE_SIZE } = await import("../src/lib/persons-repo");
  const all = await getAllPublishedPersons();
  assert.ok(all.length >= 100);

  // Walking every page with the default (featured) sort reaches each personality exactly once.
  const seen = new Set<string>();
  for (let offset = 0; offset < all.length; offset += CATALOG_PAGE_SIZE) {
    const page = await queryCatalogPage({ sort: "featured" }, offset, CATALOG_PAGE_SIZE, all);
    assert.equal(page.total, all.length);
    for (const item of page.items) {
      assert.ok(!seen.has(item.id), `duplicate ${item.id}`);
      seen.add(item.id);
    }
  }
  assert.equal(seen.size, all.length);

  // Featured: portraits first.
  const first = await queryCatalogPage({ sort: "featured" }, 0, 120, all);
  const withPortrait = all.filter((p) => p.visual).length;
  assert.ok(first.items.slice(0, Math.min(120, withPortrait)).every((p) => p.visual !== null));

  // Slim rows: no heavy fields, visual reduced to image URLs, achievement capped.
  const row = first.items[0] as unknown as Record<string, unknown>;
  for (const heavy of ["littleKnownFact", "alternativeNames", "cardTagline", "countrySummary", "geoMacroRegion"]) {
    assert.ok(!(heavy in row), `${heavy} should not be shipped`);
  }
  assert.deepEqual(Object.keys(first.items[0].visual ?? {}).sort(), ["isAiReconstruction", "mobileSrc", "thumbSrc"]);
  assert.ok(first.items.every((p) => p.mainAchievement.length <= 220));
  assert.ok(JSON.stringify(await queryCatalogPage({}, 0, CATALOG_PAGE_SIZE, all)).length < 40_000);

  // Filters, search (incl. alternative names) and limits behave like the old client-side filter.
  const era = all[0].era;
  const byEra = await queryCatalogPage({ era }, 0, 120, all);
  assert.equal(byEra.total, all.filter((p) => p.era === era).length);
  assert.ok(byEra.items.every((p) => p.era === era));
  const target = all.find((p) => p.alternativeNames.length > 0) ?? all[0];
  const needle = (target.alternativeNames[0] ?? target.fullName).toLowerCase();
  const found = await queryCatalogPage({ q: needle }, 0, 120, all);
  assert.ok(found.items.some((p) => p.id === target.id));
  const portraitsOnly = await queryCatalogPage({ hasPortrait: true }, 0, 120, all);
  assert.equal(portraitsOnly.total, withPortrait);
  assert.equal((await queryCatalogPage({}, 0, 9999, all)).items.length, Math.min(120, all.length), "limit is capped");
  assert.equal((await queryCatalogPage({}, all.length + 5, 36, all)).items.length, 0);
});

test("16. Map payload round-trips losslessly and is far smaller than plain marker objects", async () => {
  const { getAllPublishedPersons } = await import("../src/lib/persons-repo");
  const { encodeMapItems, decodeMapItems } = await import("../src/lib/map-payload");
  const items = (await getAllPublishedPersons()).map((p) => {
    const geo = resolveGeoPoint(p.birthPlace, p.countryRegion);
    return {
      id: p.id,
      fullName: p.fullName,
      lifespan: p.lifespan,
      birthPlace: p.birthPlace,
      countryRegion: p.countryRegion,
      era: p.era,
      primaryCategory: p.primaryCategory,
      profession: p.profession,
      lat: Math.round(geo.lat * 1000) / 1000,
      lng: Math.round(geo.lng * 1000) / 1000,
      regionGroup: geo.regionGroup,
      visual: p.visual ? { thumbSrc: p.visual.thumbSrc } : null,
    };
  });
  const payload = encodeMapItems(items);
  assert.deepEqual(decodeMapItems(JSON.parse(JSON.stringify(payload))), items);
  assert.equal(payload.rows.length, items.length);
  assert.ok(JSON.stringify(payload).length < JSON.stringify(items).length * 0.8);
  assert.deepEqual(decodeMapItems({ strings: [], rows: [] }), []);

  const { shortProfession, cleanCityLabel } = await import("../src/lib/map-payload");
  assert.equal(shortProfession("физик"), "физик");
  const long = "физик-теоретик, создатель общей теории относительности, лауреат Нобелевской премии по физике 1921 года";
  const short = shortProfession(long);
  assert.ok(short.length <= 65 && short.endsWith("…") && long.startsWith(short.slice(0, -1)));
  assert.equal(cleanCityLabel("Вена (Австрийская империя)"), "Вена");
  assert.equal(cleanCityLabel("Кордова или Лусена"), "Кордова");
});

test("17. Person detail uses point lookups and catalog SQL filters stay consistent", async () => {
  const {
    getAllPublishedPersons,
    getPublishedPersonById,
    getPublishedPersonCount,
    getPublishedPersonIds,
    listPublishedPersons,
    queryCatalogPage,
  } = await import("../src/lib/persons-repo");

  const all = await getAllPublishedPersons();
  assert.ok(all.length >= 100);
  assert.equal(await getPublishedPersonCount(), all.length);
  assert.equal((await getPublishedPersonIds()).length, all.length);

  const sample = all[Math.floor(all.length / 2)];
  const detail = await getPublishedPersonById(sample.id);
  assert.ok(detail);
  assert.equal(detail!.person.id, sample.id);
  assert.equal(detail!.person.fullName, sample.fullName);
  assert.ok(detail!.related.length <= 4);
  assert.ok(detail!.related.every((p) => p.id !== sample.id));
  if (detail!.prevPerson) assert.notEqual(detail!.prevPerson.id, sample.id);
  if (detail!.nextPerson) assert.notEqual(detail!.nextPerson.id, sample.id);

  const era = sample.era;
  const sqlFiltered = await listPublishedPersons({ era, sort: "era_asc" });
  const memoryFiltered = await listPublishedPersons({ era, sort: "era_asc" }, all);
  assert.equal(sqlFiltered.length, memoryFiltered.length);
  assert.deepEqual(
    sqlFiltered.map((p) => p.id),
    memoryFiltered.map((p) => p.id)
  );

  const sqlPage = await queryCatalogPage({ era, sort: "featured" }, 0, 36);
  const memoryPage = await queryCatalogPage({ era, sort: "featured" }, 0, 36, all);
  assert.equal(sqlPage.total, memoryPage.total);
  assert.deepEqual(
    sqlPage.items.map((p) => p.id),
    memoryPage.items.map((p) => p.id)
  );
});

test("18. Health endpoint stays a lightweight DB ping", async () => {
  const { GET } = await import("../src/app/api/health/route");
  const res = await GET();
  assert.equal(res.status, 200);
  const body = (await res.json()) as { status: string; db: { ok: boolean }; stats?: unknown };
  assert.equal(body.status, "ok");
  assert.equal(body.db.ok, true);
  assert.equal(body.stats, undefined);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
});
