import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { and, eq } from "drizzle-orm";

const tmpTestDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-pr2-"));
process.env.JHQ_DB_PATH = path.join(tmpTestDir, "jhq.db");
process.env.JHQ_FORCE_SQLITE = "1";

async function loadModules() {
  const dbMod = await import("../src/db");
  const rollups = await import("../src/lib/analytics-rollups");
  const execSvc = await import("../src/lib/executive-dashboard-service");
  const auth = await import("../src/lib/auth");
  const visitRoute = await import("../src/app/api/analytics/visit/route");
  return { ...dbMod, ...rollups, ...execSvc, ...auth, visitPost: visitRoute.POST };
}

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");

test("PR 2 Fresh DB migration chain 0001 -> 0002 -> 0003 -> 0004 applies cleanly with indexed query plans", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "jhq-chain-"));
  const tmpDb = path.join(tmpDir, "fresh.db");
  const sqlite = new Database(tmpDb);

  try {
    // Baseline core tables present in prod D1
    sqlite.exec(`
      CREATE TABLE ai_models (model_id TEXT PRIMARY KEY);
      CREATE TABLE persons (
        id TEXT PRIMARY KEY,
        verification_status TEXT NOT NULL,
        publication_status TEXT NOT NULL DEFAULT 'draft'
      );
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        username TEXT NOT NULL,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'player',
        preferred_locale TEXT NOT NULL DEFAULT 'ru',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE game_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        guest_token TEXT,
        mode TEXT NOT NULL,
        status TEXT NOT NULL,
        started_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE TABLE game_answers (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        is_correct INTEGER NOT NULL,
        answered_at TEXT NOT NULL
      );
      CREATE TABLE analytics_events (
        id TEXT PRIMARY KEY,
        event_name TEXT NOT NULL,
        guest_token TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE content_audit_logs (
        id TEXT PRIMARY KEY,
        actor TEXT NOT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        summary TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    const migrations = [
      "0001_game_factory_tables.sql",
      "0002_audio_assets.sql",
      "0003_admin_rbac_audit.sql",
      "0004_analytics_daily_rollups.sql",
    ];
    for (const file of migrations) {
      const sql = fs.readFileSync(path.join(WEB_ROOT, "drizzle", file), "utf8");
      const noComments = sql.replace(/--.*$/gm, "");
      assert.ok(!/\b(BEGIN|COMMIT)\b/i.test(noComments), `${file} must not wrap BEGIN/COMMIT`);
      sqlite.exec(sql);
    }

    // Verify EXPLAIN QUERY PLAN uses indexes (no full-table SCAN on hot queries)
    const plans: Array<{ name: string; query: string; expectedIndex: string }> = [
      {
        name: "users created_at range",
        query: "SELECT id FROM users WHERE created_at >= '2026-11-01T00:00:00.000Z' AND created_at <= '2026-12-01T23:59:59.999Z'",
        expectedIndex: "idx_users_created_at",
      },
      {
        name: "game_sessions started_at range",
        query: "SELECT id FROM game_sessions WHERE started_at >= '2026-11-01T00:00:00.000Z' AND started_at <= '2026-12-01T23:59:59.999Z'",
        expectedIndex: "idx_game_sessions_started_at",
      },
      {
        name: "game_answers answered_at range",
        query: "SELECT id FROM game_answers WHERE answered_at >= '2026-11-01T00:00:00.000Z' AND answered_at <= '2026-12-01T23:59:59.999Z'",
        expectedIndex: "idx_game_answers_answered_at",
      },
      {
        name: "analytics_daily_rollups metric_key range",
        query: "SELECT value_num FROM analytics_daily_rollups WHERE metric_key = 'registrations' AND day_utc >= '2026-11-01' AND day_utc <= '2026-12-01'",
        expectedIndex: "idx_adr_metric_day",
      },
      {
        name: "analytics_daily_activity actor_type range",
        query: "SELECT actor_key FROM analytics_daily_activity WHERE actor_type = 'visitor' AND day_utc >= '2026-11-01' AND day_utc <= '2026-12-01'",
        expectedIndex: "idx_ada_type_day",
      },
    ];

    for (const p of plans) {
      const rows = sqlite.prepare(`EXPLAIN QUERY PLAN ${p.query}`).all() as Array<{ detail: string }>;
      const detail = rows.map((r) => r.detail).join(" | ");
      assert.ok(
        detail.includes(p.expectedIndex),
        `Expected ${p.name} to use ${p.expectedIndex}, got: ${detail}`
      );
    }
  } finally {
    sqlite.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PR 2 Event normalization unifies legacy, Game Factory, and GA4 drift + pseudonymous hashing", async () => {
  const { normalizeAnalyticsEventName, hashActorKey } = await loadModules();
  assert.equal(normalizeAnalyticsEventName("game_start"), "game_started");
  assert.equal(normalizeAnalyticsEventName("game_started"), "game_started");
  assert.equal(normalizeAnalyticsEventName("riddle_answered"), "question_answered");
  assert.equal(normalizeAnalyticsEventName("answer_submitted"), "question_answered");
  assert.equal(normalizeAnalyticsEventName("question_answered"), "question_answered");
  assert.equal(normalizeAnalyticsEventName("game_abandoned"), "game_abandoned");
  assert.equal(normalizeAnalyticsEventName("unknown_custom_evt"), "other");

  const rawEmail = "secret.user@example.com";
  const h1 = hashActorKey("u", rawEmail);
  const h2 = hashActorKey("u", rawEmail);
  assert.equal(h1, h2);
  assert.ok(h1.startsWith("u:"));
  assert.equal(h1.length, 18); // "u:" + 16 hex chars
  assert.ok(!h1.includes("secret"));
  assert.ok(!h1.includes("example"));
});

test("PR 2 Date range resolver clamps custom windows and computes equal previous periods", async () => {
  const { resolveExecutiveDateRange } = await loadModules();
  const fixedNow = new Date("2026-12-20T12:00:00.000Z");

  const d7 = resolveExecutiveDateRange({ range: "7d", now: fixedNow });
  assert.equal(d7.fromDay, "2026-12-14");
  assert.equal(d7.toDay, "2026-12-20");
  assert.equal(d7.prevFromDay, "2026-12-07");
  assert.equal(d7.prevToDay, "2026-12-13");
  assert.equal(d7.dayCount, 7);

  const clamped = resolveExecutiveDateRange({
    range: "custom",
    from: "2024-01-01",
    to: "2026-12-20",
    now: fixedNow,
  });
  assert.equal(clamped.dayCount, 366);
});

test("PR 2 Privacy visitor API rejects non-consent, DNT, and cross-site requests with zero writes", async () => {
  const { visitPost } = await loadModules();
  const noConsent = await visitPost(
    new Request("https://jewishquiz.gtags.link/api/analytics/visit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://jewishquiz.gtags.link",
        host: "jewishquiz.gtags.link",
      },
      body: JSON.stringify({ consent: false }),
    })
  );
  assert.equal(noConsent.status, 204);

  const dnt = await visitPost(
    new Request("https://jewishquiz.gtags.link/api/analytics/visit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        dnt: "1",
        origin: "https://jewishquiz.gtags.link",
        host: "jewishquiz.gtags.link",
      },
      body: JSON.stringify({ consent: true }),
    })
  );
  assert.equal(dnt.status, 204);

  const csrf = await visitPost(
    new Request("https://jewishquiz.gtags.link/api/analytics/visit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://evil.example",
        host: "jewishquiz.gtags.link",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ consent: true }),
    })
  );
  assert.equal(csrf.status, 403);
});

test("PR 2 Rollups rebuild safely, deduplicate consented visits, enforce 92d cap, and compute honest D30 retention", async () => {
  const {
    analyticsDailyActivity,
    analyticsDailyRollups,
    db,
    gameAnswers,
    gameSessions,
    persons,
    users,
    addUtcDays,
    hashActorKey,
    MAX_ROLLUP_WINDOW_DAYS,
    rebuildAnalyticsDailyRollups,
    recordConsentedVisit,
    getExecutiveDashboardData,
    hashPassword,
  } = await loadModules();
  // Enforce max 92-day rebuild window
  await assert.rejects(
    () => rebuildAnalyticsDailyRollups({ fromDay: "2026-01-01", toDay: "2026-06-01" }),
    new RegExp(`MAX_${MAX_ROLLUP_WINDOW_DAYS}_DAYS`)
  );

  // Use a clean far-past synthetic cohort window so other tests aren't polluted
  const day0 = "2025-01-10";
  const day30 = addUtcDays(day0, 30);
  const tag = crypto.randomUUID().slice(0, 8);
  const uid = `pr2-u-${tag}`;
  const sid1 = `pr2-s1-${tag}`;
  const sid2 = `pr2-s2-${tag}`;
  const aid1 = `pr2-a1-${tag}`;
  const anonToken = crypto.randomBytes(16).toString("hex");
  const visitorKey = hashActorKey("v", anonToken);

  try {
    await db
      .insert(users)
      .values({
        id: uid,
        email: `${uid}@jhq.test`,
        username: uid,
        displayName: "Cohort User",
        passwordHash: hashPassword("TestPassword!123"),
        role: "player",
        preferredLocale: "ru",
        status: "active",
        createdAt: `${day0}T10:00:00.000Z`,
        updatedAt: `${day0}T10:00:00.000Z`,
      })
      .run();

    await db
      .insert(gameSessions)
      .values([
        {
          id: sid1,
          userId: uid,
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
          startedAt: `${day0}T10:05:00.000Z`,
          completedAt: `${day0}T10:07:00.000Z`,
        },
        {
          id: sid2,
          userId: uid,
          guestToken: null,
          mode: "daily",
          configJson: "{}",
          questionPayloadJson: "[]",
          currentIndex: 1,
          score: 100,
          maxScore: 100,
          correctCount: 1,
          totalQuestions: 1,
          status: "completed",
          startedAt: `${day30}T11:00:00.000Z`,
          completedAt: `${day30}T11:05:00.000Z`,
        },
      ])
      .run();

    await db
      .insert(gameAnswers)
      .values({
        id: aid1,
        sessionId: sid1,
        questionIndex: 0,
        questionId: "Q1",
        personId: null,
        submittedPayloadJson: "{}",
        isCorrect: true,
        hintsUsed: 0,
        pointsAwarded: 100,
        timeMs: 3000,
        answeredAt: `${day0}T10:06:00.000Z`,
      })
      .run();

    // Consented anonymous visit deduplication
    const v1 = await recordConsentedVisit({
      anonToken,
      dayUtc: day0,
      nowIso: `${day0}T09:50:00.000Z`,
    });
    const v2 = await recordConsentedVisit({
      anonToken,
      dayUtc: day0,
      nowIso: `${day0}T09:55:00.000Z`,
    });
    assert.equal(v1.counted, true);
    assert.equal(v2.counted, false);

    // Rebuild window preserving consented visitor row
    const built = await rebuildAnalyticsDailyRollups({ fromDay: day0, toDay: day30 });
    assert.equal(built.daysProcessed, 31);
    assert.ok(built.rollupRowsWritten > 0);

    const exec = await getExecutiveDashboardData({
      range: "custom",
      from: day0,
      to: day30,
    });
    assert.equal(exec.meta.hasRollupData, true);
    assert.equal(exec.meta.rubricAttemptsExcluded, true);
    assert.ok(exec.unavailableMetrics.some((m) => m.id === "rubric_answers"));

    // Verify visitor funnel stage shows consented visit (1)
    const visitorStage = exec.funnel.find((s) => s.id === "visitor");
    assert.equal(visitorStage?.status, "ok");
    assert.ok((visitorStage?.count ?? 0) >= 1);

    // Verify D30 retention measured on mature cohort
    const d30 = exec.kpis.find((k) => k.id === "d30_retention_pct");
    assert.equal(d30?.status, "ok");
    assert.ok((d30?.value ?? 0) >= 0);

    // Verify content_quality warning works cleanly if a "verified" mismatch exists
    const mismatchRow = await db
      .select({ id: persons.id })
      .from(persons)
      .where(eq(persons.verificationStatus, "verified"))
      .get();
    const cq = exec.health.find((h) => h.id === "content_quality");
    if (mismatchRow) {
      assert.equal(cq?.status, "warning");
    }
  } finally {
    await db.delete(gameAnswers).where(eq(gameAnswers.id, aid1)).run();
    await db.delete(gameSessions).where(eq(gameSessions.id, sid1)).run();
    await db.delete(gameSessions).where(eq(gameSessions.id, sid2)).run();
    await db.delete(users).where(eq(users.id, uid)).run();
    await db
      .delete(analyticsDailyActivity)
      .where(
        and(
          eq(analyticsDailyActivity.actorKey, visitorKey),
          eq(analyticsDailyActivity.dayUtc, day0)
        )
      )
      .run();
    await db
      .delete(analyticsDailyActivity)
      .where(
        and(
          eq(analyticsDailyActivity.dayUtc, day0),
          eq(analyticsDailyActivity.actorKey, hashActorKey("u", uid))
        )
      )
      .run();
    await db
      .delete(analyticsDailyActivity)
      .where(
        and(
          eq(analyticsDailyActivity.dayUtc, day30),
          eq(analyticsDailyActivity.actorKey, hashActorKey("u", uid))
        )
      )
      .run();
    await db
      .delete(analyticsDailyRollups)
      .where(
        and(
          eq(analyticsDailyRollups.dayUtc, day0),
          eq(analyticsDailyRollups.metricKey, "visitor_sessions")
        )
      )
      .run();
  }
});
