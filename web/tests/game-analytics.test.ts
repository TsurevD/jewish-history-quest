import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { MYTHS_DECKS } from "../src/lib/rubrics/myths";
import { CALENDAR_QUIZZES } from "../src/lib/rubrics/calendar";

const tmpTestDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr4-"));
process.env.JHQ_DB_PATH = path.join(tmpTestDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const grader = await import("../src/lib/rubric-grader");
  const analytics = await import("../src/lib/game-analytics-service");
  const rubricRoute = await import("../src/app/api/rubrics/answer/route");
  const eventRoute = await import("../src/app/api/analytics/game-event/route");
  return {
    ...grader,
    ...analytics,
    rubricAnswerPost: rubricRoute.POST,
    gameEventPost: eventRoute.POST,
  };
}

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");

test("PR 4 Migration chain 0001..0006 applies cleanly with heartbeat column & indexes", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr4-chain-"));
  const sqlite = new Database(path.join(tmpDir, "fresh.db"));
  try {
    sqlite.exec(`
      CREATE TABLE ai_models (model_id TEXT PRIMARY KEY);
      CREATE TABLE persons (id TEXT PRIMARY KEY, verification_status TEXT NOT NULL, publication_status TEXT NOT NULL DEFAULT 'draft');
      CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT NOT NULL, username TEXT NOT NULL, display_name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'player', preferred_locale TEXT NOT NULL DEFAULT 'ru', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE game_sessions (id TEXT PRIMARY KEY, user_id TEXT, guest_token TEXT, mode TEXT NOT NULL, status TEXT NOT NULL, started_at TEXT NOT NULL, completed_at TEXT);
      CREATE TABLE game_answers (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, question_id TEXT NOT NULL, person_id TEXT, is_correct INTEGER NOT NULL, answered_at TEXT NOT NULL);
      CREATE TABLE rubric_attempts (id TEXT PRIMARY KEY, rubric_slug TEXT NOT NULL, is_correct INTEGER NOT NULL);
      CREATE TABLE user_collection (id TEXT PRIMARY KEY, user_id TEXT);
      CREATE TABLE analytics_events (id TEXT PRIMARY KEY, event_name TEXT NOT NULL, mode TEXT, guest_token TEXT, created_at TEXT NOT NULL);
      CREATE TABLE content_audit_logs (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, summary TEXT NOT NULL, created_at TEXT NOT NULL);
    `);

    for (const file of [
      "0001_game_factory_tables.sql",
      "0002_audio_assets.sql",
      "0003_admin_rbac_audit.sql",
      "0004_analytics_daily_rollups.sql",
      "0005_user_preferences.sql",
      "0006_game_analytics.sql",
    ]) {
      const sql = fs.readFileSync(path.join(WEB_ROOT, "drizzle", file), "utf8");
      assert.ok(!/\b(BEGIN|COMMIT)\b/i.test(sql.replace(/--.*$/gm, "")));
      sqlite.exec(sql);
    }

    const cols = (sqlite.prepare("PRAGMA table_info(game_sessions)").all() as Array<{ name: string }>).map(
      (c) => c.name
    );
    assert.ok(cols.includes("last_activity_at"));
  } finally {
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PR 4 Server-side rubric grader covers all datasets and blocks spoofed isCorrect payloads", async () => {
  const { getRubricAnswerKeyMap, gradeRubricAnswer, rubricAnswerPost } = await loadModules();
  const keyMap = getRubricAnswerKeyMap();
  assert.ok(keyMap.size >= 800, `Expected >= 800 indexed rubric keys, got ${keyMap.size}`);

  // Choice question graded accurately
  const calQ = CALENDAR_QUIZZES[0].questions[0];
  assert.deepEqual(
    gradeRubricAnswer({ rubricSlug: "calendar", questionId: calQ.id, selectedIndex: calQ.correctIndex }),
    { ok: true, isCorrect: true }
  );
  assert.deepEqual(
    gradeRubricAnswer({
      rubricSlug: "calendar",
      questionId: calQ.id,
      selectedIndex: (calQ.correctIndex + 1) % calQ.options.length,
    }),
    { ok: true, isCorrect: false }
  );

  // Boolean question (myths)
  const myth = MYTHS_DECKS[0].cards[0];
  assert.deepEqual(
    gradeRubricAnswer({ rubricSlug: "myths", questionId: myth.id, selectedBoolean: myth.isTrue }),
    { ok: true, isCorrect: true }
  );
  assert.deepEqual(
    gradeRubricAnswer({ rubricSlug: "myths", questionId: myth.id, selectedBoolean: !myth.isTrue }),
    { ok: true, isCorrect: false }
  );

  // Unknown question rejected
  assert.deepEqual(
    gradeRubricAnswer({ rubricSlug: "calendar", questionId: "FAKE-999", selectedIndex: 0 }),
    { ok: false, code: "QUESTION_NOT_FOUND" }
  );

  // HTTP endpoint strictly rejects legacy client-trusted `{ isCorrect: true }` without answer choice
  const spoofedRes = await rubricAnswerPost(
    new Request("https://jewishquiz.gtags.link/api/rubrics/answer", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://jewishquiz.gtags.link",
        host: "jewishquiz.gtags.link",
      },
      body: JSON.stringify({ rubricSlug: "calendar", questionId: calQ.id, isCorrect: true }),
    })
  );
  assert.equal(spoofedRes.status, 400);
});

test("PR 4 Static game telemetry enforces allowlist and CSRF guard", async () => {
  const { gameEventPost } = await loadModules();
  const badFormat = await gameEventPost(
    new Request("https://jewishquiz.gtags.link/api/analytics/game-event", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://jewishquiz.gtags.link",
        host: "jewishquiz.gtags.link",
      },
      body: JSON.stringify({ eventName: "game_started", format: "arbitrary_evil_mode" }),
    })
  );
  assert.equal(badFormat.status, 400);

  const csrf = await gameEventPost(
    new Request("https://jewishquiz.gtags.link/api/analytics/game-event", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://attacker.test",
        host: "jewishquiz.gtags.link",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ eventName: "game_started", format: "crossword" }),
    })
  );
  assert.equal(csrf.status, 403);
});

test("PR 4 Game analytics overview compiles the real 20-format JHQ catalog honestly", async () => {
  const { getGameAnalyticsOverview } = await loadModules();
  const data = await getGameAnalyticsOverview();
  assert.equal(data.meta.serverGradedRubricsActive, true);
  assert.equal(data.formats.length, 20);
  const cw = data.formats.find((f) => f.format === "crossword");
  assert.equal(cw?.availableUnits, 1);
  assert.equal(cw?.publishedUnits, 1);
  const rebus = data.formats.find((f) => f.format === "rebus");
  assert.equal(rebus?.availableUnits, 10);
});
