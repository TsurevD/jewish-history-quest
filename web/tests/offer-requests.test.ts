import test from "node:test";
import assert from "node:assert/strict";
import { validateOfferRequest, offerRequestsToCsv } from "../src/lib/offer-requests";
import { preferStarterRiddles, STARTER_RIDDLE_IDS } from "../src/lib/starter-riddles";
import { PHOTO_QUIZ_PACKS } from "../src/lib/photo-quizzes";

test("offer request validation accepts email or phone and rejects junk", () => {
  const ok = validateOfferRequest({
    kind: "pro",
    name: "Дана",
    contact: "dana@example.com",
    organization: "Школа",
    message: "Хотим попробовать",
    companyWebsite: "",
  });
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.honeypot, false);

  const phone = validateOfferRequest({
    kind: "quiz-night",
    name: "Лея",
    contact: "+972 50 123 4567",
  });
  assert.equal(phone.ok, true);
  if (phone.ok) assert.equal(phone.value.kind, "quiz_night");

  const bad = validateOfferRequest({ kind: "pro", name: "А", contact: "нет" });
  assert.equal(bad.ok, false);

  const trap = validateOfferRequest({
    kind: "pro",
    name: "Бот",
    contact: "bot@example.com",
    companyWebsite: "https://spam.example",
  });
  assert.equal(trap.ok, true);
  if (trap.ok) assert.equal(trap.honeypot, true);
});

test("offer request csv escapes quotes", () => {
  const csv = offerRequestsToCsv([
    {
      id: "1",
      kind: "pro",
      name: 'Дана "тест"',
      contact: "a@b.c",
      organization: "",
      message: "ok",
      createdAt: "2027-01-02T00:00:00.000Z",
    },
  ]);
  assert.match(csv, /"Дана ""тест"""/);
});

test("starter riddles are preferred in catalog order", () => {
  assert.ok(STARTER_RIDDLE_IDS.length >= 12);
  const pool = [
    { riddleId: "other" },
    { riddleId: STARTER_RIDDLE_IDS[1] },
    { riddleId: STARTER_RIDDLE_IDS[0] },
  ];
  const ordered = preferStarterRiddles(pool);
  assert.equal(ordered[0].riddleId, STARTER_RIDDLE_IDS[0]);
  assert.equal(ordered[1].riddleId, STARTER_RIDDLE_IDS[1]);
});

test("photo quiz captions no longer contain empty brackets or jpg paths", () => {
  for (const pack of PHOTO_QUIZ_PACKS) {
    assert.match(pack.coverSrc, /\.webp$/);
    for (const question of pack.questions) {
      assert.match(question.imageSrc, /\.webp$/);
      const blob = [question.prompt, question.imageAlt, question.explanation, ...question.options].join("\n");
      assert.equal(blob.includes("()"), false, question.id);
    }
  }
});
