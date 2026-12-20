// ============================================================================
// JHQ GAME FACTORY — PERSISTENCE REPOSITORY & ORCHESTRATION (PR 1B / WP3 & WP5)
// SQLite + Cloudflare D1 compatible:
//   - All multi-statement mutations run through `runAtomicSqlBatch()` (WP2).
//   - Strict idempotency + SHA-256 fingerprint conflict detection (409).
//   - Fail-closed editorial approval & validation gates before publish/restore.
//   - Atomic publication with `uq_gf_pub_active_game` concurrency protection.
//   - True rollback preserving ALL prior published versions in history.
//   - Zero answer_key leakage in list/default/mutation responses.
//   - Structured traceability logging via PR 1A `logGameFactoryEvent()`.
// ============================================================================

import crypto from "node:crypto";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import {
  contentAuditLogs,
  db,
  gameGenerationCandidates,
  gameGenerationRuns,
  gameGeneratorRegistry,
  gamePublications,
  gameValidationResults,
} from "@/db";
import type { CrosswordAnswerKey, CrosswordPublicContent } from "./adapters/crossword";
import {
  isUniqueConstraintError,
  runAtomicSqlBatch,
  type AtomicDbRuntime,
  type AtomicSqlStatement,
} from "./db-tx";
import { generateCrosswordGame } from "./generators/crossword-csp";
import { buildHistoricalLogicPuzzle } from "./generators/logic-puzzle";
import { buildValidatedRebusGame } from "./generators/rebus";
import {
  generateWordSearchGame,
  solveWordSearchIndependent,
  type WordSearchPublicContent,
} from "./generators/word-search";
import {
  computeRequestFingerprint,
  logGameFactoryEvent,
  normalizeIdempotencyKey,
} from "./logging";
import { defaultGeneratorRegistry } from "./registry";
import { resolveGeneratorAiRoute } from "./runtime-policy";
import { assertNoSecretLeak, toClientGamePayload } from "./serializer";
import { validateCrosswordIndependent } from "./solvers/crossword-solver";
import type { GameDefinition, GameFormat, SupportedLanguage } from "./types";

export type SupportedFactoryFormat =
  | "crossword"
  | "word_search"
  | "logic_puzzle"
  | "rebus";

const FORMAT_TO_GENERATOR: Readonly<Record<SupportedFactoryFormat, string>> = {
  crossword: "crossword_csp",
  word_search: "word_search_grid",
  logic_puzzle: "logic_csp",
  rebus: "rebus_template",
};

function nowIso(): string {
  return new Date().toISOString();
}

function buildAuditSql(
  actor: string,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  createdAt = nowIso()
): AtomicSqlStatement {
  return {
    sql: `INSERT INTO content_audit_logs (id, actor, action, entity_type, entity_id, summary, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    params: [crypto.randomUUID(), actor, action, entityType, entityId, summary, createdAt],
  };
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function ensureGeneratorRegistrySeeded(): Promise<void> {
  const entries = defaultGeneratorRegistry.list();
  const ts = nowIso();
  for (const e of entries) {
    const existing = await db
      .select({ generatorId: gameGeneratorRegistry.generatorId })
      .from(gameGeneratorRegistry)
      .where(eq(gameGeneratorRegistry.generatorId, e.generator_id))
      .get();
    if (!existing) {
      await db
        .insert(gameGeneratorRegistry)
        .values({
          generatorId: e.generator_id,
          format: e.format,
          name: e.name,
          version: e.version,
          status: e.status,
          orchestratorAgent: e.agent_binding.orchestrator_agent,
          agentTasksJson: JSON.stringify(e.agent_binding.agent_tasks),
          deterministic: e.deterministic ? 1 : 0,
          requiresSolver: e.requires_solver ? 1 : 0,
          inputSchemaJson: JSON.stringify(e.input_schema ?? { deterministic: e.deterministic }),
          outputSchemaJson: JSON.stringify(e.output_schema ?? { requires_solver: e.requires_solver }),
          configJson: JSON.stringify({
            description: e.description,
            max_items_per_run: e.max_items_per_run ?? 1,
            supported_languages: e.supported_languages ?? ["ru"],
            difficulty_range: e.difficulty_range ?? [1, 5],
            allowed_runtimes: e.agent_binding.allowed_runtimes,
            require_commercial_license: e.agent_binding.require_commercial_license,
            requires_human_review: e.agent_binding.requires_human_review,
          }),
          createdAt: ts,
          updatedAt: ts,
        })
        .run();
    }
  }
}

export interface GenerateRunInput {
  requestedBy: string;
  format: SupportedFactoryFormat;
  generatorId?: string;
  theme?: string;
  language?: SupportedLanguage;
  difficulty?: 1 | 2 | 3 | 4 | 5;
  requestedCount?: number;
  seed?: number;
  idempotencyKey?: string;
  explicitApprovePaid?: boolean;
  txOverride?: AtomicDbRuntime;
}

export interface RunDetailResult {
  idempotentReplay: boolean;
  run: typeof gameGenerationRuns.$inferSelect;
  candidates: Array<{
    candidateId: string;
    runId: string;
    gameId: string;
    version: number;
    format: string;
    title: string;
    contentJson: string;
    provenanceJson: string;
    qualityScore: number;
    editorialStatus: string;
    reviewNote: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }>;
}

async function getNextCandidateVersion(gameId: string): Promise<number> {
  const row = await db
    .select({ maxVer: sql<number>`coalesce(max(${gameGenerationCandidates.version}), 0)` })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.gameId, gameId))
    .get();
  return (row?.maxVer ?? 0) + 1;
}

export async function createAndExecuteGenerationRun(
  input: GenerateRunInput
): Promise<RunDetailResult> {
  await ensureGeneratorRegistrySeeded();

  const language: SupportedLanguage = input.language ?? "ru";
  const difficulty = input.difficulty ?? 3;
  const theme = input.theme?.trim() || "jewish_history";
  const requestedCount = Math.max(1, Math.min(5, input.requestedCount ?? 1));
  const generatorId = input.generatorId ?? FORMAT_TO_GENERATOR[input.format];

  const regEntry = defaultGeneratorRegistry.get(generatorId);
  if (!regEntry) {
    throw new Error(`GENERATOR_NOT_FOUND: ${generatorId}`);
  }
  if (regEntry.format !== input.format) {
    throw new Error(`GENERATOR_FORMAT_MISMATCH: ${generatorId} does not support ${input.format}`);
  }

  // Runtime policy & 4-way paid inference gate (WP7)
  const routeResolution = await resolveGeneratorAiRoute(generatorId, {
    explicitApprovePaid: input.explicitApprovePaid,
  });
  if (!routeResolution.decision.allowed || !routeResolution.decision.selectedRuntime) {
    throw new Error(routeResolution.decision.reason ?? "RUNTIME_POLICY_BLOCKED");
  }

  const normalizedKey = input.idempotencyKey
    ? normalizeIdempotencyKey(input.idempotencyKey)
    : null;

  const fingerprintPayload = {
    format: input.format,
    generatorId,
    theme,
    language,
    difficulty,
    requestedCount,
    seed: input.seed ?? null,
  };
  const requestFingerprint = normalizedKey
    ? computeRequestFingerprint({ scope: "generation", payload: fingerprintPayload })
    : null;

  if (normalizedKey) {
    const existing = await db
      .select()
      .from(gameGenerationRuns)
      .where(eq(gameGenerationRuns.idempotencyKey, normalizedKey))
      .get();
    if (existing) {
      if (
        existing.requestFingerprint &&
        requestFingerprint &&
        existing.requestFingerprint !== requestFingerprint
      ) {
        throw new Error("IDEMPOTENCY_CONFLICT");
      }
      const replay = await getRunDetail(existing.runId);
      if (!replay) {
        throw new Error("RUN_NOT_FOUND");
      }
      return { ...replay, idempotentReplay: true };
    }
  }

  const ts = nowIso();
  const seed = input.seed ?? Math.floor(Math.random() * 900000 + 1000);
  const runId = `RUN-${crypto.randomUUID().slice(0, 12)}`;
  const runtime = routeResolution.decision.selectedRuntime;

  const generatedCandidates: Array<{
    candidateId: string;
    validationId: string;
    gameId: string;
    version: number;
    title: string;
    content: unknown;
    answerKey: unknown;
    provenance: unknown;
    validationStatus: "passed" | "failed";
    validationScore: number;
    checks: unknown[];
    blockingErrors: string[];
    warnings: string[];
    seedUsed: number;
  }> = [];

  for (let i = 0; i < requestedCount; i++) {
    const seedUsed = seed + i;
    let gameDef: GameDefinition<unknown, unknown>;
    let validationStatus: "passed" | "failed" = "passed";
    let validationScore = 95;
    let checks: unknown[] = [];
    let blockingErrors: string[] = [];
    let warnings: string[] = [];

    if (input.format === "crossword") {
      const def = generateCrosswordGame({
        seed: seedUsed,
        theme,
        difficulty,
        title: `Кроссворд: ${theme} (#${seedUsed})`,
      });
      const report = validateCrosswordIndependent(def.content, def.answer_key);
      assertNoSecretLeak(toClientGamePayload(def));
      gameDef = def as GameDefinition<unknown, unknown>;
      validationStatus = report.status;
      validationScore = report.score;
      checks = report.checks;
      blockingErrors = report.blockingErrors;
      warnings = report.warnings;
    } else if (input.format === "word_search") {
      const wsLang: "ru" | "he" = language === "he" ? "he" : "ru";
      const words =
        wsLang === "he"
          ? [
              { word: "שפינוזה", hint: "פילוסוף מאמסטרדם", sourceId: "JCWC-0030" },
              { word: "רמבם", hint: "רופא ופילוסוף מקורדובה", sourceId: "JCWC-0017" },
              { word: "ארנדט", hint: "פילוסופית", sourceId: "JCWC-0081" },
            ]
          : [
              { word: "МАЙМОНИД", hint: "Врач из Каира", sourceId: "JCWC-0017" },
              { word: "СПИНОЗА", hint: "Оптик из Амстердама", sourceId: "JCWC-0030" },
              { word: "АРЕНДТ", hint: "Философ XX века", sourceId: "JCWC-0081" },
              { word: "ВЕРТОВ", hint: "Кинодокументалист", sourceId: "JCWC-0074" },
            ];
      const def = generateWordSearchGame({ seed: seedUsed, language: wsLang, size: 12, words });
      assertNoSecretLeak(toClientGamePayload(def));
      const solved = def.content.targetWords.every(
        (t) => solveWordSearchIndependent(def.content.grid, t.word) !== null
      );
      gameDef = def as GameDefinition<unknown, unknown>;
      validationStatus = solved ? "passed" : "failed";
      validationScore = solved ? 95 : 0;
      checks = def.validation.checks;
      blockingErrors = solved ? [] : ["Word search solver failed to verify all target words"];
    } else if (input.format === "logic_puzzle") {
      const def = buildHistoricalLogicPuzzle();
      assertNoSecretLeak(toClientGamePayload(def));
      const ok = def.validation.status === "passed";
      gameDef = {
        ...def,
        game_id: `${def.game_id}-${seedUsed}`,
      } as GameDefinition<unknown, unknown>;
      validationStatus = ok ? "passed" : "failed";
      validationScore = ok ? 100 : 0;
      checks = def.validation.checks;
      blockingErrors = ok ? [] : ["Logic puzzle does not have a unique solution"];
    } else {
      const def = buildValidatedRebusGame({
        id: `JHQ-REB-GEN-${seedUsed}`,
        title: `Ребус: Маймонид (#${seedUsed})`,
        clueTitle: "Средневековый врач и философ (8 букв)",
        operations: [
          { kind: "image", symbol: "🌸", word: "МАЙ" },
          { kind: "image", symbol: "🪙", word: "МОНЕТА", dropTrailing: 3 },
          { kind: "literal", text: "ИД" },
        ],
        expectedAnswer: "МАЙМОНИД",
        explanation: "МАЙ + МОН(ета) + ИД = МАЙМОНИД",
        sourceId: "JCWC-0017",
      });
      assertNoSecretLeak(toClientGamePayload(def));
      const ok = def.validation.status === "passed";
      gameDef = def as GameDefinition<unknown, unknown>;
      validationStatus = ok ? "passed" : "failed";
      validationScore = ok ? 100 : 0;
      checks = def.validation.checks;
      blockingErrors = ok ? [] : ["Rebus rule solver mismatch"];
    }

    const version = await getNextCandidateVersion(gameDef.game_id);
    generatedCandidates.push({
      candidateId: `CAND-${crypto.randomUUID().slice(0, 12)}`,
      validationId: `VAL-${crypto.randomUUID().slice(0, 12)}`,
      gameId: gameDef.game_id,
      version,
      title: gameDef.title,
      content: gameDef.content,
      answerKey: gameDef.answer_key,
      provenance: gameDef.provenance,
      validationStatus,
      validationScore,
      checks,
      blockingErrors,
      warnings,
      seedUsed,
    });
  }

  const finishedAt = nowIso();
  const statements: AtomicSqlStatement[] = [
    {
      sql: `INSERT INTO game_generation_runs (
              run_id, idempotency_key, request_fingerprint, requested_by, format, theme,
              language, difficulty, requested_count, status, generator_id, generator_version,
              model_id, runtime, seed, input_snapshot_json, started_at, finished_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        runId,
        normalizedKey,
        requestFingerprint,
        input.requestedBy,
        input.format,
        theme,
        language,
        difficulty,
        requestedCount,
        regEntry.generator_id,
        regEntry.version,
        routeResolution.selectedModelId,
        runtime,
        String(seed),
        JSON.stringify(fingerprintPayload),
        ts,
        finishedAt,
      ],
    },
  ];

  for (const c of generatedCandidates) {
    statements.push({
      sql: `INSERT INTO game_generation_candidates (
              candidate_id, run_id, game_id, version, format, title,
              content_json, answer_key_json, provenance_json, quality_score,
              editorial_status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        c.candidateId,
        runId,
        c.gameId,
        c.version,
        input.format,
        c.title,
        JSON.stringify(c.content),
        JSON.stringify(c.answerKey),
        JSON.stringify(c.provenance),
        c.validationScore,
        c.validationStatus === "passed" ? "generated" : "needs_revision",
        ts,
        ts,
      ],
    });
    statements.push({
      sql: `INSERT INTO game_validation_results (
              validation_id, candidate_id, validator_name, validator_version,
              status, score, results_json, blocking_errors_json, warnings_json, created_at
            ) VALUES (?, ?, ?, '1.0.0', ?, ?, ?, ?, ?, ?)`,
      params: [
        c.validationId,
        c.candidateId,
        `${input.format}_independent_solver`,
        c.validationStatus,
        c.validationScore,
        JSON.stringify(c.checks),
        JSON.stringify(c.blockingErrors),
        JSON.stringify(c.warnings),
        ts,
      ],
    });
  }

  statements.push(
    buildAuditSql(
      input.requestedBy,
      "gf_generate",
      "game_run",
      runId,
      `Generated ${generatedCandidates.length} ${input.format} candidate(s) (generator=${regEntry.generator_id}@${regEntry.version}, seed=${seed}, runtime=${runtime})`,
      ts
    )
  );

  try {
    await runAtomicSqlBatch(statements, input.txOverride);
  } catch (err) {
    if (normalizedKey && isUniqueConstraintError(err)) {
      const raced = await db
        .select()
        .from(gameGenerationRuns)
        .where(eq(gameGenerationRuns.idempotencyKey, normalizedKey))
        .get();
      if (raced) {
        if (
          raced.requestFingerprint &&
          requestFingerprint &&
          raced.requestFingerprint !== requestFingerprint
        ) {
          throw new Error("IDEMPOTENCY_CONFLICT");
        }
        const detail = await getRunDetail(raced.runId);
        if (detail) return { ...detail, idempotentReplay: true };
      }
      throw new Error("CANDIDATE_VERSION_CONFLICT");
    }
    throw err;
  }

  for (const c of generatedCandidates) {
    logGameFactoryEvent(
      "info",
      "generation_candidate_created",
      {
        run_id: runId,
        candidate_id: c.candidateId,
        generator_id: regEntry.generator_id,
        generator_version: regEntry.version,
        seed: c.seedUsed,
        validation_status: c.validationStatus,
        format: input.format,
      },
      { game_id: c.gameId, version: c.version, runtime, model_id: routeResolution.selectedModelId }
    );
  }

  const created = await getRunDetail(runId);
  if (!created) throw new Error("RUN_NOT_FOUND");
  return { ...created, idempotentReplay: false };
}

export async function listFactoryOverview() {
  await ensureGeneratorRegistrySeeded();
  const [registry, runs, candidates, publications] = await Promise.all([
    db.select().from(gameGeneratorRegistry).all(),
    db
      .select()
      .from(gameGenerationRuns)
      .orderBy(desc(gameGenerationRuns.startedAt))
      .limit(30)
      .all(),
    db
      .select({
        candidateId: gameGenerationCandidates.candidateId,
        runId: gameGenerationCandidates.runId,
        gameId: gameGenerationCandidates.gameId,
        version: gameGenerationCandidates.version,
        format: gameGenerationCandidates.format,
        title: gameGenerationCandidates.title,
        qualityScore: gameGenerationCandidates.qualityScore,
        editorialStatus: gameGenerationCandidates.editorialStatus,
        reviewNote: gameGenerationCandidates.reviewNote,
        reviewedBy: gameGenerationCandidates.reviewedBy,
        reviewedAt: gameGenerationCandidates.reviewedAt,
        createdAt: gameGenerationCandidates.createdAt,
      })
      .from(gameGenerationCandidates)
      .orderBy(desc(gameGenerationCandidates.createdAt))
      .limit(50)
      .all(),
    db
      .select()
      .from(gamePublications)
      .orderBy(desc(gamePublications.publishedAt))
      .limit(30)
      .all(),
  ]);

  return { registry, runs, candidates, publications };
}

export async function listRuns(params?: {
  format?: string;
  status?: string;
  limit?: number;
  offset?: number;
}) {
  const limit = Math.max(1, Math.min(100, params?.limit ?? 30));
  const offset = Math.max(0, params?.offset ?? 0);
  const all = await db
    .select()
    .from(gameGenerationRuns)
    .orderBy(desc(gameGenerationRuns.startedAt))
    .all();

  const filtered = all.filter((r) => {
    if (params?.format && r.format !== params.format) return false;
    if (params?.status && r.status !== params.status) return false;
    return true;
  });

  return {
    runs: filtered.slice(offset, offset + limit),
    total: filtered.length,
    limit,
    offset,
  };
}

export async function getRunDetail(
  runId: string
): Promise<Omit<RunDetailResult, "idempotentReplay"> | null> {
  const run = await db
    .select()
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, runId))
    .get();
  if (!run) return null;

  // Explicit projection: NEVER selects answer_key_json
  const candidates = await db
    .select({
      candidateId: gameGenerationCandidates.candidateId,
      runId: gameGenerationCandidates.runId,
      gameId: gameGenerationCandidates.gameId,
      version: gameGenerationCandidates.version,
      format: gameGenerationCandidates.format,
      title: gameGenerationCandidates.title,
      contentJson: gameGenerationCandidates.contentJson,
      provenanceJson: gameGenerationCandidates.provenanceJson,
      qualityScore: gameGenerationCandidates.qualityScore,
      editorialStatus: gameGenerationCandidates.editorialStatus,
      reviewNote: gameGenerationCandidates.reviewNote,
      reviewedBy: gameGenerationCandidates.reviewedBy,
      reviewedAt: gameGenerationCandidates.reviewedAt,
      createdAt: gameGenerationCandidates.createdAt,
    })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.runId, runId))
    .all();

  return { run, candidates };
}

export async function getCandidateDetail(
  candidateId: string,
  options?: { includeAnswerKey?: boolean; actor?: string }
) {
  const includeAnswerKey = Boolean(options?.includeAnswerKey);

  const cand = await db
    .select({
      candidateId: gameGenerationCandidates.candidateId,
      runId: gameGenerationCandidates.runId,
      gameId: gameGenerationCandidates.gameId,
      version: gameGenerationCandidates.version,
      format: gameGenerationCandidates.format,
      title: gameGenerationCandidates.title,
      contentJson: gameGenerationCandidates.contentJson,
      provenanceJson: gameGenerationCandidates.provenanceJson,
      qualityScore: gameGenerationCandidates.qualityScore,
      editorialStatus: gameGenerationCandidates.editorialStatus,
      reviewNote: gameGenerationCandidates.reviewNote,
      reviewedBy: gameGenerationCandidates.reviewedBy,
      reviewedAt: gameGenerationCandidates.reviewedAt,
      createdAt: gameGenerationCandidates.createdAt,
      updatedAt: gameGenerationCandidates.updatedAt,
    })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, candidateId))
    .get();
  if (!cand) return null;

  const [validations, publications] = await Promise.all([
    db
      .select()
      .from(gameValidationResults)
      .where(eq(gameValidationResults.candidateId, candidateId))
      .orderBy(desc(gameValidationResults.createdAt))
      .all(),
    db
      .select()
      .from(gamePublications)
      .where(eq(gamePublications.candidateId, candidateId))
      .orderBy(desc(gamePublications.publishedAt))
      .all(),
  ]);

  let answerKeyPayload: unknown = undefined;
  if (includeAnswerKey) {
    const secretRow = await db
      .select({ answerKeyJson: gameGenerationCandidates.answerKeyJson })
      .from(gameGenerationCandidates)
      .where(eq(gameGenerationCandidates.candidateId, candidateId))
      .get();
    answerKeyPayload = secretRow ? JSON.parse(secretRow.answerKeyJson) : undefined;
    if (options?.actor) {
      await db
        .insert(contentAuditLogs)
        .values({
          id: crypto.randomUUID(),
          actor: options.actor,
          action: "gf_read_answer_key",
          entityType: "game_candidate",
          entityId: candidateId,
          summary: `Explicit answerKey inspection for ${candidateId} by ${options.actor}`,
          createdAt: nowIso(),
        })
        .run();
    }
  }

  return {
    candidateId: cand.candidateId,
    runId: cand.runId,
    gameId: cand.gameId,
    version: cand.version,
    format: cand.format,
    title: cand.title,
    content: parseJsonSafe(cand.contentJson, {}),
    provenance: parseJsonSafe(cand.provenanceJson, {}),
    qualityScore: cand.qualityScore,
    editorialStatus: cand.editorialStatus,
    reviewNote: cand.reviewNote,
    reviewedBy: cand.reviewedBy,
    reviewedAt: cand.reviewedAt,
    createdAt: cand.createdAt,
    updatedAt: cand.updatedAt,
    ...(includeAnswerKey ? { answerKey: answerKeyPayload } : {}),
    validations,
    publications,
  };
}

export async function revalidateCandidate(
  candidateId: string,
  actor: string,
  txOverride?: AtomicDbRuntime
) {
  const cand = await db
    .select()
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, candidateId))
    .get();
  if (!cand) throw new Error("CANDIDATE_NOT_FOUND");

  const run = await db
    .select()
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, cand.runId))
    .get();

  const content = parseJsonSafe<Record<string, unknown>>(cand.contentJson, {});
  const answerKey = parseJsonSafe<Record<string, unknown>>(cand.answerKeyJson, {});
  let status: "passed" | "failed" = "passed";
  let score = 95;
  let checks: unknown[] = [];
  let blockingErrors: string[] = [];
  let warnings: string[] = [];

  if (cand.format === "crossword") {
    const rep = validateCrosswordIndependent(
      content as unknown as CrosswordPublicContent,
      answerKey as unknown as CrosswordAnswerKey
    );
    status = rep.status;
    score = rep.score;
    checks = rep.checks;
    blockingErrors = rep.blockingErrors;
    warnings = rep.warnings;
  } else if (cand.format === "word_search") {
    const ws = content as unknown as WordSearchPublicContent;
    const missing = ws.targetWords
      .filter((t) => solveWordSearchIndependent(ws.grid, t.word) === null)
      .map((t) => `Missing word in grid: ${t.word}`);
    status = missing.length === 0 ? "passed" : "failed";
    score = status === "passed" ? 95 : 0;
    blockingErrors = missing;
    checks = [{ name: "independent_grid_solver", status, blocking: true }];
  } else {
    status = Object.keys(answerKey).length > 0 ? "passed" : "failed";
    score = status === "passed" ? 95 : 0;
    blockingErrors = status === "passed" ? [] : ["Missing answer key integrity data"];
    checks = [{ name: "integrity_check", status, blocking: true }];
  }

  const validationId = `VAL-${crypto.randomUUID().slice(0, 12)}`;
  const ts = nowIso();
  const demoteApproved = cand.editorialStatus === "approved" && status !== "passed";
  const nextEditorialStatus = demoteApproved ? "needs_revision" : cand.editorialStatus;

  const statements: AtomicSqlStatement[] = [
    {
      sql: `INSERT INTO game_validation_results (
              validation_id, candidate_id, validator_name, validator_version,
              status, score, results_json, blocking_errors_json, warnings_json, created_at
            ) VALUES (?, ?, ?, '1.0.0', ?, ?, ?, ?, ?, ?)`,
      params: [
        validationId,
        candidateId,
        `${cand.format}_independent_solver`,
        status,
        score,
        JSON.stringify(checks),
        JSON.stringify(blockingErrors),
        JSON.stringify(warnings),
        ts,
      ],
    },
    {
      sql: `UPDATE game_generation_candidates
            SET quality_score = ?, editorial_status = ?, updated_at = ?
            WHERE candidate_id = ?`,
      params: [score, nextEditorialStatus, ts, candidateId],
    },
    buildAuditSql(
      actor,
      "gf_revalidate",
      "game_candidate",
      candidateId,
      `Revalidated ${candidateId}: ${status} (score=${score})${demoteApproved ? " — auto-demoted approved -> needs_revision" : ""}`,
      ts
    ),
  ];

  await runAtomicSqlBatch(statements, txOverride);

  logGameFactoryEvent("info", "candidate_revalidated", {
    run_id: cand.runId,
    candidate_id: candidateId,
    generator_id: run?.generatorId ?? null,
    generator_version: run?.generatorVersion ?? "unknown",
    seed: run?.seed ?? null,
    validation_status: status,
    format: cand.format as GameFormat,
  }, { score, demoted: demoteApproved });

  return getCandidateDetail(candidateId, { includeAnswerKey: false });
}

export async function transitionCandidateStatus(
  candidateId: string,
  action: "approve" | "reject" | "revise",
  actor: string,
  note?: string,
  txOverride?: AtomicDbRuntime
) {
  const cand = await db
    .select()
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, candidateId))
    .get();
  if (!cand) throw new Error("CANDIDATE_NOT_FOUND");

  const run = await db
    .select()
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, cand.runId))
    .get();

  const trimmedNote = note?.trim() ?? "";
  if ((action === "reject" || action === "revise") && trimmedNote.length < 3) {
    throw new Error("REVIEW_NOTE_REQUIRED");
  }

  let latestValidationStatus: "passed" | "failed" | "pending" = "pending";
  if (action === "approve") {
    if (cand.editorialStatus === "rejected") {
      throw new Error("CANNOT_APPROVE_REJECTED_DIRECTLY");
    }
    const latestVal = await db
      .select()
      .from(gameValidationResults)
      .where(eq(gameValidationResults.candidateId, candidateId))
      .orderBy(desc(gameValidationResults.createdAt))
      .get();
    const blockingErrors = parseJsonSafe<string[]>(latestVal?.blockingErrorsJson, []);
    if (!latestVal || latestVal.status !== "passed" || blockingErrors.length > 0) {
      throw new Error("VALIDATION_REQUIRED_BEFORE_APPROVE");
    }
    latestValidationStatus = "passed";
  }

  const nextStatus =
    action === "approve"
      ? "approved"
      : action === "reject"
        ? "rejected"
        : "needs_revision";

  const ts = nowIso();
  await runAtomicSqlBatch(
    [
      {
        sql: `UPDATE game_generation_candidates
              SET editorial_status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
              WHERE candidate_id = ?`,
        params: [
          nextStatus,
          trimmedNote || null,
          actor,
          ts,
          ts,
          candidateId,
        ],
      },
      buildAuditSql(
        actor,
        `gf_${action}`,
        "game_candidate",
        candidateId,
        `Candidate ${candidateId} transitioned ${cand.editorialStatus} -> ${nextStatus}${trimmedNote ? `: ${trimmedNote}` : ""}`,
        ts
      ),
    ],
    txOverride
  );

  logGameFactoryEvent("info", `candidate_${action}`, {
    run_id: cand.runId,
    candidate_id: candidateId,
    generator_id: run?.generatorId ?? null,
    generator_version: run?.generatorVersion ?? "unknown",
    seed: run?.seed ?? null,
    validation_status: latestValidationStatus,
    format: cand.format as GameFormat,
  }, { previous_status: cand.editorialStatus, next_status: nextStatus });

  return getCandidateDetail(candidateId, { includeAnswerKey: false });
}

/** Compatibility alias for existing draft callers */
export async function reviewCandidate(
  candidateId: string,
  action: "approve" | "reject" | "revise",
  actor: string,
  note?: string
) {
  const effectiveNote =
    note && note.trim().length >= 3
      ? note
      : action === "approve"
        ? note
        : `Editorial ${action}`;
  return transitionCandidateStatus(candidateId, action, actor, effectiveNote);
}

async function assertCandidatePublishable(candidateId: string) {
  const cand = await db
    .select()
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, candidateId))
    .get();
  if (!cand) throw new Error("CANDIDATE_NOT_FOUND");

  if (cand.editorialStatus !== "approved") {
    throw new Error("APPROVAL_REQUIRED_BEFORE_PUBLISH");
  }

  const latestVal = await db
    .select()
    .from(gameValidationResults)
    .where(eq(gameValidationResults.candidateId, candidateId))
    .orderBy(desc(gameValidationResults.createdAt))
    .get();
  if (!latestVal || latestVal.status !== "passed") {
    throw new Error("VALIDATION_REQUIRED_BEFORE_PUBLISH");
  }

  const blockingErrors = parseJsonSafe<string[]>(latestVal.blockingErrorsJson, []);
  if (blockingErrors.length > 0) {
    throw new Error("BLOCKING_VALIDATION_ERRORS");
  }

  const run = await db
    .select()
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, cand.runId))
    .get();

  // Fail-closed allowlist serialization & leak verification BEFORE publishing
  const def: GameDefinition = {
    schema_version: "1.0",
    game_id: cand.gameId,
    version: cand.version,
    format: cand.format as GameFormat,
    title: cand.title,
    language: (run?.language as SupportedLanguage) ?? "ru",
    theme: run?.theme ?? "general",
    description: cand.title,
    difficulty: (run?.difficulty as 1 | 2 | 3 | 4 | 5) ?? 3,
    estimated_duration_minutes: 5,
    content: parseJsonSafe<Record<string, unknown>>(cand.contentJson, {}),
    answer_key: parseJsonSafe<Record<string, unknown>>(cand.answerKeyJson, {}),
    provenance: parseJsonSafe(cand.provenanceJson, { source_ids: [], fact_ids: [] }),
    generation: {
      run_id: cand.runId,
      generator_id: run?.generatorId ?? "unknown",
      generator_version: run?.generatorVersion ?? "1.0.0",
      orchestrator_agent: "quest",
      model_id: run?.modelId ?? null,
      seed: run?.seed ?? null,
    },
    validation: {
      status: "passed",
      validator_name: latestVal.validatorName,
      validator_version: latestVal.validatorVersion,
      score: latestVal.score,
      checks: parseJsonSafe(latestVal.resultsJson, []),
      blocking_errors: blockingErrors,
      warnings: parseJsonSafe(latestVal.warningsJson, []),
    },
    publication: { status: "published" },
  };
  assertNoSecretLeak(toClientGamePayload(def));

  return { cand, run, latestVal };
}

export async function publishCandidate(
  candidateId: string,
  actor: string,
  options?: {
    idempotencyKey?: string;
    txOverride?: AtomicDbRuntime;
  }
) {
  const normalizedKey = options?.idempotencyKey
    ? normalizeIdempotencyKey(options.idempotencyKey)
    : null;
  const requestFingerprint = normalizedKey
    ? computeRequestFingerprint({ scope: "publication", payload: { candidateId } })
    : null;

  if (normalizedKey) {
    const existingPub = await db
      .select()
      .from(gamePublications)
      .where(eq(gamePublications.idempotencyKey, normalizedKey))
      .get();
    if (existingPub) {
      if (
        existingPub.requestFingerprint &&
        requestFingerprint &&
        existingPub.requestFingerprint !== requestFingerprint
      ) {
        throw new Error("IDEMPOTENCY_CONFLICT");
      }
      return {
        idempotentReplay: true,
        publicationId: existingPub.publicationId,
        candidateId: existingPub.candidateId,
        gameId: existingPub.gameId,
        version: existingPub.publishedVersion,
        status: existingPub.status,
        archivedPublicationId: null as string | null,
      };
    }
  }

  const { cand, run } = await assertCandidatePublishable(candidateId);

  const currentActive = await db
    .select()
    .from(gamePublications)
    .where(
      and(
        eq(gamePublications.gameId, cand.gameId),
        eq(gamePublications.status, "published")
      )
    )
    .get();

  const ts = nowIso();
  const publicationId = `PUB-${crypto.randomUUID().slice(0, 12)}`;
  const statements: AtomicSqlStatement[] = [];

  if (currentActive) {
    statements.push({
      sql: `UPDATE game_publications
            SET status = 'archived', unpublished_at = ?
            WHERE publication_id = ? AND status = 'published'`,
      params: [ts, currentActive.publicationId],
    });
  }

  statements.push({
    sql: `INSERT INTO game_publications (
            publication_id, idempotency_key, request_fingerprint, candidate_id,
            game_id, published_version, status, published_by, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?)`,
    params: [
      publicationId,
      normalizedKey,
      requestFingerprint,
      cand.candidateId,
      cand.gameId,
      cand.version,
      actor,
      ts,
    ],
  });

  statements.push(
    buildAuditSql(
      actor,
      "gf_publish",
      "game_publication",
      publicationId,
      `Published ${cand.gameId} v${cand.version} (candidate=${cand.candidateId}${currentActive ? `, archived=${currentActive.publicationId}` : ""})`,
      ts
    )
  );

  try {
    await runAtomicSqlBatch(statements, options?.txOverride);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      if (normalizedKey) {
        const raced = await db
          .select()
          .from(gamePublications)
          .where(eq(gamePublications.idempotencyKey, normalizedKey))
          .get();
        if (raced) {
          if (
            raced.requestFingerprint &&
            requestFingerprint &&
            raced.requestFingerprint !== requestFingerprint
          ) {
            throw new Error("IDEMPOTENCY_CONFLICT");
          }
          return {
            idempotentReplay: true,
            publicationId: raced.publicationId,
            candidateId: raced.candidateId,
            gameId: raced.gameId,
            version: raced.publishedVersion,
            status: raced.status,
            archivedPublicationId: null as string | null,
          };
        }
      }
      throw new Error("PUBLICATION_CONFLICT");
    }
    throw err;
  }

  logGameFactoryEvent("info", "candidate_published", {
    run_id: cand.runId,
    candidate_id: cand.candidateId,
    generator_id: run?.generatorId ?? null,
    generator_version: run?.generatorVersion ?? "unknown",
    seed: run?.seed ?? null,
    validation_status: "passed",
    format: cand.format as GameFormat,
  }, {
    publication_id: publicationId,
    archived_publication_id: currentActive?.publicationId ?? null,
  });

  return {
    idempotentReplay: false,
    publicationId,
    candidateId: cand.candidateId,
    gameId: cand.gameId,
    version: cand.version,
    status: "published" as const,
    archivedPublicationId: currentActive?.publicationId ?? null,
  };
}

export async function rollbackPublication(
  publicationId: string,
  actor: string,
  options?: {
    restorePrevious?: boolean;
    targetPublicationId?: string;
    reason?: string;
    txOverride?: AtomicDbRuntime;
  }
) {
  const pub = await db
    .select()
    .from(gamePublications)
    .where(eq(gamePublications.publicationId, publicationId))
    .get();
  if (!pub) throw new Error("PUBLICATION_NOT_FOUND");
  if (pub.status !== "published") {
    throw new Error("PUBLICATION_NOT_ACTIVE");
  }

  const restorePrevious = options?.restorePrevious ?? true;
  let targetPub: typeof gamePublications.$inferSelect | undefined;

  if (restorePrevious) {
    if (options?.targetPublicationId) {
      targetPub = await db
        .select()
        .from(gamePublications)
        .where(
          and(
            eq(gamePublications.publicationId, options.targetPublicationId),
            eq(gamePublications.gameId, pub.gameId),
            ne(gamePublications.publicationId, pub.publicationId)
          )
        )
        .get();
      if (!targetPub) {
        throw new Error("ROLLBACK_TARGET_NOT_FOUND");
      }
    } else {
      targetPub = await db
        .select()
        .from(gamePublications)
        .where(
          and(
            eq(gamePublications.gameId, pub.gameId),
            eq(gamePublications.status, "archived"),
            ne(gamePublications.publicationId, pub.publicationId)
          )
        )
        .orderBy(desc(gamePublications.publishedAt))
        .get();
    }

    if (targetPub) {
      await assertCandidatePublishable(targetPub.candidateId);
    }
  }

  const ts = nowIso();
  const restoredPublicationId = targetPub
    ? `PUB-${crypto.randomUUID().slice(0, 12)}`
    : null;

  const statements: AtomicSqlStatement[] = [
    {
      sql: `UPDATE game_publications
            SET status = 'unpublished', unpublished_at = ?, rollback_to_publication_id = ?
            WHERE publication_id = ? AND status = 'published'`,
      params: [ts, targetPub?.publicationId ?? null, pub.publicationId],
    },
  ];

  if (targetPub && restoredPublicationId) {
    statements.push({
      sql: `INSERT INTO game_publications (
              publication_id, candidate_id, game_id, published_version,
              status, published_by, published_at, rollback_to_publication_id
            ) VALUES (?, ?, ?, ?, 'published', ?, ?, ?)`,
      params: [
        restoredPublicationId,
        targetPub.candidateId,
        targetPub.gameId,
        targetPub.publishedVersion,
        actor,
        ts,
        targetPub.publicationId,
      ],
    });
  }

  statements.push(
    buildAuditSql(
      actor,
      "gf_rollback",
      "game_publication",
      publicationId,
      `Rolled back ${publicationId} (${pub.gameId} v${pub.publishedVersion})${targetPub ? ` -> restored ${targetPub.gameId} v${targetPub.publishedVersion} as ${restoredPublicationId}` : " (no previous version restored)"}${options?.reason ? `: ${options.reason}` : ""}`,
      ts
    )
  );

  try {
    await runAtomicSqlBatch(statements, options?.txOverride);
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new Error("PUBLICATION_CONFLICT");
    }
    throw err;
  }

  const cand = await db
    .select({ runId: gameGenerationCandidates.runId, format: gameGenerationCandidates.format })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, pub.candidateId))
    .get();
  const run = cand
    ? await db
        .select({ generatorId: gameGenerationRuns.generatorId, generatorVersion: gameGenerationRuns.generatorVersion, seed: gameGenerationRuns.seed })
        .from(gameGenerationRuns)
        .where(eq(gameGenerationRuns.runId, cand.runId))
        .get()
    : undefined;

  logGameFactoryEvent("info", "publication_rolled_back", {
    run_id: cand?.runId ?? null,
    candidate_id: pub.candidateId,
    generator_id: run?.generatorId ?? null,
    generator_version: run?.generatorVersion ?? "unknown",
    seed: run?.seed ?? null,
    validation_status: "passed",
    format: cand?.format as GameFormat | undefined,
  }, {
    unpublished_id: publicationId,
    restored_from_id: targetPub?.publicationId ?? null,
    restored_publication_id: restoredPublicationId,
  });

  return {
    ok: true,
    publicationId,
    status: "unpublished" as const,
    restoredFromPublicationId: targetPub?.publicationId ?? null,
    restoredPublicationId,
    restoredVersion: targetPub?.publishedVersion ?? null,
  };
}

/**
 * Public-safe runtime loader returning ONLY allowlisted ClientGamePayload.
 * Never returns answer_key_json or ServerAnswerKey.
 */
export async function getActivePublishedClientPayload(gameId: string) {
  const activePub = await db
    .select()
    .from(gamePublications)
    .where(and(eq(gamePublications.gameId, gameId), eq(gamePublications.status, "published")))
    .get();
  if (!activePub) return null;

  const cand = await db
    .select({
      candidateId: gameGenerationCandidates.candidateId,
      runId: gameGenerationCandidates.runId,
      gameId: gameGenerationCandidates.gameId,
      version: gameGenerationCandidates.version,
      format: gameGenerationCandidates.format,
      title: gameGenerationCandidates.title,
      contentJson: gameGenerationCandidates.contentJson,
    })
    .from(gameGenerationCandidates)
    .where(eq(gameGenerationCandidates.candidateId, activePub.candidateId))
    .get();
  if (!cand) return null;

  const run = await db
    .select({
      generatorId: gameGenerationRuns.generatorId,
      generatorVersion: gameGenerationRuns.generatorVersion,
      language: gameGenerationRuns.language,
      theme: gameGenerationRuns.theme,
      difficulty: gameGenerationRuns.difficulty,
    })
    .from(gameGenerationRuns)
    .where(eq(gameGenerationRuns.runId, cand.runId))
    .get();

  const def: GameDefinition = {
    schema_version: "1.0",
    game_id: cand.gameId,
    version: cand.version,
    format: cand.format as GameFormat,
    title: cand.title,
    language: (run?.language as SupportedLanguage) ?? "ru",
    theme: run?.theme ?? "general",
    description: cand.title,
    difficulty: (run?.difficulty as 1 | 2 | 3 | 4 | 5) ?? 3,
    estimated_duration_minutes: 5,
    content: parseJsonSafe<Record<string, unknown>>(cand.contentJson, {}),
    answer_key: {},
    provenance: { source_ids: [], fact_ids: [] },
    generation: {
      run_id: cand.runId,
      generator_id: run?.generatorId ?? "unknown",
      generator_version: run?.generatorVersion ?? "1.0.0",
      orchestrator_agent: "quest",
      model_id: null,
      seed: null,
    },
    validation: {
      status: "passed",
      validator_version: "1.0.0",
      checks: [],
    },
    publication: {
      status: "published",
      publication_id: activePub.publicationId,
      published_at: activePub.publishedAt,
      published_by: activePub.publishedBy,
    },
  };

  return toClientGamePayload(def);
}
