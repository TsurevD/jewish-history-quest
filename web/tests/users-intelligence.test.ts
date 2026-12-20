import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import type { TrustedAnswerSample } from "../src/lib/knowledge-intelligence";

const tmpTestDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr3-"));
process.env.JHQ_DB_PATH = path.join(tmpTestDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const auth = await import("../src/lib/auth");
  const rollups = await import("../src/lib/analytics-rollups");
  const retention = await import("../src/lib/cohort-retention");
  const intel = await import("../src/lib/knowledge-intelligence");
  const svc = await import("../src/lib/users-intelligence-service");
  return { ...dbMod, ...auth, ...rollups, ...retention, ...intel, ...svc };
}

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");

function makeAnswers(
  count: number,
  opts: { difficulty: number; eras: readonly string[]; correctRatio: number; prefix: string },
  categories: readonly string[]
): TrustedAnswerSample[] {
  const out: TrustedAnswerSample[] = [];
  const correctLimit = Math.round(count * opts.correctRatio);
  for (let i = 0; i < count; i++) {
    out.push({
      questionId: `${opts.prefix}-Q${i}`,
      isCorrect: i < correctLimit,
      difficulty: opts.difficulty,
      era: opts.eras[i % opts.eras.length],
      category: categories[i % categories.length],
      answeredAt: `2026-12-01T10:${String(i % 60).padStart(2, "0")}:00.000Z`,
    });
  }
  return out;
}

test("PR 3 Migration chain 0001 -> 0002 -> 0003 -> 0004 -> 0005 applies cleanly with PR 3 indexes", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr3-chain-"));
  const tmpDb = path.join(tmpDir, "fresh.db");
  const sqlite = new Database(tmpDb);

  try {
    sqlite.exec(`
      CREATE TABLE ai_models (model_id TEXT PRIMARY KEY);
      CREATE TABLE persons (id TEXT PRIMARY KEY, verification_status TEXT NOT NULL, publication_status TEXT NOT NULL DEFAULT 'draft');
      CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL, username TEXT NOT NULL, display_name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'player', preferred_locale TEXT NOT NULL DEFAULT 'ru', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE game_sessions (id TEXT PRIMARY KEY, user_id TEXT, guest_token TEXT, mode TEXT NOT NULL, status TEXT NOT NULL, started_at TEXT NOT NULL, completed_at TEXT);
      CREATE TABLE game_answers (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, person_id TEXT, is_correct INTEGER NOT NULL, answered_at TEXT NOT NULL);
      CREATE TABLE user_collection (id TEXT PRIMARY KEY, user_id TEXT);
      CREATE TABLE analytics_events (id TEXT PRIMARY KEY, event_name TEXT NOT NULL, guest_token TEXT, created_at TEXT NOT NULL);
      CREATE TABLE content_audit_logs (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at TEXT NOT NULL);
    `);

    for (const file of [
      "0001_game_factory_tables.sql",
      "0002_audio_assets.sql",
      "0003_admin_rbac_audit.sql",
      "0004_analytics_daily_rollups.sql",
      "0005_user_preferences.sql",
    ]) {
      const sql = fs.readFileSync(path.join(WEB_ROOT, "drizzle", file), "utf8");
      const noComments = sql.replace(/--.*$/gm, "");
      assert.ok(!/\b(BEGIN|COMMIT)\b/i.test(noComments), `${file} must not wrap BEGIN/COMMIT`);
      sqlite.exec(sql);
    }

    const plans = [
      {
        q: "SELECT id FROM game_sessions WHERE user_id = 'u1' AND started_at >= '2026-01-01'",
        idx: "idx_game_sessions_user_started",
      },
      {
        q: "SELECT is_correct FROM game_answers WHERE session_id = 's1'",
        idx: "idx_game_answers_session_correct",
      },
      {
        q: "SELECT id FROM game_answers WHERE person_id = 'JCWC-0001'",
        idx: "idx_game_answers_person_id",
      },
      {
        q: "SELECT user_id FROM user_preferences WHERE subscription_status = 'active'",
        idx: "idx_user_pref_status",
      },
      {
        q: "SELECT id FROM user_collection WHERE user_id = 'u1'",
        idx: "idx_user_collection_user_id",
      },
    ];
    for (const p of plans) {
      const detail = (
        sqlite.prepare(`EXPLAIN QUERY PLAN ${p.q}`).all() as Array<{ detail: string }>
      )
        .map((r) => r.detail)
        .join(" | ");
      assert.ok(detail.includes(p.idx), `Expected ${p.idx}, got: ${detail}`);
    }
  } finally {
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PR 3 Knowledge level enforces minimum evidence, breadth, and anti-gaming difficulty caps", async () => {
  const { evaluateKnowledgeLevel, JHQ_EPOCHS, JHQ_CATEGORIES } = await loadModules();
  // Too few unique questions (<15) -> insufficient_data
  const tooFew = evaluateKnowledgeLevel(
    makeAnswers(10, { difficulty: 4, eras: JHQ_EPOCHS, correctRatio: 1, prefix: "FEW" }, JHQ_CATEGORIES)
  );
  assert.equal(tooFew.level, "insufficient_data");
  assert.equal(tooFew.cappedReason, "min_15_unique_questions");

  // Single epoch -> insufficient_data
  const oneEra = evaluateKnowledgeLevel(
    makeAnswers(20, { difficulty: 4, eras: [JHQ_EPOCHS[0]], correctRatio: 1, prefix: "ONE" }, JHQ_CATEGORIES)
  );
  assert.equal(oneEra.level, "insufficient_data");
  assert.equal(oneEra.cappedReason, "min_2_epochs");

  // Duplicate answers to same question ID don't inflate unique count
  const duped: TrustedAnswerSample[] = Array.from({ length: 20 }, (_, i) => ({
    questionId: "SAME-Q",
    isCorrect: true,
    difficulty: 5,
    era: JHQ_EPOCHS[i % 4],
    category: JHQ_CATEGORIES[0],
    answeredAt: `2026-12-01T10:${String(i).padStart(2, "0")}:00.000Z`,
  }));
  assert.equal(evaluateKnowledgeLevel(duped).level, "insufficient_data");

  // 50 perfect easy questions (diff=1) across 4 epochs -> capped at historian (NOT expert!)
  const easyOnly = evaluateKnowledgeLevel(
    makeAnswers(50, {
      difficulty: 1,
      eras: JHQ_EPOCHS.slice(0, 4),
      correctRatio: 1,
      prefix: "EASY",
    }, JHQ_CATEGORIES)
  );
  assert.equal(easyOnly.level, "historian");
  assert.equal(easyOnly.cappedFrom, "expert");
  assert.equal(easyOnly.cappedReason, "expert_requires_avg_diff_3");

  // 45 perfect hard questions across only 2 epochs -> capped at student
  const narrow = evaluateKnowledgeLevel(
    makeAnswers(45, {
      difficulty: 4,
      eras: JHQ_EPOCHS.slice(0, 2),
      correctRatio: 1,
      prefix: "NAR",
    }, JHQ_CATEGORIES)
  );
  assert.equal(narrow.level, "student");
  assert.equal(narrow.cappedFrom, "expert");

  // 40 hard questions across 4 epochs at 90% -> expert!
  const expert = evaluateKnowledgeLevel(
    makeAnswers(40, {
      difficulty: 4,
      eras: JHQ_EPOCHS.slice(0, 4),
      correctRatio: 0.9,
      prefix: "EXP",
    }, JHQ_CATEGORIES)
  );
  assert.equal(expert.level, "expert");
  assert.equal(expert.cappedFrom, null);
});

test("PR 3 Cohort retention separates classic exact-day (D0+N) from rolling return (>=D0+N)", async () => {
  const { computeCohortRetention, addUtcDays } = await loadModules();
  const refDay = "2026-12-20";
  const d0Mature = "2026-11-01"; // 49 days before refDay -> mature for D1, D7, D14, D30
  const d0Immature = "2026-12-10"; // 10 days before refDay -> mature for D1, D7 ONLY

  const summary = computeCohortRetention(
    [
      {
        actorKey: "a1",
        cohortDay: d0Mature,
        // Active on exact D1 and D12 (NOT exact D7, NOT exact D30), and D35 (rolling D30+!)
        activeDays: new Set([
          d0Mature,
          addUtcDays(d0Mature, 1),
          addUtcDays(d0Mature, 12),
          addUtcDays(d0Mature, 35),
        ]),
      },
      {
        actorKey: "a2",
        cohortDay: d0Immature,
        // Active on exact D7
        activeDays: new Set([d0Immature, addUtcDays(d0Immature, 7)]),
      },
    ],
    refDay
  );

  // D1: both mature; a1 exact, a2 not -> 50%
  assert.equal(summary.overall.d1.matureCount, 2);
  assert.equal(summary.overall.d1.classicExactPct, 50);
  assert.equal(summary.overall.d1.rollingReturnPct, 100);

  // D7: both mature; a2 exact (50%), both returned >= D7 (100%)
  assert.equal(summary.overall.d7.matureCount, 2);
  assert.equal(summary.overall.d7.classicExactCount, 1);
  assert.equal(summary.overall.d7.classicExactPct, 50);
  assert.equal(summary.overall.d7.rollingReturnPct, 100);

  // D30: ONLY a1 mature; exact D30 = 0%, rolling D30+ (day 35) = 100%!
  assert.equal(summary.overall.d30.matureCount, 1);
  assert.equal(summary.overall.d30.classicExactPct, 0);
  assert.equal(summary.overall.d30.rollingReturnPct, 100);

  // Immature cohort row D30 must be null (NOT 0%)
  const immRow = summary.weeklyCohorts.find((r) => r.cohortWeekStart === "2026-12-07");
  assert.ok(immRow);
  assert.equal(immRow!.horizons.d30.matureCount, 0);
  assert.equal(immRow!.horizons.d30.classicExactPct, null);
  assert.equal(immRow!.horizons.d30.rollingReturnPct, null);
});

test("PR 3 Segmentation, streaks, and email PII masking follow documented rules", async () => {
  const { classifyUserSegments, computeDailyStreaks, maskEmail } = await loadModules();
  const refDay = "2026-12-20";
  assert.equal(maskEmail("alexander@jewishquiz.gtags.link"), "al***@jewishquiz.gtags.link");

  const daily = classifyUserSegments({
    registeredDay: "2026-11-01",
    lastActiveDay: refDay,
    activeDaysLast7: 5,
    sessionsLast14: 6,
    totalSessionsStarted: 12,
    uniqueTrustedQuestions: 45,
    epochsCovered: 4,
    knowledgeLevel: "expert",
    refDay,
  });
  assert.equal(daily.primary, "daily_player");
  assert.ok(daily.all.includes("high_knowledge"));
  assert.ok(daily.all.includes("learning_enthusiast"));

  const dormant = classifyUserSegments({
    registeredDay: "2026-10-01",
    lastActiveDay: "2026-10-15",
    activeDaysLast7: 0,
    sessionsLast14: 0,
    totalSessionsStarted: 1,
    uniqueTrustedQuestions: 3,
    epochsCovered: 1,
    knowledgeLevel: "insufficient_data",
    refDay,
  });
  assert.equal(dormant.primary, "dormant");

  const atRisk = classifyUserSegments({
    registeredDay: "2026-10-01",
    lastActiveDay: "2026-12-02",
    activeDaysLast7: 0,
    sessionsLast14: 0,
    totalSessionsStarted: 4,
    uniqueTrustedQuestions: 10,
    epochsCovered: 2,
    knowledgeLevel: "insufficient_data",
    refDay,
  });
  assert.equal(atRisk.primary, "at_risk");

  const fresh = classifyUserSegments({
    registeredDay: "2026-12-18",
    lastActiveDay: "2026-12-19",
    activeDaysLast7: 2,
    sessionsLast14: 1,
    totalSessionsStarted: 1,
    uniqueTrustedQuestions: 4,
    epochsCovered: 1,
    knowledgeLevel: "insufficient_data",
    refDay,
  });
  assert.equal(fresh.primary, "new_user");

  const streaks = computeDailyStreaks(
    ["2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-10"],
    refDay
  );
  assert.equal(streaks.currentStreak, 4);
  assert.equal(streaks.bestStreak, 4);
});

test("PR 3 Directory, Individual Profile, and Intelligence APIs preserve privacy and separate explicit vs inferred prefs", async () => {
  const {
    db,
    gameAnswers,
    gameSessions,
    persons,
    userPreferences,
    users,
    hashPassword,
    JHQ_CATEGORIES,
    JHQ_EPOCHS,
    getIndividualUserProfile,
    getIntelligenceOverview,
    getUsersDirectory,
  } = await loadModules();
  const tag = crypto.randomUUID().slice(0, 8);
  const uid = `pr3-u-${tag}`;
  const sid = `pr3-s-${tag}`;
  const aid = `pr3-a-${tag}`;
  const email = `privacy.check.${tag}@example.org`;
  const now = new Date().toISOString();
  const samplePerson = await db.select({ id: persons.id }).from(persons).limit(1).get();

  await db
    .insert(users)
    .values({
      id: uid,
      email,
      username: uid,
      displayName: "PR3 Test Learner",
      passwordHash: hashPassword("TestPassword!123"),
      role: "player",
      preferredLocale: "ru",
      status: "active",
      createdAt: now,
      updatedAt: now,
    })
    .run();

  await db
    .insert(userPreferences)
    .values({
      userId: uid,
      preferredFormatsJson: JSON.stringify(["crossword", "classic"]),
      preferredEpochsJson: JSON.stringify([JHQ_EPOCHS[0]]),
      preferredCategoriesJson: JSON.stringify([JHQ_CATEGORIES[2]]),
      preferredTopicsJson: "[]",
      dailyTaskVolume: 15,
      difficultyPreference: 3,
      preferredLanguage: "ru",
      frequency: "daily",
      deliveryTimeUtc: "08:00",
      timezone: "UTC",
      repeatMode: "no_repeats",
      notificationChannelsJson: JSON.stringify(["in_app"]),
      subscriptionStatus: "active",
      updatedAt: now,
    })
    .run();

  await db
    .insert(gameSessions)
    .values({
      id: sid,
      userId: uid,
      guestToken: null,
      mode: "detective",
      configJson: "{}",
      questionPayloadJson: "[]",
      currentIndex: 1,
      score: 100,
      maxScore: 100,
      correctCount: 1,
      totalQuestions: 1,
      status: "completed",
      startedAt: now,
      completedAt: now,
    })
    .run();

  await db
    .insert(gameAnswers)
    .values({
      id: aid,
      sessionId: sid,
      questionIndex: 0,
      questionId: `PR3-Q-${tag}`,
      personId: samplePerson?.id ?? null,
      submittedPayloadJson: "{}",
      isCorrect: true,
      hintsUsed: 0,
      pointsAwarded: 100,
      timeMs: 2500,
      answeredAt: now,
    })
    .run();

  try {
    const dir = await getUsersDirectory({ q: uid, limit: 20, offset: 0 });
    assert.equal(dir.meta.rubricAttemptsExcluded, true);
    const row = dir.items.find((r) => r.id === uid);
    assert.ok(row);
    assert.equal(row!.explicitFormatsConfigured, true);
    assert.deepEqual(row!.preferredFormats, ["crossword", "classic"]);
    assert.equal(row!.knowledgeLevel, "insufficient_data");
    // Minimal PII: raw email and passwordHash must never appear
    const rawJson = JSON.stringify(row);
    assert.ok(!rawJson.includes(email));
    assert.ok(!rawJson.includes("passwordHash"));
    assert.ok(row!.maskedEmail.includes("***@example.org"));

    const profile = await getIndividualUserProfile(uid);
    assert.ok(profile);
    assert.equal(profile!.preferences.explicit.dailyTaskVolume, 15);
    assert.equal(profile!.preferences.explicit.subscriptionStatus, "active");
    // Inferred behavioral format is "detective", distinct from explicit ["crossword", "classic"]
    assert.equal(profile!.preferences.inferredModes[0]?.mode, "detective");
    assert.equal(profile!.learning.rubricAttemptsExcluded, true);

    const intel = await getIntelligenceOverview();
    assert.equal(intel.meta.rubricAttemptsExcluded, true);
    assert.equal(intel.epochHeatmap.length, 6);
    assert.equal(intel.topicIntelligence.length, 8);
    assert.equal(intel.segments.length, 8);
    assert.ok(intel.preferencesComparison.explicitFormats.some((f) => f.format === "crossword"));
  } finally {
    await db.delete(gameAnswers).where(eq(gameAnswers.id, aid)).run();
    await db.delete(gameSessions).where(eq(gameSessions.id, sid)).run();
    await db.delete(userPreferences).where(eq(userPreferences.userId, uid)).run();
    await db.delete(users).where(eq(users.id, uid)).run();
  }
});
