import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GA_MEASUREMENT_ID,
  gaEvent,
  personIdFromPath,
  resolveGaMeasurementId,
  sanitizeGaParams,
} from "../src/lib/gtag";

test("GA4: measurement id defaults to the project property and can be overridden or disabled", () => {
  assert.equal(DEFAULT_GA_MEASUREMENT_ID, "G-LW09N0F4BZ");
  assert.equal(resolveGaMeasurementId(undefined), "G-LW09N0F4BZ");
  assert.equal(resolveGaMeasurementId("  g-abc123xyz  "), "G-ABC123XYZ");
  assert.equal(resolveGaMeasurementId(""), null);
  assert.equal(resolveGaMeasurementId("off"), null);
  assert.equal(resolveGaMeasurementId("OFF"), null);
  // Anything that is not a GA4 id (and could break the inline init script) is refused.
  assert.equal(resolveGaMeasurementId("UA-12345-1"), null);
  assert.equal(resolveGaMeasurementId("G-ABC');alert(1);//"), null);
});

test("GA4: event params are cleaned and clamped to GA4 limits", () => {
  const out = sanitizeGaParams({
    game_mode: "blitz",
    score: 7,
    is_correct: false,
    empty_null: null,
    empty_undef: undefined,
    not_finite: Number.NaN,
    "bad-key name": "x",
    "1starts_with_digit": "y",
    long_value: "я".repeat(150),
  });
  assert.deepEqual(Object.keys(out).sort(), ["bad_key_name", "game_mode", "is_correct", "long_value", "score"]);
  assert.equal(out.is_correct, false);
  assert.equal(out.score, 7);
  assert.equal((out.long_value as string).length, 100);

  const many: Record<string, number> = {};
  for (let i = 0; i < 40; i++) many[`p${i}`] = i;
  assert.equal(Object.keys(sanitizeGaParams(many)).length, 25);
  assert.deepEqual(sanitizeGaParams(), {});
  assert.equal(Object.keys(sanitizeGaParams({ ["k".repeat(60)]: 1 }))[0].length, 40);
});

test("GA4: personality card URLs are recognised for card_opened", () => {
  assert.equal(personIdFromPath("/personalities/JHQ-0001"), "JHQ-0001");
  assert.equal(personIdFromPath("/personalities/JHQ-0001/"), "JHQ-0001");
  assert.equal(personIdFromPath("/personalities/%D0%90%D0%B1"), "Аб");
  assert.equal(personIdFromPath("/personalities/%E0%A4%A"), "%E0%A4%A");
  assert.equal(personIdFromPath("/personalities"), null);
  assert.equal(personIdFromPath("/personalities/"), null);
  assert.equal(personIdFromPath("/personalities/a/b"), null);
  assert.equal(personIdFromPath("/play"), null);
  assert.equal(personIdFromPath(null), null);
});

test("GA4: gaEvent is a safe no-op on the server", () => {
  assert.doesNotThrow(() => gaEvent("game_started", { game_mode: "classic" }));
});
