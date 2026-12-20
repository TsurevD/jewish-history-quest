import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { and, eq } from "drizzle-orm";
import {
  contentAuditLogs,
  db,
  gameGenerationCandidates,
  gamePublications,
  gameSessions,
  getSqlite,
} from "../src/db";
import {
  requireGameFactoryRole,
  verifySameOriginRequest,
} from "../src/lib/game-factory/auth";
import {
  runAtomicSqlBatch,
  type MinimalD1Database,
  type MinimalD1PreparedStatement,
} from "../src/lib/game-factory/db-tx";
import {
  createAndExecuteGenerationRun,
  ensureGeneratorRegistrySeeded,
  getActivePublishedClientPayload,
  getCandidateDetail,
  getRunDetail,
  listFactoryOverview,
  listRuns,
  publishCandidate,
  revalidateCandidate,
  rollbackPublication,
  transitionCandidateStatus,
} from "../src/lib/game-factory/repository";
import { resolveGeneratorAiRoute } from "../src/lib/game-factory/runtime-policy";
import { assertNoSecretLeak, findSecretKeyLeaks } from "../src/lib/game-factory/serializer";
import { getWheelGame } from "../src/lib/wheel-game";
import type { RequestIdentity } from "../src/lib/identity";

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");
const MIGRATION_UP = path.join(WEB_ROOT, "drizzle", "0001_game_factory_tables.sql");
const MIGRATION_DOWN = path.join(WEB_ROOT, "drizzle-rollbacks", "0001_game_factory_tables.down.sql");
const D1_BASELINE_SCHEMA = path.join(WEB_ROOT, "var", "d1-export", "00-schema.sql");

function makeDisposableSqlite(label: string) {
  const tmpFile = path.join(
    os.tmpdir(),
    `jhq-pr1b-${label}-${Date.now()}-${Math.random().toString(16).slice(2)}.db`
  );
  const sqlite = new Database(tmpFile);
  sqlite.pragma("foreign_keys = ON");
  return { tmpFile, sqlite };
}

test("WP1: Migration 0001 applies cleanly over D1 baseline, enforces FK/CHECK/partial unique indexes, and rolls back cleanly", () => {
  const { tmpFile, sqlite } = makeDisposableSqlite("migration");
  try {
    const baseline = fs.readFileSync(D1_BASELINE_SCHEMA, "utf8");
    const upSql = fs.readFileSync(MIGRATION_UP, "utf8");
    const downSql = fs.readFileSync(MIGRATION_DOWN, "utf8");

    sqlite.exec(baseline);
    // 00-schema.sql sets PRAGMA foreign_keys = OFF; re-enable for strict FK verification.
    sqlite.pragma("foreign_keys = ON");
    const coreTablesBefore = (
      sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .all() as Array<{ name: string }>
    ).map((r) => r.name);

    sqlite.exec(upSql);
    const fkIssues = sqlite.pragma("foreign_key_check") as unknown[];
    assert.equal(fkIssues.length, 0);

    // Seed one valid generator & AI model to test FK enforcement
    sqlite
      .prepare(
        `INSERT INTO game_generator_registry (
          generator_id, format, name, version, status, orchestrator_agent,
          created_at, updated_at
        ) VALUES ('g1', 'crossword', 'Gen 1', '1.0.0', 'active', 'quest', '2026-12-19T00:00:00Z', '2026-12-19T00:00:00Z')`
      )
      .run();

    // Invalid CHECK constraints must fail
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO game_generator_registry (
            generator_id, format, name, version, status, orchestrator_agent,
            created_at, updated_at
          ) VALUES ('g-bad', 'crossword', 'Bad', '1.0.0', 'bogus', 'quest', '2026-12-19T00:00:00Z', '2026-12-19T00:00:00Z')`
        )
        .run()
    );
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO game_generator_registry (
            generator_id, format, name, version, status, orchestrator_agent,
            created_at, updated_at
          ) VALUES ('g-bad-agent', 'crossword', 'Bad', '1.0.0', 'active', 'unknown_agent', '2026-12-19T00:00:00Z', '2026-12-19T00:00:00Z')`
        )
        .run()
    );

    // FK violation on nonexistent generator_id & model_id
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO game_generation_runs (
            run_id, requested_by, format, theme, generator_id, generator_version, seed, started_at
          ) VALUES ('R-BAD-GEN', 'a@b.c', 'crossword', 't', 'missing_gen', '1.0.0', '1', '2026-12-19T00:00:00Z')`
        )
        .run()
    );
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO game_generation_runs (
            run_id, requested_by, format, theme, generator_id, generator_version, model_id, seed, started_at
          ) VALUES ('R-BAD-MODEL', 'a@b.c', 'crossword', 't', 'g1', '1.0.0', 'hf:missing/model', '1', '2026-12-19T00:00:00Z')`
        )
        .run()
    );

    // Valid run + idempotency partial unique index check
    sqlite
      .prepare(
        `INSERT INTO game_generation_runs (
          run_id, idempotency_key, requested_by, format, theme, language, difficulty, requested_count,
          status, generator_id, generator_version, runtime, seed, started_at
        ) VALUES ('R1', 'idem-1', 'a@b.c', 'crossword', 't', 'ru', 3, 1, 'completed', 'g1', '1.0.0', 'local_cpu', '1', '2026-12-19T00:00:00Z')`
      )
      .run();
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO game_generation_runs (
            run_id, idempotency_key, requested_by, format, theme, generator_id, generator_version, seed, started_at
          ) VALUES ('R2', 'idem-1', 'a@b.c', 'crossword', 't', 'g1', '1.0.0', '2', '2026-12-19T00:00:00Z')`
        )
        .run()
    );
    // Multiple NULL idempotency keys must be allowed
    sqlite
      .prepare(
        `INSERT INTO game_generation_runs (
          run_id, idempotency_key, requested_by, format, theme, generator_id, generator_version, seed, started_at
        ) VALUES ('R3', NULL, 'a@b.c', 'crossword', 't', 'g1', '1.0.0', '3', '2026-12-19T00:00:00Z')`
      )
      .run();
    sqlite
      .prepare(
        `INSERT INTO game_generation_runs (
          run_id, idempotency_key, requested_by, format, theme, generator_id, generator_version, seed, started_at
        ) VALUES ('R4', NULL, 'a@b.c', 'crossword', 't', 'g1', '1.0.0', '4', '2026-12-19T00:00:00Z')`
      )
      .run();

    // Candidate CHECK & partial unique index for active publication
    sqlite
      .prepare(
        `INSERT INTO game_generation_candidates (
          candidate_id, run_id, game_id, version, format, title, content_json, answer_key_json, created_at, updated_at
        ) VALUES ('C1', 'R1', 'G1', 1, 'crossword', 'T', '{}', '{}', '2026-12-19T00:00:00Z', '2026-12-19T00:00:00Z')`
      )
      .run();
    sqlite
      .prepare(
        `INSERT INTO game_generation_candidates (
          candidate_id, run_id, game_id, version, format, title, content_json, answer_key_json, created_at, updated_at
        ) VALUES ('C2', 'R1', 'G1', 2, 'crossword', 'T2', '{}', '{}', '2026-12-19T00:00:00Z', '2026-12-19T00:00:00Z')`
      )
      .run();
    sqlite
      .prepare(
        `INSERT INTO game_publications (
          publication_id, candidate_id, game_id, published_version, status, published_by, published_at
        ) VALUES ('P1', 'C1', 'G1', 1, 'published', 'admin@jhq', '2026-12-19T00:00:00Z')`
      )
      .run();
    // Second active published row for G1 MUST fail
    assert.throws(() =>
      sqlite
        .prepare(
          `INSERT INTO game_publications (
            publication_id, candidate_id, game_id, published_version, status, published_by, published_at
          ) VALUES ('P2', 'C2', 'G1', 2, 'published', 'admin@jhq', '2026-12-19T00:01:00Z')`
        )
        .run()
    );
    // Archived row for G1 is allowed
    sqlite
      .prepare(
        `INSERT INTO game_publications (
          publication_id, candidate_id, game_id, published_version, status, published_by, published_at
        ) VALUES ('P2-ARCH', 'C2', 'G1', 2, 'archived', 'admin@jhq', '2026-12-19T00:01:00Z')`
      )
      .run();

    // Down migration removes ONLY the 5 Game Factory tables; core tables stay intact
    sqlite.exec(downSql);
    const coreTablesAfter = (
      sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .all() as Array<{ name: string }>
    ).map((r) => r.name);
    assert.deepEqual(coreTablesAfter, coreTablesBefore);
  } finally {
    sqlite.close();
    fs.rmSync(tmpFile, { force: true });
  }
});

test("WP2: Dual-runtime runAtomicSqlBatch rolls back atomically on BOTH better-sqlite3 and D1 batch() paths", async () => {
  const { tmpFile, sqlite } = makeDisposableSqlite("tx");
  try {
    sqlite.exec(`CREATE TABLE tx_probe (id TEXT PRIMARY KEY, val TEXT NOT NULL);`);

    // 1. SQLite path: second insert fails -> first insert MUST roll back
    await assert.rejects(() =>
      runAtomicSqlBatch(
        [
          { sql: "INSERT INTO tx_probe (id, val) VALUES (?, ?)", params: ["k1", "ok"] },
          { sql: "INSERT INTO tx_probe (id, val) VALUES (?, ?)", params: ["k1", "dup"] },
        ],
        { kind: "sqlite", sqlite }
      )
    );
    const countAfterSqlite = (sqlite.prepare("SELECT COUNT(*) as c FROM tx_probe").get() as { c: number }).c;
    assert.equal(countAfterSqlite, 0);

    // 2. D1 batch() path (real SQLite transaction wrapped as MinimalD1Database)
    let batchCalled = 0;
    const mockD1: MinimalD1Database = {
      prepare(query: string): MinimalD1PreparedStatement {
        let bound: ReadonlyArray<string | number | null> = [];
        const stmt: MinimalD1PreparedStatement & { __exec: () => { changes: number } } = {
          bind(...values) {
            bound = values;
            return stmt;
          },
          __exec() {
            const info = sqlite.prepare(query).run(...bound);
            return { changes: info.changes };
          },
        };
        return stmt;
      },
      async batch(statements) {
        batchCalled++;
        const runAll = sqlite.transaction(() =>
          statements.map((s) => {
            const res = (s as unknown as { __exec: () => { changes: number } }).__exec();
            return { meta: { changes: res.changes } };
          })
        );
        return runAll();
      },
    };

    await assert.rejects(() =>
      runAtomicSqlBatch(
        [
          { sql: "INSERT INTO tx_probe (id, val) VALUES (?, ?)", params: ["d1-a", "ok"] },
          { sql: "INSERT INTO tx_probe (id, val) VALUES (?, ?)", params: ["d1-a", "dup"] },
        ],
        { kind: "d1", d1: mockD1 }
      )
    );
    assert.equal(batchCalled, 1);
    const countAfterD1Rollback = (sqlite.prepare("SELECT COUNT(*) as c FROM tx_probe").get() as { c: number }).c;
    assert.equal(countAfterD1Rollback, 0);

    const okRes = await runAtomicSqlBatch(
      [
        { sql: "INSERT INTO tx_probe (id, val) VALUES (?, ?)", params: ["d1-1", "a"] },
        { sql: "INSERT INTO tx_probe (id, val) VALUES (?, ?)", params: ["d1-2", "b"] },
      ],
      { kind: "d1", d1: mockD1 }
    );
    assert.equal(batchCalled, 2);
    assert.deepEqual(okRes, [{ changes: 1 }, { changes: 1 }]);
  } finally {
    sqlite.close();
    fs.rmSync(tmpFile, { force: true });
  }
});

test("WP3 & WP5: Idempotency conflicts, version bump, fail-closed gates, auto-demote, concurrent publish conflict, true rollback restoration, and zero answer leaks", async () => {
  await ensureGeneratorRegistrySeeded();
  const seed = 771122;
  const idem = `idem-wp3-${Date.now()}`;

  // Generate v1 with idempotency key
  const run1 = await createAndExecuteGenerationRun({
    requestedBy: "editor@jhq.test",
    format: "crossword",
    theme: "science_pr1b",
    language: "ru",
    difficulty: 3,
    seed,
    idempotencyKey: idem,
  });
  assert.equal(run1.idempotentReplay, false);
  const candV1 = run1.candidates[0];
  assert.equal(candV1.version, 1);

  // Replay with SAME key & SAME payload -> returns same run
  const replay = await createAndExecuteGenerationRun({
    requestedBy: "editor@jhq.test",
    format: "crossword",
    theme: "science_pr1b",
    language: "ru",
    difficulty: 3,
    seed,
    idempotencyKey: idem,
  });
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.run.runId, run1.run.runId);

  // Replay with SAME key & DIFFERENT payload -> 409 IDEMPOTENCY_CONFLICT
  await assert.rejects(
    () =>
      createAndExecuteGenerationRun({
        requestedBy: "editor@jhq.test",
        format: "crossword",
        theme: "different_theme",
        language: "ru",
        difficulty: 3,
        seed,
        idempotencyKey: idem,
      }),
    /IDEMPOTENCY_CONFLICT/
  );

  // Same seed WITHOUT idempotency key bumps version cleanly (no UNIQUE crash!)
  const run2 = await createAndExecuteGenerationRun({
    requestedBy: "editor@jhq.test",
    format: "crossword",
    theme: "science_pr1b",
    language: "ru",
    difficulty: 3,
    seed,
  });
  const candV2 = run2.candidates[0];
  assert.equal(candV2.gameId, candV1.gameId);
  assert.equal(candV2.version, 2);

  // Default read paths NEVER expose answerKey / answerKeyJson
  const overview = await listFactoryOverview();
  const runDetail = await getRunDetail(run1.run.runId);
  const paged = await listRuns({ format: "crossword", limit: 10, offset: 0 });
  const candDefault = await getCandidateDetail(candV1.candidateId);
  assert.ok(paged.total >= 2);
  assert.equal("answerKeyJson" in overview.candidates[0], false);
  assert.equal("answerKeyJson" in (runDetail?.candidates[0] ?? {}), false);
  assert.equal("answerKey" in (candDefault ?? {}), false);

  // Explicit opt-in answerKey read logs audit entry
  const candWithKey = await getCandidateDetail(candV1.candidateId, {
    includeAnswerKey: true,
    actor: "editor@jhq.test",
  });
  assert.ok(candWithKey && "answerKey" in candWithKey);

  // Reject/revise require a reason note
  await assert.rejects(
    () => transitionCandidateStatus(candV1.candidateId, "reject", "editor@jhq.test", ""),
    /REVIEW_NOTE_REQUIRED/
  );
  await assert.rejects(
    () => transitionCandidateStatus(candV1.candidateId, "revise", "editor@jhq.test", "x"),
    /REVIEW_NOTE_REQUIRED/
  );

  // Fail-closed: cannot publish unapproved candidate
  await assert.rejects(
    () => publishCandidate(candV1.candidateId, "admin@jhq.test"),
    /APPROVAL_REQUIRED_BEFORE_PUBLISH/
  );

  // Approve v1 & v2 (note: mutation response defaults to includeAnswerKey=false!)
  const approvedV1 = await transitionCandidateStatus(candV1.candidateId, "approve", "editor@jhq.test", "ok v1");
  assert.equal(approvedV1?.editorialStatus, "approved");
  assert.equal("answerKey" in (approvedV1 ?? {}), false);
  const approvedV2 = await transitionCandidateStatus(candV2.candidateId, "approve", "editor@jhq.test", "ok v2");
  assert.equal(approvedV2?.editorialStatus, "approved");

  // Publish v1 with publication idempotency key
  const pubIdem = `pub-idem-${Date.now()}`;
  const pub1 = await publishCandidate(candV1.candidateId, "admin@jhq.test", {
    idempotencyKey: pubIdem,
  });
  assert.equal(pub1.status, "published");
  assert.equal(pub1.idempotentReplay, false);

  const pub1Replay = await publishCandidate(candV1.candidateId, "admin@jhq.test", {
    idempotencyKey: pubIdem,
  });
  assert.equal(pub1Replay.idempotentReplay, true);
  assert.equal(pub1Replay.publicationId, pub1.publicationId);

  await assert.rejects(
    () =>
      publishCandidate(candV2.candidateId, "admin@jhq.test", {
        idempotencyKey: pubIdem,
      }),
    /IDEMPOTENCY_CONFLICT/
  );

  // Publish v2 -> archives v1 atomically
  const pub2 = await publishCandidate(candV2.candidateId, "admin@jhq.test");
  assert.equal(pub2.archivedPublicationId, pub1.publicationId);

  // Concurrency guard: raw competing active published row fails at DB index
  const sqlite = getSqlite();
  assert.throws(() =>
    sqlite
      .prepare(
        `INSERT INTO game_publications (
          publication_id, candidate_id, game_id, published_version, status, published_by, published_at
        ) VALUES ('PUB-RACE', ?, ?, 1, 'published', 'race@jhq.test', '2026-12-19T23:59:59Z')`
      )
      .run(candV1.candidateId, candV1.gameId)
  );

  // True rollback: unpublishes v2 AND restores v1 as a NEW published row while preserving all history
  const rolled = await rollbackPublication(pub2.publicationId, "admin@jhq.test", {
    reason: "Regression spotted in v2",
  });
  assert.equal(rolled.status, "unpublished");
  assert.equal(rolled.restoredFromPublicationId, pub1.publicationId);
  assert.equal(rolled.restoredVersion, 1);
  assert.ok(rolled.restoredPublicationId);

  const pubHistory = await db
    .select()
    .from(gamePublications)
    .where(eq(gamePublications.gameId, candV1.gameId))
    .all();
  assert.equal(pubHistory.length, 3);
  assert.equal(pubHistory.filter((p) => p.status === "published").length, 1);
  assert.equal(pubHistory.filter((p) => p.status === "archived").length, 1);
  assert.equal(pubHistory.filter((p) => p.status === "unpublished").length, 1);

  // Public runtime loader returns strictly allowlisted ClientGamePayload with ZERO leaks
  const clientPayload = await getActivePublishedClientPayload(candV1.gameId);
  assert.ok(clientPayload);
  assert.equal(clientPayload.version, 1);
  assertNoSecretLeak(clientPayload);
  assert.deepEqual(findSecretKeyLeaks(clientPayload), []);

  // Re-validation failure auto-demotes approved -> needs_revision
  await db
    .update(gameGenerationCandidates)
    .set({ contentJson: JSON.stringify({ rows: 5, cols: 5, slots: [{ id: "H1", number: 1, dir: "H", row: 99, col: 99, length: 4, clue: "bad slot" }] }) })
    .where(eq(gameGenerationCandidates.candidateId, candV2.candidateId))
    .run();
  const reval = await revalidateCandidate(candV2.candidateId, "editor@jhq.test");
  assert.equal(reval?.editorialStatus, "needs_revision");
  assert.equal("answerKey" in (reval ?? {}), false);

  const audits = await db.select().from(contentAuditLogs).all();
  assert.ok(audits.some((a) => a.action === "gf_read_answer_key" && a.entityId === candV1.candidateId));
  assert.ok(audits.some((a) => a.action === "gf_publish" && a.entityId === pub2.publicationId));
  assert.ok(audits.some((a) => a.action === "gf_rollback" && a.entityId === pub2.publicationId));
});

test("WP4: RBAC enforces D3 (editor vs admin) and CSRF/Origin verification blocks cross-site POSTs", async () => {
  const mkIdentity = (role: string, email: string): RequestIdentity => ({
    user: { id: `u-${role}`, email, username: role, displayName: role, role },
    guestToken: null,
    ownerKey: `user:u-${role}`,
  });

  // Origin / CSRF checks
  assert.equal(
    verifySameOriginRequest(
      new Request("https://jhq.example/api/admin/game-factory/generate", {
        method: "POST",
        headers: { host: "jhq.example", origin: "https://jhq.example" },
      })
    ).ok,
    true
  );
  assert.equal(
    verifySameOriginRequest(
      new Request("https://jhq.example/api/admin/game-factory/generate", {
        method: "POST",
        headers: { host: "jhq.example", origin: "https://evil.example" },
      })
    ).ok,
    false
  );
  assert.equal(
    verifySameOriginRequest(
      new Request("https://jhq.example/api/admin/game-factory/generate", {
        method: "POST",
        headers: { host: "jhq.example", "sec-fetch-site": "cross-site" },
      })
    ).ok,
    false
  );

  const sameOriginReq = new Request("https://jhq.example/api/admin/game-factory/publish", {
    method: "POST",
    headers: { host: "jhq.example", origin: "https://jhq.example" },
  });

  // Guest/unauthenticated -> 403
  const anon = await requireGameFactoryRole(sameOriginReq, ["admin", "editor"], {
    requireSameOrigin: true,
    identityOverride: { user: null, guestToken: "g1", ownerKey: "guest:g1" },
  });
  assert.equal(anon.ok, false);
  if (!anon.ok) assert.equal(anon.response.status, 403);

  // Player -> 403 on editor action
  const player = await requireGameFactoryRole(sameOriginReq, ["admin", "editor"], {
    requireSameOrigin: true,
    auditAction: "gf_test_player_denied",
    auditEntityId: "C-TEST",
    identityOverride: mkIdentity("player", "player@jhq.test"),
  });
  assert.equal(player.ok, false);

  // Editor -> allowed on editor action, DENIED (403) on admin-only publish/rollback
  const edOk = await requireGameFactoryRole(sameOriginReq, ["admin", "editor"], {
    requireSameOrigin: true,
    identityOverride: mkIdentity("editor", "editor@jhq.test"),
  });
  assert.equal(edOk.ok, true);

  const edPubDenied = await requireGameFactoryRole(sameOriginReq, ["admin"], {
    requireSameOrigin: true,
    auditAction: "gf_publish_denied",
    auditEntityId: "C-TEST",
    identityOverride: mkIdentity("editor", "editor@jhq.test"),
  });
  assert.equal(edPubDenied.ok, false);
  if (!edPubDenied.ok) assert.equal(edPubDenied.response.status, 403);

  const deniedAudit = await db
    .select()
    .from(contentAuditLogs)
    .where(and(eq(contentAuditLogs.action, "gf_publish_denied"), eq(contentAuditLogs.entityId, "C-TEST")))
    .get();
  assert.ok(deniedAudit);

  // Admin -> allowed on publish/rollback
  const adminOk = await requireGameFactoryRole(sameOriginReq, ["admin"], {
    requireSameOrigin: true,
    identityOverride: mkIdentity("admin", "admin@jhq.test"),
  });
  assert.equal(adminOk.ok, true);
});

test("WP6 & WP7: Null-owner wheel session rejected and runtime policy keeps paid inference gated + auto-publish off", async () => {
  // Insert null-owner wheel session and verify loadOwnedSession throws SESSION_FORBIDDEN
  const orphanId = `wheel-orphan-${Date.now()}`;
  await db
    .insert(gameSessions)
    .values({
      id: orphanId,
      userId: null,
      guestToken: null,
      mode: "wheel",
      configJson: "{}",
      questionPayloadJson: JSON.stringify({ version: 1, rounds: [] }),
      currentIndex: 0,
      score: 0,
      maxScore: 0,
      correctCount: 0,
      totalQuestions: 0,
      status: "active",
      startedAt: new Date().toISOString(),
    })
    .run();

  await assert.rejects(
    () => getWheelGame({ sessionId: orphanId, userId: null, guestToken: null }),
    /SESSION_FORBIDDEN/
  );

  // Runtime policy bridge checks
  const cw = await resolveGeneratorAiRoute("crossword_static_adapter");
  assert.equal(cw.orchestratorAgent, "quest");
  assert.equal(cw.decision.allowed, true);
  assert.equal(cw.decision.selectedRuntime, "static_adapter");
  assert.equal(cw.decision.paidInferenceActive, false);
  assert.equal(cw.decision.autoPublishAllowed, false);

  const csp = await resolveGeneratorAiRoute("crossword_csp");
  assert.equal(csp.decision.allowed, true);
  assert.equal(csp.decision.selectedRuntime, "local_cpu");
  assert.equal(csp.decision.paidInferenceActive, false);
  assert.equal(csp.decision.autoPublishAllowed, false);
});
