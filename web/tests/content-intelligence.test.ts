import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpTestDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr5-"));
process.env.JHQ_DB_PATH = path.join(tmpTestDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const svc = await import("../src/lib/content-intelligence-service");
  return { ...dbMod, ...svc };
}

test("PR 5 Capacity calculator computes exact 5/10/15/20 day scenarios", async () => {
  const { buildCapacityScenarios } = await loadModules();
  assert.deepEqual(buildCapacityScenarios(100), {
    availableUnique: 100,
    daysAt5: 20,
    daysAt10: 10,
    daysAt15: 6,
    daysAt20: 5,
  });
  assert.deepEqual(buildCapacityScenarios(0), {
    availableUnique: 0,
    daysAt5: 0,
    daysAt10: 0,
    daysAt15: 0,
    daysAt20: 0,
  });
});

test("PR 5 Content intelligence distinguishes unique questions, verification status, epochs & difficulties", async () => {
  const { db, persons, riddles, getContentIntelligenceOverview } = await loadModules();
  const ts = new Date().toISOString();
  await db.insert(persons).values({
    id: "CI-P1",
    fullName: "Test Person",
    alternativeNamesJson: "[]",
    birthYear: "1900",
    deathYear: "1970",
    birthPlace: "City",
    countryRegion: "Region",
    era: "XX век",
    profession: "Scholar",
    primaryCategory: "Наука",
    mainAchievement: "Work",
    detailedBiography: "Bio",
    jewishOriginConfirmation: "Archive",
    confirmationType: "documentary",
    originSource: "Src",
    achievementSource: "Src2",
    additionalSourcesJson: "[]",
    littleKnownFact: "Fact",
    quizRiddle: "Riddle",
    quizAnswer: "Ans",
    quizDifficulty: 3,
    verificationStatus: "Подтверждено",
    confidenceLevel: "high",
    publicationStatus: "published",
    batchId: "test",
    updatedAt: ts,
  }).run();
  await db.insert(riddles).values([
    {
      riddleId: "CI-R1",
      personId: "CI-P1",
      angle: "bio",
      question: "Unique CI Q1?",
      optionsJson: JSON.stringify(["A", "B"]),
      correctOptionIndex: 0,
      correctAnswer: "A",
      explanation: "Exp",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
    {
      riddleId: "CI-R2",
      personId: "CI-P1",
      angle: "bio2",
      question: "Unique CI Q1?",
      optionsJson: JSON.stringify(["A", "B"]),
      correctOptionIndex: 0,
      correctAnswer: "A",
      explanation: "Exp",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
  ]).run();

  const data = await getContentIntelligenceOverview();
  assert.ok(data.inventory.totalPersons > 0);
  assert.equal(data.inventory.totalDossiers, data.inventory.totalPersons);
  assert.ok(data.inventory.uniqueQuestions <= data.inventory.totalRiddles);
  assert.equal(
    data.inventory.duplicateQuestions,
    Math.max(0, data.inventory.totalRiddles - data.inventory.uniqueQuestions)
  );
  assert.equal(data.capacity.byEpoch.length, 6);
  assert.equal(data.capacity.byDifficulty.length, 5);
  assert.equal(data.reconciliation.repoCanonicalJson.persons, 4000);
  assert.equal(data.reconciliation.repoCanonicalJson.riddles, 12000);
});
