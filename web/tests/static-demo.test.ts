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
