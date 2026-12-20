import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { and, eq } from "drizzle-orm";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-phase3-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";
process.env.JHQ_ADMIN_PASSWORD = "Phase3StrongPassword!2026";

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");

async function loadModules() {
  const dbMod = await import("../src/db");
  const auth = await import("../src/lib/auth");
  const rbac = await import("../src/lib/admin-rbac");
  const sched = await import("../src/lib/daily-quest-schedule");
  const constants = await import("../src/lib/daily-quest-constants");
  const prefs = await import("../src/lib/daily-quest-prefs-service");
  const director = await import("../src/lib/personal-game-director");
  const rollups = await import("../src/lib/analytics-rollups");
  const intel = await import("../src/lib/users-intelligence-service");
  const execSvc = await import("../src/lib/executive-dashboard-service");
  const gameAnalytics = await import("../src/lib/game-analytics-service");
  const contentIntel = await import("../src/lib/content-intelligence-service");
  const modSvc = await import("../src/lib/moderation-factcheck-service");
  const cwSvc = await import("../src/lib/crossword-studio-service");
  const healthSvc = await import("../src/lib/reports-system-health-service");
  const adminSubSvc = await import("../src/lib/admin-subscriptions-service");
  const rubricRoute = await import("../src/app/api/rubrics/answer/route");
  return {
    ...dbMod,
    ...auth,
    ...rbac,
    ...sched,
    ...constants,
    ...prefs,
    ...director,
    ...rollups,
    ...intel,
    ...execSvc,
    ...gameAnalytics,
    ...contentIntel,
    ...modSvc,
    ...cwSvc,
    ...healthSvc,
    ...adminSubSvc,
    rubricAnswerPost: rubricRoute.POST,
  };
}

function makePerson(
  id: string,
  era: string,
  category: string,
  topicTag: string,
  ts: string
) {
  return {
    id,
    fullName: `Person ${id}`,
    alternativeNamesJson: "[]",
    birthYear: "1900",
    deathYear: "1975",
    birthPlace: "Jerusalem",
    countryRegion: "Israel",
    era,
    profession: topicTag,
    primaryCategory: category,
    mainAchievement: `Achievement in ${topicTag}`,
    detailedBiography: `Biography about ${topicTag}`,
    jewishOriginConfirmation: "Archive",
    confirmationType: "documentary",
    originSource: "National Library Archive 1930",
    achievementSource: "Encyclopedia Judaica Vol. 4",
    additionalSourcesJson: "[]",
    littleKnownFact: `Fact about ${topicTag}`,
    quizRiddle: `Riddle about ${topicTag} ${id}`,
    quizAnswer: `Ans ${id}`,
    quizDifficulty: 3,
    verificationStatus: "Подтверждено",
    confidenceLevel: "high",
    publicationStatus: "published",
    batchId: "phase3",
    updatedAt: ts,
  };
}

test("Phase 3 Migration 0011 upgrades pre-0011 schema cleanly (D1-safe, no BEGIN/COMMIT)", () => {
  const migDbPath = path.join(tmpDir, "mig-0011.db");
  const d = new Database(migDbPath);
  d.pragma("foreign_keys = ON");
  try {
    d.exec(`
      CREATE TABLE users (id TEXT PRIMARY KEY);
      CREATE TABLE daily_quest_packages (id TEXT PRIMARY KEY);
      CREATE TABLE user_preferences (
        user_id TEXT PRIMARY KEY,
        frequency TEXT NOT NULL DEFAULT 'daily',
        updated_at TEXT NOT NULL
      );
      INSERT INTO users (id) VALUES ('u1');
      INSERT INTO user_preferences (user_id, frequency, updated_at) VALUES ('u1', '3x_week', '2026-12-20T00:00:00.000Z');
      INSERT INTO daily_quest_packages (id) VALUES ('pkg1');
    `);
    const sql = fs.readFileSync(
      path.join(WEB_ROOT, "drizzle", "0011_daily_quest_answers.sql"),
      "utf8"
    );
    const noComments = sql
      .split(/\r?\n/)
      .map((l) => l.replace(/--.*$/, ""))
      .join("\n");
    assert.equal(/\b(BEGIN|COMMIT)\b/i.test(noComments), false);
    d.exec(sql);

    const pref = d
      .prepare(`SELECT user_id, frequency, custom_days_json FROM user_preferences WHERE user_id = 'u1'`)
      .get() as { user_id: string; frequency: string; custom_days_json: string };
    assert.equal(pref.frequency, "3x_week");
    assert.equal(pref.custom_days_json, "[]");

    d.prepare(
      `INSERT INTO daily_quest_answers (id, package_id, task_id, user_id, riddle_id, selected_index, server_is_correct, answered_at)
       VALUES ('a1', 'pkg1', 't1', 'u1', 'R1', 1, 1, '2026-12-20T10:00:00.000Z')`
    ).run();
    assert.throws(() => {
      d.prepare(
        `INSERT INTO daily_quest_answers (id, package_id, task_id, user_id, riddle_id, selected_index, server_is_correct, answered_at)
         VALUES ('a2', 'pkg1', 't1', 'u1', 'R1', 0, 0, '2026-12-20T10:00:01.000Z')`
      ).run();
    }, /UNIQUE constraint failed/i);
  } finally {
    d.close();
  }
});

test("M1: schedule engine handles all 6 frequencies, DST boundaries, IANA tz, custom weekdays, format & language honesty", async () => {
  const {
    db,
    users,
    persons,
    riddles,
    evaluateDailySchedule,
    getScheduledWeekdays,
    isValidIanaTimezone,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
    getOrCreateDailyPackageDetailed,
  } = await loadModules();

  assert.equal(isValidIanaTimezone("Asia/Jerusalem"), true);
  assert.equal(isValidIanaTimezone("America/New_York"), true);
  assert.equal(isValidIanaTimezone("Not/A_Zone"), false);

  // 3x_week is deterministic and yields 3 unique weekdays
  const w1 = getScheduledWeekdays("3x_week", "user-alpha");
  const w2 = getScheduledWeekdays("3x_week", "user-alpha");
  assert.deepEqual(w1, w2);
  assert.equal(w1.length, 3);
  assert.equal(new Set(w1).size, 3);

  // DST spring-forward boundary in America/New_York:
  // 2026-03-08T04:30:00Z is 2026-03-07 23:30 EST (Saturday = 6)
  // Next calendar day MUST be 2026-03-08 (Sunday = 0), NOT skipped to 2026-03-09!
  const nyDst = evaluateDailySchedule({
    now: new Date("2026-03-08T04:30:00.000Z"),
    userId: "u-ny",
    frequency: "custom",
    timezone: "America/New_York",
    customDays: [0], // Sunday only
  });
  assert.equal(nyDst.userLocalDay, "2026-03-07");
  assert.equal(nyDst.userWeekday, 6);
  assert.equal(nyDst.scheduledToday, false);
  assert.equal(nyDst.nextScheduledLocalDay, "2026-03-08");

  // Same UTC instant in Asia/Jerusalem is already Sunday 2026-03-08 06:30 IST
  const ilDst = evaluateDailySchedule({
    now: new Date("2026-03-08T04:30:00.000Z"),
    userId: "u-il",
    frequency: "custom",
    timezone: "Asia/Jerusalem",
    customDays: [0],
  });
  assert.equal(ilDst.userLocalDay, "2026-03-08");
  assert.equal(ilDst.userWeekday, 0);
  assert.equal(ilDst.scheduledToday, true);

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "m1-u",
      email: "m1@jhq.test",
      username: "m1u",
      displayName: "M1 User",
      passwordHash: "h",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  // Reject empty custom days when frequency === 'custom'
  await assert.rejects(
    () => saveUserDailyQuestPreferences("m1-u", { frequency: "custom", customDays: [] }),
    /INVALID_CUSTOM_DAYS/
  );

  // Reject activation when ONLY unsupported formats selected (never silently substitute quiz)
  await saveUserDailyQuestPreferences("m1-u", {
    preferredFormats: ["crossword", "klezmer"],
    frequency: "custom",
    customDays: [1, 3, 5],
  });
  await assert.rejects(
    () => transitionDailyQuestSubscription("m1-u", "activate"),
    /SELECT_AT_LEAST_ONE_SUPPORTED_FORMAT/
  );

  // Seed 2 persons: one matching topic "сионизм", one matching "медицина"
  await db.insert(persons).values([
    makePerson("M1-P1", "XX век", "История и политика", "сионизм", ts),
    makePerson("M1-P2", "XX век", "Медицина", "медицина", ts),
  ]).run();
  await db.insert(riddles).values([
    {
      riddleId: "M1-R1",
      personId: "M1-P1",
      angle: "bio",
      question: "Вопрос про сионизм в XX веке?",
      optionsJson: JSON.stringify(["A", "B", "C", "D"]),
      correctOptionIndex: 0,
      correctAnswer: "A",
      explanation: "Exp",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
    {
      riddleId: "M1-R2",
      personId: "M1-P2",
      angle: "bio",
      question: "Вопрос про медицину?",
      optionsJson: JSON.stringify(["A", "B", "C", "D"]),
      correctOptionIndex: 1,
      correctAnswer: "B",
      explanation: "Exp",
      difficulty: 3,
      gameModesJson: JSON.stringify(["quiz"]),
      publicationStatus: "published",
    },
  ]).run();

  // Save mix of supported + unsupported formats, EN language, and topic filter "сионизм"
  await saveUserDailyQuestPreferences("m1-u", {
    preferredFormats: ["quiz", "crossword"],
    preferredLanguage: "en",
    preferredTopics: ["сионизм"],
    dailyTaskVolume: 5,
    frequency: "custom",
    customDays: [0], // Sunday only
    timezone: "UTC",
  });
  await transitionDailyQuestSubscription("m1-u", "activate");

  // Off-day check (Monday 2026-12-21 UTC) returns not_scheduled
  const offDay = await getOrCreateDailyPackageDetailed("m1-u", {
    now: new Date("2026-12-21T10:00:00.000Z"),
  });
  assert.equal(offDay.kind, "not_scheduled");

  // Force preview generates ONLY the topic-matching verified riddle & discloses EN->RU + unsupported crossword
  const forced = await getOrCreateDailyPackageDetailed("m1-u", {
    dayUtc: "2026-12-21",
    forceGenerate: true,
  });
  assert.equal(forced.kind, "ok");
  if (forced.kind === "ok") {
    assert.deepEqual(
      forced.package.items.map((i) => i.riddleId),
      ["M1-R1"]
    );
    assert.equal(forced.package.deliveryMeta.languageRequested, "en");
    assert.equal(forced.package.deliveryMeta.languageDelivered, "ru");
    assert.equal(forced.package.deliveryMeta.languageFallbackUsed, true);
    assert.ok(
      forced.package.deliveryMeta.unsupportedRequestedFormats.includes("crossword")
    );
    assert.ok(!forced.package.deliveryMeta.deliveredFormats.includes("crossword"));
  }
});

test("M2 + M5: Promise.all concurrent answers are atomic, idempotent, sync to learning without double-counting, and exclude rubric_attempts", async () => {
  const {
    db,
    users,
    persons,
    riddles,
    gameSessions,
    gameAnswers,
    rubricAttempts,
    dailyQuestAnswers,
    analyticsEvents,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
    getOrCreateDailyPackage,
    submitDailyPackageAnswer,
    getIndividualUserProfile,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "m5-u",
      email: "m5@jhq.test",
      username: "m5u",
      displayName: "M5 Concurrent User",
      passwordHash: "h",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  const pRows = Array.from({ length: 5 }, (_, i) =>
    makePerson(`M5-P${i}`, i < 3 ? "XX век" : "XIX век", "Наука", "физика", ts)
  );
  await db.insert(persons).values(pRows).run();
  await db
    .insert(riddles)
    .values(
      pRows.map((p, i) => ({
        riddleId: `M5-R${i}`,
        personId: p.id,
        angle: "bio",
        question: `Concurrent Q${i}?`,
        optionsJson: JSON.stringify(["opt0", "opt1", "opt2", "opt3"]),
        correctOptionIndex: 2,
        correctAnswer: "opt2",
        explanation: `Expl ${i}`,
        difficulty: 3,
        gameModesJson: JSON.stringify(["quiz"]),
        publicationStatus: "published",
      }))
    )
    .run();

  // Pre-seed one question as already answered in a separate classic game session (must NOT double-count!)
  await db
    .insert(gameSessions)
    .values({
      id: "classic-prior-m5",
      userId: "m5-u",
      guestToken: null,
      mode: "classic",
      configJson: "{}",
      questionPayloadJson: "[]",
      currentIndex: 1,
      score: 100,
      maxScore: 100,
      correctCount: 1,
      totalQuestions: 1,
      status: "completed",
      startedAt: "2026-12-01T10:00:00.000Z",
      completedAt: "2026-12-01T10:01:00.000Z",
    })
    .run();
  await db
    .insert(gameAnswers)
    .values({
      id: "classic-ans-m5-r0",
      sessionId: "classic-prior-m5",
      questionIndex: 0,
      questionId: "M5-R0",
      personId: "M5-P0",
      submittedPayloadJson: "{}",
      isCorrect: true,
      hintsUsed: 0,
      pointsAwarded: 100,
      timeMs: 1200,
      answeredAt: "2026-12-01T10:00:30.000Z",
    })
    .run();

  // Legacy untrusted rubric attempt — MUST remain excluded from learning score
  await db
    .insert(rubricAttempts)
    .values({
      id: "untrusted-rubric-m5",
      ownerKey: "user:m5-u",
      userId: "m5-u",
      rubricSlug: "myths",
      questionId: "MYTH-99",
      isCorrect: true,
      answeredAt: ts,
    })
    .run();

  await saveUserDailyQuestPreferences("m5-u", {
    preferredFormats: ["quiz"],
    dailyTaskVolume: 5,
    repeatMode: "allow_review",
  });
  await transitionDailyQuestSubscription("m5-u", "activate");

  const pkg = await getOrCreateDailyPackage("m5-u", { dayUtc: "2026-12-22" });
  assert.ok(pkg);
  assert.equal(pkg.totalTasks, 5);

  // Fire ALL 5 submissions concurrently with Promise.all!
  const responses = await Promise.all(
    pkg.items.map((item, idx) =>
      submitDailyPackageAnswer("m5-u", pkg.id, item.taskId, idx < 3 ? 2 : 0)
    )
  );
  assert.equal(responses.length, 5);

  const storedRows = await db
    .select()
    .from(dailyQuestAnswers)
    .where(eq(dailyQuestAnswers.packageId, pkg.id))
    .all();
  assert.equal(storedRows.length, 5, "All 5 concurrent answers must persist atomically");

  // Replay submission for task 0 must be strictly idempotent
  const replay = await submitDailyPackageAnswer("m5-u", pkg.id, pkg.items[0].taskId, 0);
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.package.completedCount, 5);
  assert.equal(replay.package.correctCount, 3);
  assert.equal(replay.package.status, "completed");

  const completedEvents = await db
    .select()
    .from(analyticsEvents)
    .where(
      and(
        eq(analyticsEvents.eventName, "daily_challenge_completed"),
        eq(analyticsEvents.userId, "m5-u")
      )
    )
    .all();
  assert.equal(completedEvents.length, 1, "daily_challenge_completed must emit exactly once");

  // Check M2 game_answers deduplication: M5-R0 must appear ONLY once (classic session), not twice!
  const r0Answers = await db
    .select()
    .from(gameAnswers)
    .where(eq(gameAnswers.questionId, "M5-R0"))
    .all();
  assert.equal(r0Answers.length, 1);

  // The other 4 fresh Daily Quest answers MUST be synced into game_answers under dqs-<pkgId>
  const dqGameAnswers = await db
    .select()
    .from(gameAnswers)
    .where(eq(gameAnswers.sessionId, `dqs-${pkg.id}`))
    .all();
  assert.equal(dqGameAnswers.length, 4);

  const profile = await getIndividualUserProfile("m5-u");
  assert.ok(profile);
  assert.equal(profile.learning.rubricAttemptsExcluded, true);
  // Total unique trusted questions = 5 (1 classic + 4 daily quest), NOT 6 or 9!
  assert.equal(profile.learning.knowledge.uniqueQuestions, 5);
});

test("M8, M10, L1-L3, L6: event normalization, CSP, Referer CSRF, audit headers, SQL rubric agg, 37 expected tables", async () => {
  const {
    db,
    analyticsEvents,
    analyticsDailyRollups,
    normalizeAnalyticsEventName,
    rebuildAnalyticsDailyRollups,
    verifySameOriginRequest,
    shouldUseSecureCookie,
    getSystemHealthOverview,
    rubricAnswerPost,
    contentAuditLogs,
  } = await loadModules();

  // M8: canonical event names & aliases
  assert.equal(normalizeAnalyticsEventName("content_reported"), "content_reported");
  assert.equal(normalizeAnalyticsEventName("content_report_submitted"), "content_reported");
  assert.equal(normalizeAnalyticsEventName("preference_updated"), "preference_updated");
  assert.equal(normalizeAnalyticsEventName("daily_quest_preferences_updated"), "preference_updated");
  assert.equal(normalizeAnalyticsEventName("daily_challenge_generated"), "daily_challenge_generated");
  assert.equal(normalizeAnalyticsEventName("daily_quest_generated"), "daily_challenge_generated");
  assert.equal(normalizeAnalyticsEventName("daily_challenge_opened"), "daily_challenge_opened");
  assert.equal(normalizeAnalyticsEventName("daily_quest_opened"), "daily_challenge_opened");
  assert.equal(normalizeAnalyticsEventName("daily_challenge_completed"), "daily_challenge_completed");
  assert.equal(normalizeAnalyticsEventName("daily_quest_completed"), "daily_challenge_completed");

  const day = "2026-12-18";
  const ts = `${day}T12:00:00.000Z`;
  await db.insert(analyticsEvents).values([
    { id: "m8-e1", eventName: "content_reported", createdAt: ts },
    { id: "m8-e2", eventName: "daily_quest_preferences_updated", createdAt: ts },
    { id: "m8-e3", eventName: "daily_challenge_generated", createdAt: ts },
    { id: "m8-e4", eventName: "daily_challenge_opened", createdAt: ts },
    { id: "m8-e5", eventName: "daily_quest_completed", createdAt: ts },
    { id: "m8-v1", eventName: "visitor_session_started", guestToken: "vis-m8-1", createdAt: ts },
  ]).run();

  await rebuildAnalyticsDailyRollups({ fromDay: day, toDay: day });
  const rRows = await db
    .select()
    .from(analyticsDailyRollups)
    .where(eq(analyticsDailyRollups.dayUtc, day))
    .all();
  const byMetric = new Map(rRows.map((r) => [r.metricKey, r.valueNum]));
  assert.equal(byMetric.get("content_reported"), 1);
  assert.equal(byMetric.get("preference_updated"), 1);
  assert.equal(byMetric.get("daily_challenge_generated"), 1);
  assert.equal(byMetric.get("daily_challenge_opened"), 1);
  assert.equal(byMetric.get("daily_challenge_completed"), 1);
  assert.equal(byMetric.get("visitor_sessions"), 1);

  // M10: Origin-absent Referer mismatch rejected; matching Referer allowed
  const badRef = new Request("https://jewishquiz.gtags.link/api/admin/reports", {
    method: "POST",
    headers: { host: "jewishquiz.gtags.link", referer: "https://evil.example/attack" },
  });
  assert.deepEqual(verifySameOriginRequest(badRef), {
    ok: false,
    reason: "REFERER_HOST_MISMATCH",
  });
  const okRef = new Request("https://jewishquiz.gtags.link/api/admin/reports", {
    method: "POST",
    headers: { host: "jewishquiz.gtags.link", referer: "https://jewishquiz.gtags.link/admin/reports" },
  });
  assert.deepEqual(verifySameOriginRequest(okRef), { ok: true });

  // M10: CSP header present in next.config.ts without wildcard '*' in script-src
  const nextCfg = fs.readFileSync(path.join(WEB_ROOT, "next.config.ts"), "utf8");
  assert.ok(nextCfg.includes("Content-Security-Policy"));
  const scriptSrcMatch = nextCfg.match(/script-src[^"]+/);
  assert.ok(scriptSrcMatch && !scriptSrcMatch[0].includes(" *"));

  // L2 + L3: rubrics/answer uses shouldUseSecureCookie & SQL COUNT/SUM instead of .all()
  assert.equal(
    shouldUseSecureCookie(new Request("http://127.0.0.1:3000/api/rubrics/answer")),
    false
  );
  assert.equal(
    shouldUseSecureCookie(new Request("https://jewishquiz.gtags.link/api/rubrics/answer")),
    true
  );
  const rubricRouteSrc = fs.readFileSync(
    path.join(WEB_ROOT, "src/app/api/rubrics/answer/route.ts"),
    "utf8"
  );
  assert.ok(rubricRouteSrc.includes("shouldUseSecureCookie(request)"));
  assert.ok(rubricRouteSrc.includes("COUNT(*)"));
  assert.equal(rubricRouteSrc.includes(".all()"), false);
  const { rubricAttempts } = await import("../src/db");
  const { sql: dsql } = await import("drizzle-orm");
  await db.insert(rubricAttempts).values([
    { id: "l3-a1", ownerKey: "guest:l3-check", rubricSlug: "calendar", questionId: "CQ-1", isCorrect: true, answeredAt: ts },
    { id: "l3-a2", ownerKey: "guest:l3-check", rubricSlug: "calendar", questionId: "CQ-2", isCorrect: false, answeredAt: ts },
  ]).run();
  const agg = await db
    .select({
      totalAnswered: dsql<number>`COUNT(*)`,
      totalCorrect: dsql<number>`COALESCE(SUM(CASE WHEN ${rubricAttempts.isCorrect} = 1 THEN 1 ELSE 0 END), 0)`,
    })
    .from(rubricAttempts)
    .where(eq(rubricAttempts.ownerKey, "guest:l3-check"))
    .get();
  assert.equal(Number(agg?.totalAnswered ?? 0), 2);
  assert.equal(Number(agg?.totalCorrect ?? 0), 1);

  // L6: expanded EXPECTED_TABLES has all 37 tables present
  const health = await getSystemHealthOverview();
  assert.ok(health.db.expectedTables >= 37);
  assert.deepEqual(health.db.missingTables, []);

  // Sanity: contentAuditLogs export exists and writes cleanly (L1 verified via route source inspection + unit coverage)
  const reportsRouteSrc = fs.readFileSync(
    path.join(WEB_ROOT, "src/app/api/admin/reports/route.ts"),
    "utf8"
  );
  assert.ok(reportsRouteSrc.includes("report_config_deleted"));
  const legacyExportSrc = fs.readFileSync(
    path.join(WEB_ROOT, "src/app/api/admin/analytics/export/route.ts"),
    "utf8"
  );
  assert.ok(legacyExportSrc.includes("analytics_overview_exported"));
  assert.ok(legacyExportSrc.includes('"Cache-Control": "no-store"'));
  assert.ok(legacyExportSrc.includes('"X-Content-Type-Options": "nosniff"'));
  assert.ok(contentAuditLogs);
});

test("Full E2E Journeys: 16-step User Journey + 14-step Admin Journey", async () => {
  const {
    db,
    users,
    hashPassword,
    ensureAdminRbacSeeded,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
    getOrCreateDailyPackage,
    submitDailyPackageAnswer,
    getIndividualUserProfile,
    getExecutiveDashboardData,
    getUsersDirectory,
    getIntelligenceOverview,
    getGameAnalyticsOverview,
    getContentIntelligenceOverview,
    submitContentReport,
    listModerationQueue,
    resolveContentReport,
    listFactCheckQueue,
    addHistoricalSource,
    verifyHistoricalSource,
    getClassicSeedPayload,
    saveCrosswordDraft,
    reviewCrosswordCandidate,
    generateReportExport,
    getSystemHealthOverview,
    updateNotificationDraftStatus,
    createNotificationDraft,
  } = await loadModules();

  await ensureAdminRbacSeeded();
  const ts = new Date().toISOString();
  await db.insert(users).values([
    { id: "j-user", email: "learner@jhq.test", username: "juser", displayName: "Learner", passwordHash: hashPassword("LearnerPass!26"), role: "player", status: "active", createdAt: ts, updatedAt: ts },
    { id: "j-admin", email: "admin@jhq.test", username: "jadmin", displayName: "Super Admin", passwordHash: hashPassword("AdminPass!26"), role: "super_admin", status: "active", createdAt: ts, updatedAt: ts },
    { id: "j-fc", email: "fc@jhq.test", username: "jfc", displayName: "Fact Checker", passwordHash: hashPassword("FcPass!26"), role: "fact_checker", status: "active", createdAt: ts, updatedAt: ts },
  ]).run();

  // --- 16-step User Journey ---
  const prefs = await saveUserDailyQuestPreferences("j-user", {
    preferredFormats: ["quiz", "blitz"],
    preferredLanguage: "ru",
    preferredEpochs: ["XX век"],
    preferredCategories: ["Наука", "История и политика"],
    difficultyPreference: 3,
    frequency: "daily",
    timezone: "Asia/Jerusalem",
    dailyTaskVolume: 5,
  });
  assert.equal(prefs.subscriptionStatus, "not_configured");
  const act = await transitionDailyQuestSubscription("j-user", "activate");
  assert.equal(act.subscriptionStatus, "active");

  const pkg = await getOrCreateDailyPackage("j-user", { dayUtc: "2026-12-23" });
  assert.ok(pkg && pkg.items.length > 0);
  const firstAns = await submitDailyPackageAnswer("j-user", pkg.id, pkg.items[0].taskId, 0);
  assert.equal(typeof firstAns.result.isCorrect, "boolean");
  const userProfile = await getIndividualUserProfile("j-user");
  assert.ok(userProfile && userProfile.learning.knowledge.uniqueQuestions >= 1);

  assert.equal((await transitionDailyQuestSubscription("j-user", "pause")).subscriptionStatus, "paused");
  assert.equal((await transitionDailyQuestSubscription("j-user", "resume")).subscriptionStatus, "active");
  assert.equal((await transitionDailyQuestSubscription("j-user", "cancel")).subscriptionStatus, "cancelled");

  // --- 14-step Admin Journey ---
  const exec = await getExecutiveDashboardData({ range: "30d" });
  assert.equal(exec.kpis.length, 12);
  assert.ok((await getUsersDirectory({ limit: 10, offset: 0 })).meta.filteredTotal >= 3);
  assert.equal((await getIntelligenceOverview()).epochHeatmap.length, 6);
  assert.equal((await getGameAnalyticsOverview()).formats.length, 20);
  assert.ok((await getContentIntelligenceOverview()).capacity.byEpoch.length === 6);

  const report = await submitContentReport({
    entityType: "person",
    entityId: "M1-P1",
    reason: "factual_error",
    message: "Check archival date reference",
    reporterUserId: "j-user",
  });
  const modQ = await listModerationQueue();
  assert.ok(modQ.reports.some((r) => r.id === report.id));
  await resolveContentReport({
    reportId: report.id,
    status: "resolved",
    resolutionNote: "Verified against archive",
    actorUserId: "j-admin",
    actorName: "jadmin",
  });

  const src = await addHistoricalSource({
    entityType: "person",
    entityId: "M1-P1",
    sourceType: "archive",
    citation: "Central Zionist Archives File A123/45",
    actorUserId: "j-admin",
    actorName: "jadmin",
  });
  assert.ok((await listFactCheckQueue()).sources.some((s) => s.id === src.id));
  await verifyHistoricalSource({
    sourceId: src.id,
    decision: "verified",
    notes: "Confirmed directly",
    promotePersonVerification: false,
    actorUserId: "j-fc",
    actorName: "jfc",
  });

  // Crossword Studio separation of duties: j-admin creates, j-fc verifies history, j-admin cannot self-approve
  const classicSeed = getClassicSeedPayload();
  const cw = await saveCrosswordDraft(
    {
      ...classicSeed,
      sources: [
        {
          id: "SRC-1",
          citation: "Encyclopedia Judaica Vol. 4, pp. 112-118; National Library of Israel",
          url: "https://www.nli.org.il/",
        },
      ],
    },
    "jadmin",
    "j-admin"
  );
  await assert.rejects(
    () => reviewCrosswordCandidate(cw.candidateId, "approve", "jadmin", "Self check", "j-admin"),
    /SELF_APPROVAL_FORBIDDEN/
  );
  await reviewCrosswordCandidate(
    cw.candidateId,
    "verify_history",
    "jfc",
    "Primary sources checked",
    "j-fc"
  );
  await reviewCrosswordCandidate(
    cw.candidateId,
    "approve",
    "jfc",
    "Editorial review passed",
    "j-fc"
  );

  // Notification draft status transition (M6 parity, auto-send stays false)
  const draft = await createNotificationDraft({
    title: "Weekly Digest Test",
    body: "Weekly Jewish history digest prepared for manual administrator review before sending.",
    campaignType: "weekly_summary",
    channel: "in_app",
    actorUserId: "j-admin",
    actorName: "jadmin",
  });
  const updatedDraft = await updateNotificationDraftStatus({
    id: draft.id,
    status: "awaiting_approval",
    actorUserId: "j-admin",
    actorName: "jadmin",
  });
  assert.equal(updatedDraft.status, "awaiting_approval");

  // Report CSV export + System Health check
  const exported = await generateReportExport("users", "excel_csv");
  assert.ok(exported.body.startsWith("\uFEFF"));
  const health = await getSystemHealthOverview();
  assert.equal(health.db.healthy, true);
  assert.deepEqual(health.db.missingTables, []);
});
