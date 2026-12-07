import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { db, persons, quests, riddles, visualAssets, quizNightPacks } from "../src/db";
import { importCoreDatasets } from "../src/lib/importer";
import { createGameSession, submitGameAnswer } from "../src/lib/game-engine";
import { hashPassword, verifyPassword } from "../src/lib/auth";
import { resolveGeoPoint } from "../src/lib/geo-coords";
import { createQuizNightRoom, getRoomSnapshot } from "../src/lib/quiz-night";

test("1. Core datasets validate cleanly against JSON Schemas and seed expected counts", () => {
  const res = importCoreDatasets({ publishVerified: true, actor: "test:suite" });
  assert.equal(res.validationErrors.length, 0);
  assert.equal(res.personsImported, 100);
  assert.equal(res.riddlesImported, 300);
  assert.equal(res.questsImported, 20);
  assert.equal(res.visualAssetsImported, 48);
  assert.equal(res.quizNightPacksImported, 1);

  const pubPersons = db
    .select()
    .from(persons)
    .where(eq(persons.publicationStatus, "published"))
    .all();
  assert.equal(pubPersons.length, 100);

  const pubRiddles = db
    .select()
    .from(riddles)
    .where(eq(riddles.publicationStatus, "published"))
    .all();
  assert.equal(pubRiddles.length, 300);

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
  assert.equal(qnPacks.length, 1);
});

test("2. Game Engine enforces anti-cheat (no answer leakage) and grades on server", () => {
  const guestToken = "test-guest-" + Date.now();
  const started = createGameSession({
    config: { mode: "classic", count: 3 },
    userId: null,
    guestToken,
  });

  assert.equal(started.totalQuestions, 3);
  const clientQ = started.currentQuestion as unknown as Record<string, unknown>;
  assert.equal(clientQ.correctOptionIndex, undefined, "Client must never receive correctOptionIndex");
  assert.equal(clientQ.correctAnswer, undefined, "Client must never receive correctAnswer");
  assert.equal(clientQ.explanation, undefined, "Client must never receive explanation early");

  const ans = submitGameAnswer({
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

test("3. All 6 game modes start cleanly without errors", () => {
  const modes = [
    "classic",
    "detective",
    "timeline",
    "who_among_them",
    "geo",
    "pilot_quest",
  ] as const;

  for (const mode of modes) {
    const s = createGameSession({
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

test("5. Quiz Night hides answers on projector/team views until host reveals", () => {
  const room = createQuizNightRoom({
    packId: "QUIZ_NIGHT_01",
    title: "QA Verification Room",
    hostUserId: null,
  });

  const screenView = getRoomSnapshot({
    code: room.code,
    isHost: false,
    teamTokenCookie: null,
  });
  const hostView = getRoomSnapshot({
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

test("6. Geo coordinate resolver maps all 100 published personalities to valid coordinates", () => {
  const all = db.select().from(persons).all();
  assert.equal(all.length, 100);
  for (const p of all) {
    const pt = resolveGeoPoint(p.birthPlace, p.countryRegion);
    assert.ok(pt.lat >= -90 && pt.lat <= 90, `Invalid lat for ${p.id}`);
    assert.ok(pt.lng >= -180 && pt.lng <= 180, `Invalid lng for ${p.id}`);
  }
});
