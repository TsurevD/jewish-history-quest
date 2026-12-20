import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr8b-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const prefs = await import("../src/lib/daily-quest-prefs-service");
  const dir = await import("../src/lib/personal-game-director");
  return { ...dbMod, ...prefs, ...dir };
}

function makePerson(id: string, era: string, ver: string, pub: string, ts: string) {
  return {
    id,
    fullName: `Person ${id}`,
    alternativeNamesJson: "[]",
    birthYear: "1900",
    deathYear: "1970",
    birthPlace: "City",
    countryRegion: "Region",
    era,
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
    quizAnswer: `Ans ${id}`,
    quizDifficulty: 3,
    verificationStatus: ver,
    confidenceLevel: "high",
    publicationStatus: pub,
    batchId: "test",
    updatedAt: ts,
  };
}

test("PR8B: Personal Game Director selects ONLY published+Подтверждено, never leaks keys, handles shortfall, and grades server-side", async () => {
  const {
    db,
    users,
    persons,
    riddles,
    dailyQuestPackages,
    analyticsEvents,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
    getOrCreateDailyPackage,
    submitDailyPackageAnswer,
    addDailyChallengeExclusion,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "pgd-user-1",
      email: "pgd1@jhq.test",
      username: "pgd1",
      displayName: "PGD Player",
      passwordHash: "hash",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  // Seed 4 persons: ONLY P1 & P2 are eligible! P3 is legacy 'verified', P4 is draft.
  await db.insert(persons).values([
    makePerson("P1", "XX век", "Подтверждено", "published", ts),
    makePerson("P2", "XX век", "Подтверждено", "published", ts),
    makePerson("P3", "XX век", "verified", "published", ts),
    makePerson("P4", "XX век", "Подтверждено", "draft", ts),
    makePerson("P5", "XX век", "Подтверждено", "published", ts),
  ]).run();

  await db.insert(riddles).values([
    {
      riddleId: "R1",
      personId: "P1",
      angle: "bio",
      question: "Verified Q1?",
      optionsJson: JSON.stringify(["A1", "B1", "C1", "D1"]),
      correctOptionIndex: 1,
      correctAnswer: "SECRET_B1",
      explanation: "SECRET_EXPL_1",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
    {
      riddleId: "R2",
      personId: "P2",
      angle: "bio",
      question: "Verified Q2?",
      optionsJson: JSON.stringify(["A2", "B2", "C2", "D2"]),
      correctOptionIndex: 2,
      correctAnswer: "SECRET_C2",
      explanation: "SECRET_EXPL_2",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
    {
      riddleId: "R3-LEGACY",
      personId: "P3",
      angle: "bio",
      question: "Legacy verified Q3?",
      optionsJson: JSON.stringify(["A3", "B3"]),
      correctOptionIndex: 0,
      correctAnswer: "A3",
      explanation: "Should never appear",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
    {
      riddleId: "R4-DRAFT",
      personId: "P4",
      angle: "bio",
      question: "Draft Q4?",
      optionsJson: JSON.stringify(["A4", "B4"]),
      correctOptionIndex: 0,
      correctAnswer: "A4",
      explanation: "Should never appear",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
    {
      riddleId: "R5-EXCL",
      personId: "P5",
      angle: "bio",
      question: "Excluded Q5?",
      optionsJson: JSON.stringify(["A5", "B5"]),
      correctOptionIndex: 0,
      correctAnswer: "A5",
      explanation: "Should be excluded",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
  ]).run();

  await addDailyChallengeExclusion({
    entityType: "riddle",
    entityId: "R5-EXCL",
    reason: "Admin exclusion test",
    actorUserId: "pgd-user-1",
  });

  await saveUserDailyQuestPreferences("pgd-user-1", {
    preferredFormats: ["quiz"],
    preferredEpochs: ["XX век"],
    dailyTaskVolume: 5,
    repeatMode: "no_repeats",
    notificationChannels: ["in_app", "email"],
  });
  await transitionDailyQuestSubscription("pgd-user-1", "activate");

  const pkg1 = await getOrCreateDailyPackage("pgd-user-1", { dayUtc: "2026-12-20" });
  assert.ok(pkg1);
  assert.equal(pkg1.totalTasks, 2); // Only R1 and R2!
  assert.equal(pkg1.shortfallCount, 3);
  assert.ok(pkg1.shortfallReason);
  const rawPublic = JSON.stringify(pkg1);
  assert.equal(rawPublic.includes("SECRET_B1"), false);
  assert.equal(rawPublic.includes("SECRET_EXPL_1"), false);
  assert.equal(rawPublic.includes("R3-LEGACY"), false);
  assert.equal(rawPublic.includes("R4-DRAFT"), false);
  assert.equal(rawPublic.includes("R5-EXCL"), false);

  // Idempotent replay — never duplicates package
  const pkg2 = await getOrCreateDailyPackage("pgd-user-1", { dayUtc: "2026-12-20" });
  assert.equal(pkg2?.id, pkg1.id);
  assert.equal(pkg2?.idempotentReplay, true);
  assert.equal((await db.select().from(dailyQuestPackages).all()).length, 1);

  // Server-side grading
  const r1Task = pkg1.items.find((i) => i.riddleId === "R1")!;
  const r2Task = pkg1.items.find((i) => i.riddleId === "R2")!;
  const ans1 = await submitDailyPackageAnswer("pgd-user-1", pkg1.id, r1Task.taskId, 1);
  assert.equal(ans1.result.isCorrect, true);
  assert.equal(ans1.package.status, "in_progress");

  const ans2 = await submitDailyPackageAnswer("pgd-user-1", pkg1.id, r2Task.taskId, 0);
  assert.equal(ans2.result.isCorrect, false);
  assert.equal(ans2.package.status, "completed");
  assert.equal(ans2.package.correctCount, 1);

  const evs = await db.select().from(analyticsEvents).all();
  assert.ok(evs.some((e) => e.eventName === "daily_challenge_generated"));
  assert.ok(evs.some((e) => e.eventName === "daily_challenge_completed"));
});
