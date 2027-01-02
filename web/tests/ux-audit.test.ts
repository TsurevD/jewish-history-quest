import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { STARTER_QUESTIONS } from "../src/lib/home-content";
import { PHOTO_QUIZ_PACKS } from "../src/lib/photo-quizzes";
import { INVENTIONS_QUIZZES } from "../src/lib/rubrics/inventions";

const WEB_ROOT = process.cwd().endsWith("web") ? process.cwd() : path.join(process.cwd(), "web");

function read(rel: string) {
  return fs.readFileSync(path.join(WEB_ROOT, rel), "utf8");
}

test("homepage starter quiz has 3 easy questions and archive photos exist", () => {
  assert.equal(STARTER_QUESTIONS.length, 3);
  for (const q of STARTER_QUESTIONS) {
    assert.equal(q.options.length, 4);
    if (q.photoSrc) {
      assert.ok(fs.existsSync(path.join(WEB_ROOT, "public", q.photoSrc.replace(/^\//, ""))), q.photoSrc);
    }
  }
});

test("photo quiz page copy uses live pack and photo counts", () => {
  const photos = PHOTO_QUIZ_PACKS.reduce((sum, pack) => sum + pack.questions.length, 0);
  assert.equal(PHOTO_QUIZ_PACKS.length, 22);
  assert.equal(photos, 479);
  const page = read("src/app/photo-quiz/page.tsx");
  assert.match(page, /PHOTO_QUIZ_PACKS\.length/);
  assert.match(page, /totalPhotos/);
});

test("inventions page uses live quiz count", () => {
  assert.equal(INVENTIONS_QUIZZES.length, 5);
  const page = read("src/app/inventions/page.tsx");
  assert.match(page, /INVENTIONS_QUIZZES\.length/);
});

test("guest navbar source hides admin link unless the signed-in user is an admin", () => {
  const nav = read("src/components/Navbar.tsx");
  assert.match(nav, /isAdmin/);
  assert.doesNotMatch(nav, /href="\/admin"[\s\S]{0,80}Админ-панель/);
});

test("Herzl photo question matches the studio portrait and keeps option lengths closer", () => {
  const pack = PHOTO_QUIZ_PACKS.find((p) => p.id === "israel-zionism-judea-peoples");
  assert.ok(pack);
  const q = pack!.questions.find((item) => item.id === "isr-photo-01");
  assert.ok(q);
  assert.match(q!.prompt, /портрет/i);
  const lengths = q!.options.map((o) => o.length);
  assert.ok(Math.max(...lengths) - Math.min(...lengths) < 12);
});
