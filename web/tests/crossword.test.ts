import test from "node:test";
import assert from "node:assert/strict";
import { CLASSIC_CROSSWORD_PUZZLE } from "../src/lib/crossword-data";
import { ALL_RUBRICS } from "../src/lib/rubrics";

test("Classic Crossword: all 23 words stay in bounds and intersect cleanly without conflicts", () => {
  const { rows, cols, words } = CLASSIC_CROSSWORD_PUZZLE;
  assert.equal(rows, 15);
  assert.equal(cols, 15);
  assert.equal(words.length, 23);

  const ids = new Set<string>();
  const grid = new Map<string, string>();
  let intersections = 0;

  for (const w of words) {
    assert.ok(!ids.has(w.id), `Duplicate word id: ${w.id}`);
    ids.add(w.id);
    assert.ok(w.answer.length >= 3, `${w.id}: answer too short`);
    assert.ok(w.clue.trim().length > 0, `${w.id}: missing clue`);
    assert.ok(w.fact.trim().length > 0, `${w.id}: missing fact`);

    for (let i = 0; i < w.answer.length; i++) {
      const r = w.dir === "H" ? w.row : w.row + i;
      const c = w.dir === "H" ? w.col + i : w.col;
      assert.ok(r >= 0 && r < rows && c >= 0 && c < cols, `${w.id}: cell (${r},${c}) out of bounds`);

      const ch = w.answer[i].toUpperCase().replace("Ё", "Е");
      assert.match(ch, /^[А-Я]$/, `${w.id}: invalid Cyrillic letter "${ch}"`);

      const k = `${r},${c}`;
      if (grid.has(k)) {
        assert.equal(grid.get(k), ch, `${w.id}: intersection conflict at (${r},${c})`);
        intersections++;
      } else {
        grid.set(k, ch);
      }
    }
  }

  assert.ok(intersections >= 20, `Expected rich grid intersections, got ${intersections}`);
});

test("ALL_RUBRICS: includes classic crossword and all 6 new puzzle modes with unique slugs and hrefs", () => {
  assert.equal(ALL_RUBRICS.length, 17);

  const slugs = new Set(ALL_RUBRICS.map((r) => r.slug));
  const hrefs = new Set(ALL_RUBRICS.map((r) => r.href));
  assert.equal(slugs.size, ALL_RUBRICS.length, "All rubric slugs must be unique");
  assert.equal(hrefs.size, ALL_RUBRICS.length, "All rubric hrefs must be unique");

  const requiredHrefs = [
    "/crossword",
    "/play?mode=cryptic_crossword",
    "/play?mode=word_search",
    "/play?mode=rebus",
    "/play?mode=investigation",
    "/play?mode=satire",
    "/play?mode=truth_or_satire",
    "/parasha",
  ];
  for (const href of requiredHrefs) {
    assert.ok(hrefs.has(href), `Missing rubric link: ${href}`);
  }
});
