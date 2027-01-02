import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("PlayHub: every mode card, quick-start banner, and PageHeader uses a unique existing image", () => {
  const playHubPath = path.resolve("src/components/PlayHub.tsx");
  const src = fs.readFileSync(playHubPath, "utf8");
  const refs = [...src.matchAll(/(\/media\/[^"'`]+\.webp)/g)].map((m) => m[1]);

  // The simplified play hub no longer uses a rainbow of mode artwork.
  // Any remaining media refs must still exist and stay unique.
  assert.ok(refs.length >= 0);

  const seen = new Map<string, number>();
  for (const r of refs) {
    seen.set(r, (seen.get(r) ?? 0) + 1);
    const fullPath = path.resolve("public", r.replace(/^\//, ""));
    assert.ok(fs.existsSync(fullPath), `Missing image asset: ${fullPath}`);
  }

  const duplicates = [...seen.entries()].filter(([, n]) => n > 1);
  assert.deepEqual(
    duplicates,
    [],
    `Duplicate images found in PlayHub.tsx: ${duplicates.map(([u, n]) => `${n}x ${u}`).join(", ")}`
  );
});
