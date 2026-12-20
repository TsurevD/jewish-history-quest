import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr8a-"));
process.env.JHQ_DB_PATH = path.join(tmpDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const svc = await import("../src/lib/daily-quest-prefs-service");
  const constants = await import("../src/lib/daily-quest-constants");
  return { ...dbMod, ...svc, ...constants };
}

test("PR8A: save preferences, validate allowlists, and lifecycle activate/pause/resume/cancel", async () => {
  const {
    db,
    users,
    analyticsEvents,
    getUserDailyQuestPreferences,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "u-dq-1",
      email: "dq1@jhq.test",
      username: "dq1",
      displayName: "DQ Learner",
      passwordHash: "hash",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  const def = await getUserDailyQuestPreferences("u-dq-1");
  assert.equal(def.subscriptionStatus, "not_configured");
  assert.equal(def.dailyTaskVolume, 10);

  const saved = await saveUserDailyQuestPreferences("u-dq-1", {
    preferredFormats: ["crossword", "quiz", "INVALID_FORMAT"],
    preferredEpochs: ["Древний мир", "XX век", "UNKNOWN_EPOCH"],
    preferredCategories: ["Наука"],
    preferredTopics: ["Иерусалим", "сионизм"],
    dailyTaskVolume: 15,
    difficultyPreference: 4,
    preferredLanguage: "ru",
    frequency: "weekdays",
    deliveryTimeUtc: "07:30",
    timezone: "Asia/Jerusalem",
    repeatMode: "spaced_repetition",
    notificationChannels: ["in_app", "email"],
  });

  assert.deepEqual(saved.preferredFormats, ["crossword", "quiz"]);
  assert.deepEqual(saved.preferredEpochs, ["Древний мир", "XX век"]);
  assert.equal(saved.dailyTaskVolume, 15);
  assert.equal(saved.difficultyPreference, 4);
  assert.equal(saved.deliveryTimeUtc, "07:30");

  const active = await transitionDailyQuestSubscription("u-dq-1", "activate");
  assert.equal(active.subscriptionStatus, "active");

  const paused = await transitionDailyQuestSubscription("u-dq-1", "pause");
  assert.equal(paused.subscriptionStatus, "paused");

  const resumed = await transitionDailyQuestSubscription("u-dq-1", "resume");
  assert.equal(resumed.subscriptionStatus, "active");

  const cancelled = await transitionDailyQuestSubscription("u-dq-1", "cancel");
  assert.equal(cancelled.subscriptionStatus, "cancelled");

  const events = await db.select().from(analyticsEvents).all();
  assert.equal(events.filter((e) => e.eventName === "preference_updated").length, 5);
});

test("H1: all 6 canonical frequency values persist, reload, and survive subscription lifecycle; invalid values reject", async () => {
  const {
    db,
    users,
    ALLOWED_FREQUENCIES,
    getSqlite,
    getUserDailyQuestPreferences,
    saveUserDailyQuestPreferences,
    transitionDailyQuestSubscription,
  } = await loadModules();

  const ts = new Date().toISOString();
  await db
    .insert(users)
    .values({
      id: "u-dq-freq",
      email: "dqfreq@jhq.test",
      username: "dqfreq",
      displayName: "Freq Tester",
      passwordHash: "hash",
      role: "player",
      status: "active",
      createdAt: ts,
      updatedAt: ts,
    })
    .run();

  assert.deepEqual([...ALLOWED_FREQUENCIES], [
    "daily",
    "weekdays",
    "weekends",
    "3x_week",
    "weekly",
    "custom",
  ]);

  for (const freq of ALLOWED_FREQUENCIES) {
    const saved = await saveUserDailyQuestPreferences("u-dq-freq", {
      preferredFormats: ["quiz"],
      frequency: freq,
    });
    assert.equal(saved.frequency, freq);
    const reloaded = await getUserDailyQuestPreferences("u-dq-freq");
    assert.equal(reloaded.frequency, freq);
  }

  // Partial update omitting frequency preserves existing value ('custom')
  const partial = await saveUserDailyQuestPreferences("u-dq-freq", {
    dailyTaskVolume: 20,
  });
  assert.equal(partial.frequency, "custom");
  assert.equal(partial.dailyTaskVolume, 20);

  // Switch specifically to '3x_week' and verify full lifecycle
  await saveUserDailyQuestPreferences("u-dq-freq", { frequency: "3x_week" });
  const act = await transitionDailyQuestSubscription("u-dq-freq", "activate");
  assert.equal(act.frequency, "3x_week");
  assert.equal(act.subscriptionStatus, "active");

  // Service-level invalid frequency rejection
  for (const bad of ["hourly", "", null, 42, "twice_daily"]) {
    await assert.rejects(
      () => saveUserDailyQuestPreferences("u-dq-freq", { frequency: bad }),
      /INVALID_FREQUENCY/
    );
  }

  // SQL CHECK constraint rejection
  const raw = getSqlite();
  assert.throws(() => {
    raw
      .prepare(
        `UPDATE user_preferences SET frequency = 'bogus_freq' WHERE user_id = 'u-dq-freq'`
      )
      .run();
  }, /CHECK constraint failed/i);
});

test("H1: forward migration 0010 upgrades pre-0010 user_preferences preserving legacy weekly/custom rows", () => {
  const migDbPath = path.join(tmpDir, "mig-0010.db");
  const d = new Database(migDbPath);
  d.pragma("foreign_keys = ON");

  // Minimal prerequisite legacy tables for 0005 FK
  d.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE game_answers (person_id TEXT, session_id TEXT, is_correct INTEGER);
    CREATE TABLE game_sessions (user_id TEXT, started_at TEXT);
    CREATE TABLE user_collection (user_id TEXT);
    INSERT INTO users (id) VALUES ('leg-weekly'), ('leg-custom'), ('new-3x');
  `);

  const m0005 = fs.readFileSync(
    path.join(process.cwd(), "drizzle", "0005_user_preferences.sql"),
    "utf8"
  );
  d.exec(m0005);

  const ts = "2026-12-20T00:00:00.000Z";
  d.prepare(
    `INSERT INTO user_preferences (user_id, frequency, updated_at) VALUES (?, ?, ?)`
  ).run("leg-weekly", "weekly", ts);
  d.prepare(
    `INSERT INTO user_preferences (user_id, frequency, updated_at) VALUES (?, ?, ?)`
  ).run("leg-custom", "custom", ts);

  // Confirm pre-0010 DB rejects '3x_week'
  assert.throws(() => {
    d.prepare(
      `INSERT INTO user_preferences (user_id, frequency, updated_at) VALUES (?, ?, ?)`
    ).run("new-3x", "3x_week", ts);
  }, /CHECK constraint failed/i);

  // Apply forward migration 0010 (no BEGIN/COMMIT check too)
  const m0010 = fs.readFileSync(
    path.join(process.cwd(), "drizzle", "0010_user_preferences_frequency.sql"),
    "utf8"
  );
  const stripped = m0010
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ""))
    .join("\n");
  assert.equal(/\bBEGIN\b|\bCOMMIT\b/i.test(stripped), false);

  d.exec(m0010);

  // Existing rows preserved intact
  const rows = d
    .prepare(`SELECT user_id, frequency FROM user_preferences ORDER BY user_id`)
    .all() as Array<{ user_id: string; frequency: string }>;
  assert.deepEqual(rows, [
    { user_id: "leg-custom", frequency: "custom" },
    { user_id: "leg-weekly", frequency: "weekly" },
  ]);

  // '3x_week' now succeeds; invalid value still fails CHECK
  d.prepare(
    `INSERT INTO user_preferences (user_id, frequency, updated_at) VALUES (?, ?, ?)`
  ).run("new-3x", "3x_week", ts);
  assert.throws(() => {
    d.prepare(`UPDATE user_preferences SET frequency = 'never' WHERE user_id = 'new-3x'`).run();
  }, /CHECK constraint failed/i);

  // Index recreated
  const idx = d
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_user_pref_status'`)
    .get();
  assert.ok(idx);
  d.close();
});
