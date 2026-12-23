import test from "node:test";
import assert from "node:assert/strict";
import { getCurrentWeeklyParasha } from "../src/lib/rubrics/parasha";
import {
  getWeeklyParashaPacks,
  VAYECHI_30_QUESTIONS,
  VAYECHI_REFERENCE_CARDS,
} from "../src/lib/rubrics/parasha-weekly-30";

test("This week (Shabbat 26 Dec 2026) the live weekly portion is Vayechi", () => {
  const current = getCurrentWeeklyParasha(new Date("2026-12-23T12:00:00Z"));
  assert.equal(current.nameRu, "Ваехи");
  assert.equal(current.nameHe, "ויחי");
  assert.equal(current.bookRu, "Берешит");
  assert.match(current.hebrewDateRu, /тевета 5787/);
});

test("Weekly Parasha exposes exactly one unified 30-question quiz pack without duplicates", () => {
  const current = getCurrentWeeklyParasha(new Date("2026-12-23T12:00:00Z"));
  const packs = getWeeklyParashaPacks(current);

  assert.equal(packs.length, 1, "Expected exactly 1 quiz pack on /parasha");
  assert.equal(packs[0].questions.length, 30, "Expected 30 questions in the weekly quiz pack");
  assert.match(packs[0].title, /Ваехи/);

  const ids = new Set(packs[0].questions.map((q) => q.id));
  assert.equal(ids.size, 30, "All 30 question IDs must be unique");

  for (const q of packs[0].questions) {
    assert.ok(q.imageSrc?.includes("/media/parasha/vayechi/"), `${q.id}: expected Vayechi illustration`);
  }

  assert.equal(VAYECHI_REFERENCE_CARDS.length, 6);
  assert.ok(VAYECHI_REFERENCE_CARDS.some((card) => card.tag === "Афтара"));
});

test("Vayechi page may mention Vayigash only as the preceding Torah portion", () => {
  const vayigashQuestion = VAYECHI_30_QUESTIONS.find((q) => q.id === "vh-02");
  assert.ok(vayigashQuestion?.prompt.includes("Ваигаш"));
  assert.ok(VAYECHI_REFERENCE_CARDS.some((card) => card.summary.includes("Ваигаш")));
  const leftover = VAYECHI_30_QUESTIONS.filter((q) => q.id !== "vh-02" && `${q.prompt} ${q.explanation}`.includes("Ваигаш"));
  assert.equal(leftover.length, 0, "Vayigash should not leak into unrelated Vayechi questions");
});

test("Every Vayechi question has 4 unique options and no extreme answer-length bias", () => {
  assert.equal(VAYECHI_30_QUESTIONS.length, 30);

  for (const q of VAYECHI_30_QUESTIONS) {
    assert.equal(q.options.length, 4, `${q.id}: must have 4 options`);
    assert.ok(
      q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `${q.id}: invalid correctIndex ${q.correctIndex}`
    );

    const uniqueOptions = new Set(q.options.map((o) => o.trim()));
    assert.equal(uniqueOptions.size, 4, `${q.id}: options must be unique and non-empty`);
    for (const opt of q.options) {
      assert.ok(opt.trim().length > 0, `${q.id}: option must not be empty`);
    }

    const correctLen = q.options[q.correctIndex].length;
    const maxDistractorLen = Math.max(
      ...q.options.filter((_, idx) => idx !== q.correctIndex).map((o) => o.length)
    );
    const ratio = correctLen / maxDistractorLen;
    assert.ok(
      ratio <= 1.25,
      `${q.id}: correct option is too long relative to distractors (${correctLen} vs ${maxDistractorLen}, ratio=${ratio.toFixed(2)})`
    );
  }
});

test("Longest option is correct in at most 35% of Vayechi questions", () => {
  let longestIsCorrect = 0;

  for (const q of VAYECHI_30_QUESTIONS) {
    const correctLen = q.options[q.correctIndex].length;
    const maxDistractorLen = Math.max(
      ...q.options.filter((_, idx) => idx !== q.correctIndex).map((o) => o.length)
    );
    if (correctLen > maxDistractorLen) {
      longestIsCorrect++;
    }
  }

  const share = longestIsCorrect / VAYECHI_30_QUESTIONS.length;
  assert.ok(
    share <= 0.35,
    `Longest option is correct in ${longestIsCorrect}/${VAYECHI_30_QUESTIONS.length} (${(share * 100).toFixed(1)}%), expected <= 35%`
  );
});
