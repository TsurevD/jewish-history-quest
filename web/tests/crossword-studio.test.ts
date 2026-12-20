import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr6-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";
process.env.JHQ_ADMIN_PASSWORD = "TestOnlyStrongPassword!2026";

async function loadModules() {
  const studio = await import("../src/lib/crossword-studio-service");
  const rbac = await import("../src/lib/admin-rbac");
  return { ...studio, ...rbac };
}

test("PR6: 10-check validator blocks missing sources even when AI confidence is 0.99", async () => {
  const { getClassicSeedPayload, runCrosswordStudioChecks } = await loadModules();
  const classic = getClassicSeedPayload();
  const report = runCrosswordStudioChecks({
    ...classic,
    sources: [],
    aiConfidence: 0.99,
  });

  assert.equal(report.checks.length, 10);
  const histCheck = report.checks.find((c) => c.code === "historical_accuracy");
  assert.ok(histCheck);
  assert.equal(histCheck.status, "failed");
  assert.equal(report.blockingPassed, false);
  assert.equal(report.historicalVerificationStatus, "unverified");
  assert.match(report.aiConfidenceNote ?? "", /NOT counted as historical verification/i);

  const withSource = runCrosswordStudioChecks({
    ...classic,
    sources: [{ id: "SRC-1", citation: "JCWC verified archive entry" }],
    aiConfidence: 0.99,
  });
  assert.equal(withSource.blockingPassed, true);
  assert.equal(withSource.historicalVerificationStatus, "source_linked");
});

test("PR6: detects intersection conflict, out-of-bounds, answer leak, duplicates, and mobile warning", async () => {
  const { runCrosswordStudioChecks } = await loadModules();
  const bad = runCrosswordStudioChecks({
    title: "Broken grid",
    language: "ru",
    difficulty: 1,
    rows: 17,
    cols: 17,
    words: [
      { id: "H1", number: 1, dir: "H", row: 2, col: 2, answer: "МЕНОРА", clue: "Символ Менора в Храме." },
      { id: "V2", number: 2, dir: "V", row: 1, col: 2, answer: "ТОРА", clue: "Священный свиток." },
      { id: "H3", number: 3, dir: "H", row: 10, col: 14, answer: "СПИНОЗА", clue: "Философ из Амстердама." },
      { id: "H4", number: 4, dir: "H", row: 14, col: 1, answer: "ТОРА", clue: "Пятикнижие Моисея." },
    ],
    sources: [{ id: "SRC-1", citation: "Archive ref #1" }],
  });

  assert.equal(bad.blockingPassed, false);
  assert.equal(bad.checks.find((c) => c.code === "word_placement")?.status, "failed");
  assert.equal(bad.checks.find((c) => c.code === "intersections")?.status, "failed");
  assert.equal(bad.checks.find((c) => c.code === "clue_answer_consistency")?.status, "failed");
  assert.equal(bad.checks.find((c) => c.code === "duplicate_detection")?.status, "failed");
  assert.equal(bad.checks.find((c) => c.code === "mobile_usability")?.status, "warning");
});

test("PR6: save draft versioning, CSP generation, diff comparison, and zero answerKey leak in overview", async () => {
  const {
    saveCrosswordDraft,
    compareCrosswordVersions,
    generateCrosswordDraft,
    listCrosswordStudioOverview,
  } = await loadModules();
  const baseWords = [
    {
      id: "H1",
      number: 1,
      dir: "H" as const,
      row: 4,
      col: 2,
      answer: "МЕНОРА",
      clue: "Семисвечник, один из древнейших символов традиции.",
      fact: "Стояла в Иерусалимском Храме.",
    },
    {
      id: "V2",
      number: 2,
      dir: "V" as const,
      row: 2,
      col: 4,
      answer: "СИНАЙ",
      clue: "Гора в пустыне, место получения Скрижалей.",
      fact: "Событие связано с праздником Шавуот.",
    },
  ];

  const v1 = await saveCrosswordDraft(
    {
      gameId: "JHQ-CW-TEST-1",
      title: "Test Puzzle v1",
      language: "ru",
      difficulty: 2,
      rows: 11,
      cols: 11,
      words: baseWords,
      sources: [{ id: "TERM-MENORAH", citation: "JHQ curated cultural term registry" }],
    },
    "studio_tester"
  );
  assert.equal(v1.version, 1);
  assert.equal(v1.editorialStatus, "generated");

  const v2 = await saveCrosswordDraft(
    {
      gameId: "JHQ-CW-TEST-1",
      title: "Test Puzzle v2",
      language: "ru",
      difficulty: 2,
      rows: 11,
      cols: 11,
      words: [
        { ...baseWords[0], clue: "Знаменитый золотой семисвечник Иерусалимского Храма." },
        baseWords[1],
      ],
      sources: [{ id: "TERM-MENORAH", citation: "JHQ curated cultural term registry" }],
    },
    "studio_tester"
  );
  assert.equal(v2.version, 2);

  const diff = await compareCrosswordVersions(v1.candidateId, v2.candidateId);
  assert.equal(diff.summary.titleChanged, true);
  assert.equal(diff.summary.changed.length, 1);

  const gen = await generateCrosswordDraft(
    { seed: 777123, size: 13, targetWords: 6, useAiClueAssist: false },
    "studio_tester"
  );
  assert.equal(gen.runtime, "local_cpu");
  assert.equal(gen.editorialStatus, "generated");

  const overview = await listCrosswordStudioOverview();
  assert.ok(overview.candidates.length >= 3);
  const rawJson = JSON.stringify(overview);
  assert.equal(rawJson.includes("answerKeyJson"), false);
  assert.equal(rawJson.includes("МЕНОРА"), false);
});

test("PR6: RBAC blocks editor and moderator from publishing crosswords", async () => {
  const { hasPermission, getDefaultPermissionsForRole } = await loadModules();
  const editorPerms = new Set(getDefaultPermissionsForRole("editor"));
  const modPerms = new Set(getDefaultPermissionsForRole("moderator"));
  const contentAdminPerms = new Set(getDefaultPermissionsForRole("content_admin"));

  assert.equal(hasPermission(editorPerms, "crossword:edit"), true);
  assert.equal(hasPermission(editorPerms, "game_factory:review"), true);
  assert.equal(hasPermission(editorPerms, "game_factory:publish"), false);
  assert.equal(hasPermission(modPerms, "moderation:review"), true);
  assert.equal(hasPermission(modPerms, "game_factory:publish"), false);
  assert.equal(hasPermission(contentAdminPerms, "game_factory:publish"), true);
});
