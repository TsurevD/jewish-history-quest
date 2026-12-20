import test from "node:test";
import assert from "node:assert/strict";
import { getCurrentWeeklyParasha } from "../src/lib/rubrics/parasha";
import {
  getWeeklyParashaPacks,
  VAYIGASH_30_QUESTIONS,
} from "../src/lib/rubrics/parasha-weekly-30";

test("Weekly Parasha exposes exactly one unified 30-question quiz pack without duplicates", () => {
  const current = getCurrentWeeklyParasha();
  const packs = getWeeklyParashaPacks(current);

  assert.equal(packs.length, 1, "Expected exactly 1 quiz pack on /parasha");
  assert.equal(packs[0].questions.length, 30, "Expected 30 questions in the weekly quiz pack");

  const ids = new Set(packs[0].questions.map((q) => q.id));
  assert.equal(ids.size, 30, "All 30 question IDs must be unique");
});

test("Every Vayigash question has 4 unique options and no extreme answer-length bias", () => {
  assert.equal(VAYIGASH_30_QUESTIONS.length, 30);

  for (const q of VAYIGASH_30_QUESTIONS) {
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

test("Longest option is correct in at most 35% of Vayigash questions", () => {
  let longestIsCorrect = 0;

  for (const q of VAYIGASH_30_QUESTIONS) {
    const correctLen = q.options[q.correctIndex].length;
    const maxDistractorLen = Math.max(
      ...q.options.filter((_, idx) => idx !== q.correctIndex).map((o) => o.length)
    );
    if (correctLen > maxDistractorLen) {
      longestIsCorrect++;
    }
  }

  const share = longestIsCorrect / VAYIGASH_30_QUESTIONS.length;
  assert.ok(
    share <= 0.35,
    `Longest option is correct in ${longestIsCorrect}/${VAYIGASH_30_QUESTIONS.length} (${(share * 100).toFixed(1)}%), expected <= 35%`
  );
});
