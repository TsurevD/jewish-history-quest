import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr7-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";
process.env.JHQ_ADMIN_PASSWORD = "TestOnlyStrongPassword!2026";

async function loadModules() {
  const dbMod = await import("../src/db");
  const svc = await import("../src/lib/moderation-factcheck-service");
  const rbac = await import("../src/lib/admin-rbac");
  return { ...dbMod, ...svc, ...rbac };
}

test("PR7: content report -> resolve flow & analytics event", async () => {
  const { db, users, contentReports, analyticsEvents, submitContentReport, resolveContentReport } =
    await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "mod-1",
      email: "mod1@jhq.test",
      username: "mod1",
      displayName: "Mod One",
      role: "moderator",
      passwordHash: "hash-test",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  const rpt = await submitContentReport({
    entityType: "person",
    entityId: "JCWC-0017",
    reason: "factual_error",
    message: "Date typo in medieval biography section.",
  });
  assert.equal(rpt.status, "open");

  const resolved = await resolveContentReport({
    reportId: rpt.id,
    status: "resolved",
    resolutionNote: "Fixed citation and forwarded to fact-checker",
    actorUserId: "mod-1",
    actorName: "mod1",
  });
  assert.equal(resolved.status, "resolved");

  const rows = await db.select().from(contentReports).all();
  assert.equal(rows.length, 1);
  const events = await db.select().from(analyticsEvents).all();
  assert.ok(events.some((e) => e.eventName === "content_reported"));
});

test("PR7: moderation review logs quality metrics without publishing content", async () => {
  const {
    db,
    persons,
    submitModerationReview,
    getModeratorPerformance,
    hasPermission,
    getDefaultPermissionsForRole,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(persons)
    .values({
      id: "JCWC-TEST-7",
      fullName: "Test Scholar",
      alternativeNamesJson: "[]",
      birthYear: "1900",
      deathYear: "1980",
      birthPlace: "Vilna",
      countryRegion: "Europe",
      era: "XX век",
      profession: "Scientist",
      primaryCategory: "Наука",
      mainAchievement: "Research",
      detailedBiography: "Extended sample bio for testing.",
      jewishOriginConfirmation: "Archive",
      confirmationType: "documentary",
      originSource: "Archive ref",
      achievementSource: "Journal ref",
      additionalSourcesJson: "[]",
      littleKnownFact: "Fact",
      quizRiddle: "Riddle?",
      quizAnswer: "Test Scholar",
      quizDifficulty: 3,
      verificationStatus: "verified",
      confidenceLevel: "high",
      publicationStatus: "draft",
      batchId: "test_01",
      updatedAt: ts,
    })
    .run();

  await submitModerationReview({
    entityType: "person",
    entityId: "JCWC-TEST-7",
    decision: "revision_requested",
    comment: "Legacy status 'verified' needs primary source check.",
    errorsDetectedCount: 2,
    reviewDurationMs: 45000,
    reviewerUserId: "mod-1",
    reviewerName: "mod1",
  });

  const p = await db.select().from(persons).all();
  assert.equal(p[0].publicationStatus, "draft"); // NEVER auto-published!

  const perf = await getModeratorPerformance();
  assert.equal(perf.moderators[0].errorsDetected, 2);
  assert.equal(perf.moderators[0].revisionsRequested, 1);

  const modPerms = new Set(getDefaultPermissionsForRole("moderator"));
  const fcPerms = new Set(getDefaultPermissionsForRole("fact_checker"));
  assert.equal(hasPermission(modPerms, "content:publish"), false);
  assert.equal(hasPermission(fcPerms, "content:publish"), false);
});

test("PR7: historical sources start pending and AI confidence never verifies", async () => {
  const { db, users, persons, addHistoricalSource, verifyHistoricalSource } = await loadModules();
  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "fc-1",
      email: "fc1@jhq.test",
      username: "fc1",
      displayName: "Fact Checker",
      role: "fact_checker",
      passwordHash: "hash-test",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  const src = await addHistoricalSource({
    entityType: "person",
    entityId: "JCWC-TEST-7",
    sourceType: "archive",
    citation: "National Library Archive Box 12, Folio 4",
    aiConfidenceNote: "AI model estimated 98% match (NOT proof)",
    actorUserId: "fc-1",
    actorName: "fc1",
  });
  assert.equal(src.verificationStatus, "pending");

  const verified = await verifyHistoricalSource({
    sourceId: src.id,
    decision: "verified",
    promotePersonVerification: true,
    actorUserId: "fc-1",
    actorName: "fc1",
  });
  assert.equal(verified.verificationStatus, "verified");
  assert.equal(verified.personVerificationPromoted, true);

  const rows = await db.select().from(persons).all();
  assert.equal(rows[0].verificationStatus, "Подтверждено");
  assert.equal(rows[0].publicationStatus, "draft"); // Publication remains separate!
});
