import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { inArray } from "drizzle-orm";
import { db, persons } from "../src/db";
import {
  CRYPTIC_CROSSWORD_PACKS,
  generateWordSearchGrid,
  WORD_SEARCH_PACKS,
} from "../src/lib/word-puzzles-data";
import {
  INVESTIGATION_CASES,
  REBUS_PUZZLES,
} from "../src/lib/detective-rebus-data";
import { SATIRE_CARDS } from "../src/lib/satire-data";
import { TRUTH_OR_SATIRE_ITEMS } from "../src/lib/truth-satire-data";
import { VISUAL_CLUE_MYSTERIES } from "../src/lib/visual-mysteries-data";

test("Tafzoret (Word Search): all 3 packs place 100% of words cleanly across multiple seeds", () => {
  for (const pack of WORD_SEARCH_PACKS) {
    for (const offset of [0, 1, 2]) {
      const gen = generateWordSearchGrid(pack, offset);
      assert.equal(gen.grid.length, pack.size, `${pack.id}: wrong row count`);
      assert.equal(
        gen.placed.length,
        pack.words.length,
        `${pack.id} (seed +${offset}): placed ${gen.placed.length}/${pack.words.length}`
      );
      for (const pw of gen.placed) {
        const letters = pw.cells.map(({ r, c }) => gen.grid[r][c]).join("");
        assert.equal(letters, pw.word, `${pack.id}: grid mismatch for ${pw.word}`);
      }
    }
  }
});

test("Tashbetz Higayon (Cryptic Crossword): all 3 packs have zero intersection conflicts & valid JCWC IDs", async () => {
  const allIds = new Set<string>();
  for (const pack of CRYPTIC_CROSSWORD_PACKS) {
    const grid = new Map<string, string>();
    for (const cl of pack.clues) {
      allIds.add(cl.personId);
      const chars = Array.from(cl.answer);
      chars.forEach((ch, i) => {
        const r = cl.row + (cl.dir === "down" ? i : 0);
        const c = cl.col + (cl.dir === "across" ? i : 0);
        assert.ok(r >= 0 && r < pack.rows && c >= 0 && c < pack.cols, `${pack.id}: ${cl.answer} out of bounds`);
        const k = `${r},${c}`;
        if (grid.has(k)) {
          assert.equal(grid.get(k), ch, `${pack.id}: intersection conflict at ${k}`);
        }
        grid.set(k, ch);
      });
    }
  }
  for (const pack of WORD_SEARCH_PACKS) {
    for (const w of pack.words) allIds.add(w.personId);
  }

  const found = await db
    .select({ id: persons.id })
    .from(persons)
    .where(inArray(persons.id, Array.from(allIds)))
    .all();
  assert.equal(
    found.length,
    allIds.size,
    `Every referenced JCWC ID must exist in DB (${found.length}/${allIds.size})`
  );
});

test("Detective Investigation: all cases have valid JCWC IDs, verdict indices, and existing media files", async () => {
  assert.ok(INVESTIGATION_CASES.length >= 3, "Expected at least 3 investigation cases");
  const ids = new Set<string>();
  const assetsRoot = path.resolve(process.cwd(), "..", "assets");

  for (const c of INVESTIGATION_CASES) {
    ids.add(c.personId);
    assert.ok(c.documents.length >= 2, `${c.id}: expected >=2 documents`);
    assert.ok(c.photos.length >= 1, `${c.id}: expected >=1 photo evidence`);
    assert.ok(c.witnesses.length >= 2, `${c.id}: expected >=2 witnesses`);
    assert.ok(c.questions.length >= 3, `${c.id}: expected >=3 verdict questions`);

    for (const q of c.questions) {
      assert.ok(
        q.correctIndex >= 0 && q.correctIndex < q.options.length,
        `${c.id}/${q.id}: invalid correctIndex ${q.correctIndex}`
      );
    }

    const mediaUrls = [c.revealPortraitUrl, ...c.photos.map((p) => p.imageUrl)];
    for (const url of mediaUrls) {
      assert.ok(url.startsWith("/media/"), `${c.id}: unexpected media url ${url}`);
      const rel = url.replace(/^\/media\//, "");
      const fullPath = path.join(assetsRoot, ...rel.split("/"));
      assert.ok(fs.existsSync(fullPath), `${c.id}: missing media file on disk: ${fullPath}`);
    }
  }

  const found = await db
    .select({ id: persons.id })
    .from(persons)
    .where(inArray(persons.id, Array.from(ids)))
    .all();
  assert.equal(
    found.length,
    ids.size,
    `Every investigation JCWC ID must exist in DB (${found.length}/${ids.size})`
  );
});

test("Visual Rebuses: all 10 rebuses mathematically decode to exact answer & have valid JCWC IDs", async () => {
  assert.ok(REBUS_PUZZLES.length >= 10, "Expected at least 10 rebuses");
  const ids = new Set<string>();

  for (const r of REBUS_PUZZLES) {
    ids.add(r.personId);
    const decoded = r.tiles
      .map((t) => t.resultChunk ?? "")
      .join("")
      .toUpperCase()
      .replace(/Ё/g, "Е");
    const expected = r.answer.toUpperCase().replace(/Ё/g, "Е");
    assert.equal(
      decoded,
      expected,
      `${r.id}: tiles decode to "${decoded}" but expected "${expected}"`
    );
  }

  const found = await db
    .select({ id: persons.id })
    .from(persons)
    .where(inArray(persons.id, Array.from(ids)))
    .all();
  assert.equal(
    found.length,
    ids.size,
    `Every rebus JCWC ID must exist in DB (${found.length}/${ids.size})`
  );
});

test("Documentary Satire & Caricatures: all 10 cards have unique art, valid options, sources, existing media & verified JCWC IDs", async () => {
  assert.ok(SATIRE_CARDS.length >= 10, "Expected at least 10 satire cards");
  const ids = new Set<string>();
  const artIds = new Set<string>();
  const publicRoot = path.resolve(process.cwd(), "public");

  for (const card of SATIRE_CARDS) {
    ids.add(card.personId);
    assert.ok(!artIds.has(card.artId), `Duplicate artId ${card.artId}`);
    artIds.add(card.artId);
    assert.ok(
      card.correctIndex >= 0 && card.correctIndex < card.options.length,
      `${card.id}: invalid correctIndex ${card.correctIndex}`
    );
    assert.equal(
      card.options[card.correctIndex],
      card.personName,
      `${card.id}: correct option must match personName`
    );
    assert.ok(card.sources.length >= 2, `${card.id}: expected >=2 sources`);
    assert.ok(card.hints.length === 2, `${card.id}: expected 2 hints`);

    for (const url of [card.caricatureImageUrl, card.revealPhotoUrl]) {
      if (!url) continue;
      assert.ok(url.startsWith("/media/"), `${card.id}: unexpected media url ${url}`);
      const rel = url.replace(/^\//, "");
      const fullPath = path.join(publicRoot, ...rel.split("/"));
      assert.ok(fs.existsSync(fullPath), `${card.id}: missing media file on disk: ${fullPath}`);
    }
  }

  const found = await db
    .select({ id: persons.id })
    .from(persons)
    .where(inArray(persons.id, Array.from(ids)))
    .all();
  assert.equal(
    found.length,
    ids.size,
    `Every satire JCWC ID must exist in DB (${found.length}/${ids.size})`
  );
});

test("Truth or Satire: 12 balanced feuilletons (6 truth / 6 myth) with sources & verified JCWC IDs", async () => {
  assert.ok(TRUTH_OR_SATIRE_ITEMS.length >= 12, "Expected at least 12 truth-or-satire items");
  const ids = new Set<string>();
  let trueCount = 0;
  let falseCount = 0;

  for (const item of TRUTH_OR_SATIRE_ITEMS) {
    ids.add(item.personId);
    if (item.isTrue) trueCount++;
    else falseCount++;
    assert.ok(item.sources.length >= 2, `${item.id}: expected >=2 sources`);
    assert.ok(item.realityCheck.length >= 40, `${item.id}: expected substantive realityCheck`);
  }

  assert.ok(trueCount >= 5 && falseCount >= 5, `Expected balanced mix (got ${trueCount}T/${falseCount}F)`);

  const found = await db
    .select({ id: persons.id })
    .from(persons)
    .where(inArray(persons.id, Array.from(ids)))
    .all();
  assert.equal(
    found.length,
    ids.size,
    `Every truth_or_satire JCWC ID must exist in DB (${found.length}/${ids.size})`
  );
});

test("Visual Clue Mysteries (Who Am I): 50 dossiers with 5 cropped clues, existing media & verified JCWC IDs", async () => {
  assert.equal(VISUAL_CLUE_MYSTERIES.length, 50, `Expected exactly 50 visual clue mysteries, got ${VISUAL_CLUE_MYSTERIES.length}`);
  const ids = new Set<string>();
  const publicRoot = path.resolve(process.cwd(), "public");

  for (const m of VISUAL_CLUE_MYSTERIES) {
    ids.add(m.personId);
    assert.equal(m.clues.length, 5, `${m.id}: expected 5 progressive clues`);
    assert.ok(m.correctIndex >= 0 && m.correctIndex < m.options.length, `${m.id}: invalid correctIndex`);
    assert.equal(m.options[m.correctIndex], m.personName, `${m.id}: correct option must match personName`);
    assert.ok(m.sources.length >= 2, `${m.id}: expected >=2 sources`);

    const urls = [m.revealImageUrl, ...m.clues.map((c) => c.imageUrl)];
    for (const url of urls) {
      assert.ok(url.startsWith("/media/"), `${m.id}: unexpected url ${url}`);
      const fullPath = path.join(publicRoot, ...url.replace(/^\//, "").split("/"));
      assert.ok(fs.existsSync(fullPath), `${m.id}: missing media file on disk: ${fullPath}`);
    }
  }

  const found = await db
    .select({ id: persons.id })
    .from(persons)
    .where(inArray(persons.id, Array.from(ids)))
    .all();
  assert.equal(
    found.length,
    ids.size,
    `Every visual mystery JCWC ID must exist in DB (${found.length}/${ids.size})`
  );
});
