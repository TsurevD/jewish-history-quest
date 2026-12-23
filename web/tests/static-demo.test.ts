import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

test("static demo bundle contains a browsable subset of published personalities", () => {
  const result = spawnSync("node", ["scripts/build-static-demo-data.mjs"], {
    cwd: WEB_ROOT,
    encoding: "utf8",
    env: { ...process.env, STATIC_DEMO_PERSON_COUNT: "400" },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);

  const bundlePath = path.join(WEB_ROOT, "public", "demo-data", "bundle.json");
  const bundle = JSON.parse(fs.readFileSync(bundlePath, "utf8")) as {
    personCount: number;
    riddleCount: number;
    persons: Array<{ id: string; fullName: string; detailedBiography: string; visual: unknown }>;
    riddles: Array<{ personId: string; options: string[] }>;
  };

  assert.equal(bundle.personCount, 400);
  assert.equal(bundle.persons.length, 400);
  assert.ok(bundle.riddleCount >= 1000, `expected >=1000 riddles, got ${bundle.riddleCount}`);
  assert.ok(bundle.persons.every((p) => /^JCWC-\d{4}$/.test(p.id) && p.fullName && p.detailedBiography));
  assert.ok(bundle.persons.some((p) => p.visual), "demo subset should include portraits");
  assert.ok(bundle.riddles.every((r) => r.options.length === 4));
});

test("static demo client payloads stay split and smaller than the SSR bundle", () => {
  const demoDir = path.join(WEB_ROOT, "public", "demo-data");
  const bundlePath = path.join(demoDir, "bundle.json");
  const catalogPath = path.join(demoDir, "catalog.json");
  const playPath = path.join(demoDir, "play.json");
  const riddlesPath = path.join(demoDir, "riddles.json");
  const personsDir = path.join(demoDir, "persons");

  assert.ok(fs.existsSync(catalogPath), "catalog.json is required for catalog/search");
  assert.ok(fs.existsSync(playPath), "play.json is required for quiz and wheel modes");
  assert.ok(fs.existsSync(riddlesPath), "riddles.json is required for quiz modes");
  assert.ok(fs.existsSync(personsDir), "per-person detail files are required");

  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as {
    personCount: number;
    items: Array<{ id: string; fullName: string; visual: unknown; mainAchievement: string }>;
  };
  const play = JSON.parse(fs.readFileSync(playPath, "utf8")) as {
    personCount: number;
    persons: Array<{ id: string; detectiveClues: string[]; detailedBiography?: string }>;
    riddles?: unknown[];
  };
  const riddles = JSON.parse(fs.readFileSync(riddlesPath, "utf8")) as {
    riddleCount: number;
    riddles: unknown[];
  };

  assert.equal(catalog.personCount, 400);
  assert.equal(catalog.items.length, 400);
  assert.ok(catalog.items.every((item) => item.id && item.fullName && item.mainAchievement));
  assert.equal(play.personCount, 400);
  assert.equal(play.riddles, undefined);
  assert.ok(riddles.riddleCount >= 1000);
  assert.equal(riddles.riddles.length, riddles.riddleCount);
  assert.ok(play.persons.every((person) => person.detectiveClues.length >= 0 && person.detailedBiography === undefined));

  const sampleId = catalog.items[0].id;
  const detail = JSON.parse(fs.readFileSync(path.join(personsDir, `${sampleId}.json`), "utf8")) as {
    person: { id: string; detailedBiography: string };
  };
  assert.equal(detail.person.id, sampleId);
  assert.ok(detail.person.detailedBiography.length > 40);

  const bundleKb = fs.statSync(bundlePath).size / 1024;
  const catalogKb = fs.statSync(catalogPath).size / 1024;
  const playKb = fs.statSync(playPath).size / 1024;
  const riddlesKb = fs.statSync(riddlesPath).size / 1024;
  assert.ok(catalogKb < 450, `catalog.json should stay small, got ${catalogKb.toFixed(1)} KB`);
  assert.ok(playKb < 1200, `play.json should stay under 1.2 MB, got ${playKb.toFixed(1)} KB`);
  assert.ok(riddlesKb < 2500, `riddles.json should stay under 2.5 MB, got ${riddlesKb.toFixed(1)} KB`);
  assert.ok(catalogKb + playKb < bundleKb, "split client payloads should beat the monolithic bundle");
});

test("static demo client API no longer downloads the full SSR bundle", () => {
  const source = fs.readFileSync(path.join(WEB_ROOT, "src", "lib", "static-demo", "client-api.ts"), "utf8");
  assert.equal(source.includes("/demo-data/bundle.json"), false);
  assert.ok(source.includes("/demo-data/catalog.json"));
  assert.ok(source.includes("/demo-data/play.json"));
  assert.ok(source.includes("/demo-data/riddles.json"));
});
