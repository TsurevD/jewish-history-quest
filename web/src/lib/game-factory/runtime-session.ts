// ============================================================================
// JHQ GAME FACTORY — DEDICATED PLAYER SESSION RUNTIME (D5 / Phases 2–3)
// Stores sessions inside existing `game_sessions` (`mode = "gf:<format>"`) so
// guest->user migration (`migrateGuestProgressToUser`) works out of the box
// with ZERO changes to `/api/game/sessions` or `game-engine.ts`.
// Features:
//   - Independent per-format feature flags (all default false).
//   - Dual-source loader (active DB publication -> verified static adapter).
//   - Session creation idempotency + SHA-256 conflict detection (409).
//   - Strict session ownership (including null-owner SESSION_FORBIDDEN).
//   - Progressive server-side hint/clue reveal & grading.
//   - Verified JCWC-XXXX person card unlocks & redacted analytics_events.
// ============================================================================

import crypto from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  db,
  gameAnswers,
  gameGenerationCandidates,
  gameGenerationRuns,
  gamePublications,
  gameSessions,
  persons,
  userCollection,
} from "@/db";
import { CLASSIC_CROSSWORD_PUZZLE } from "@/lib/crossword-data";
import { INVESTIGATION_CASES, REBUS_PUZZLES } from "@/lib/detective-rebus-data";
import { SATIRE_CARDS } from "@/lib/satire-data";
import { TRUTH_OR_SATIRE_ITEMS } from "@/lib/truth-satire-data";
import { VISUAL_CLUE_MYSTERIES } from "@/lib/visual-mysteries-data";
import { CRYPTIC_CROSSWORD_PACKS, WORD_SEARCH_PACKS } from "@/lib/word-puzzles-data";
import {
  classicCrosswordAdapter,
  crosswordSessionGrader,
  type CrosswordAnswerKey,
} from "./adapters/crossword";
import {
  crypticCrosswordAdapter,
  crypticCrosswordSessionGrader,
  type CrypticAnswerKey,
} from "./adapters/cryptic-crossword";
import {
  detectiveSessionGrader,
  investigationCaseAdapter,
  visualMysteryAdapter,
  type InvestigationCaseAnswerKey,
  type VisualDossierAnswerKey,
} from "./adapters/investigation";
import { rebusSessionGrader, rebusStaticAdapter, type RebusStaticAnswerKey } from "./adapters/rebus";
import { satireCardAdapter, satireSessionGrader, type SatireAnswerKey } from "./adapters/satire";
import {
  truthOrSatireAdapter,
  truthOrSatireSessionGrader,
  type TruthOrSatireAnswerKey,
} from "./adapters/truth-or-satire";
import {
  wordSearchSessionGrader,
  wordSearchStaticAdapter,
  type WordSearchStaticAnswerKey,
} from "./adapters/word-search";
import { trackGameFactoryEvent, type GameFactoryEventAttribution } from "./analytics";
import { isGameFormatServerEnabled } from "./feature-flags";
import { computeRequestFingerprint, normalizeIdempotencyKey } from "./logging";
import { extractVerifiedPersonIds, isVerifiedPersonId } from "./provenance";
import { assertNoSecretLeak, toClientGamePayload, toServerAnswerKey } from "./serializer";
import type { ClientGamePayload, GameDefinition, GameFormat, ServerAnswerKey, SupportedLanguage } from "./types";

export type RuntimeSupportedFormat =
  | "crossword"
  | "satire"
  | "truth_or_satire"
  | "rebus"
  | "word_search"
  | "cryptic_crossword"
  | "detective";

const SUPPORTED_RUNTIME_FORMATS = new Set<string>([
  "crossword",
  "satire",
  "truth_or_satire",
  "rebus",
  "word_search",
  "cryptic_crossword",
  "detective",
]);

interface FactorySessionStoredState {
  version: 1;
  source: "published_db" | "static_adapter";
  attribution: GameFactoryEventAttribution;
  serverKey: ServerAnswerKey<unknown>;
  clientPayload: ClientGamePayload<unknown>;
  hintsUsed: number;
  solvedItems: string[];
  totalItems: number;
  startedAtMs: number;
  rated: boolean;
}

interface FactorySessionConfig {
  gameId: string;
  gameVersion: number;
  generatorId: string;
  generatorVersion: string;
  idempotencyKey?: string | null;
  requestFingerprint?: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

function sessionModeKey(format: GameFormat): string {
  return `gf:${format}`;
}

function ownerKeyFor(userId: string | null, guestToken: string | null): string | null {
  if (userId) return `user:${userId}`;
  if (guestToken) return `guest:${guestToken}`;
  return null;
}

function loadStaticDefinition(
  format: RuntimeSupportedFormat,
  gameId?: string
): GameDefinition<unknown, unknown> {
  if (format === "crossword") {
    return classicCrosswordAdapter.toGameDefinition(CLASSIC_CROSSWORD_PUZZLE) as GameDefinition<unknown, unknown>;
  }
  if (format === "satire") {
    const picked =
      SATIRE_CARDS.find((c) => `JHQ-SAT-${c.id}` === gameId || c.id === gameId) ??
      SATIRE_CARDS[0];
    return satireCardAdapter.toGameDefinition(picked) as GameDefinition<unknown, unknown>;
  }
  if (format === "truth_or_satire") {
    const picked =
      TRUTH_OR_SATIRE_ITEMS.find((i) => `JHQ-TOS-${i.id}` === gameId || i.id === gameId) ??
      TRUTH_OR_SATIRE_ITEMS[0];
    return truthOrSatireAdapter.toGameDefinition(picked) as GameDefinition<unknown, unknown>;
  }
  if (format === "rebus") {
    const picked =
      REBUS_PUZZLES.find((r) => `JHQ-REB-${r.id}` === gameId || r.id === gameId) ??
      REBUS_PUZZLES[0];
    return rebusStaticAdapter.toGameDefinition(picked) as GameDefinition<unknown, unknown>;
  }
  if (format === "word_search") {
    const picked =
      WORD_SEARCH_PACKS.find((p) => `JHQ-WS-${p.id}` === gameId || p.id === gameId) ??
      WORD_SEARCH_PACKS[0];
    return wordSearchStaticAdapter.toGameDefinition(picked) as GameDefinition<unknown, unknown>;
  }
  if (format === "cryptic_crossword") {
    const picked =
      CRYPTIC_CROSSWORD_PACKS.find((p) => `JHQ-CCW-${p.id}` === gameId || p.id === gameId) ??
      CRYPTIC_CROSSWORD_PACKS[0];
    return crypticCrosswordAdapter.toGameDefinition(picked) as GameDefinition<unknown, unknown>;
  }
  // detective: visual dossier or investigation case
  const foundCase = INVESTIGATION_CASES.find(
    (c) => `JHQ-CASE-${c.id}` === gameId || c.id === gameId
  );
  if (foundCase) {
    return investigationCaseAdapter.toGameDefinition(foundCase) as GameDefinition<unknown, unknown>;
  }
  const foundMystery =
    VISUAL_CLUE_MYSTERIES.find((m) => `JHQ-VM-${m.id}` === gameId || m.id === gameId) ??
    VISUAL_CLUE_MYSTERIES[0];
  return visualMysteryAdapter.toGameDefinition(foundMystery) as GameDefinition<unknown, unknown>;
}

function countTotalItems(def: GameDefinition<unknown, unknown>): number {
  const c = def.content as Record<string, unknown>;
  if (def.format === "crossword" || def.format === "cryptic_crossword") {
    return Array.isArray(c.slots) ? c.slots.length : 1;
  }
  if (def.format === "word_search") {
    return Array.isArray(c.targetWords) ? c.targetWords.length : 1;
  }
  if (def.format === "detective" && c.variant === "case") {
    return Array.isArray(c.questions) ? c.questions.length : 1;
  }
  return 1;
}

async function resolveGameDefinition(
  format: RuntimeSupportedFormat,
  requestedGameId?: string
): Promise<{ source: "published_db" | "static_adapter"; def: GameDefinition<unknown, unknown>; runId: string | null; candidateId: string | null }> {
  // 1. Try active published DB candidate first (dual-source loader)
  const pubQuery = requestedGameId
    ? await db
        .select()
        .from(gamePublications)
        .where(
          and(
            eq(gamePublications.gameId, requestedGameId),
            eq(gamePublications.status, "published")
          )
        )
        .get()
    : await db
        .select()
        .from(gamePublications)
        .where(eq(gamePublications.status, "published"))
        .orderBy(desc(gamePublications.publishedAt))
        .get();

  if (pubQuery) {
    const cand = await db
      .select()
      .from(gameGenerationCandidates)
      .where(
        and(
          eq(gameGenerationCandidates.candidateId, pubQuery.candidateId),
          eq(gameGenerationCandidates.format, format)
        )
      )
      .get();

    if (cand) {
      const run = await db
        .select()
        .from(gameGenerationRuns)
        .where(eq(gameGenerationRuns.runId, cand.runId))
        .get();
      const def: GameDefinition<unknown, unknown> = {
        schema_version: "1.0",
        game_id: cand.gameId,
        version: cand.version,
        format: cand.format as GameFormat,
        title: cand.title,
        language: (run?.language as SupportedLanguage) ?? "ru",
        theme: run?.theme ?? format,
        description: cand.title,
        difficulty: (run?.difficulty as 1 | 2 | 3 | 4 | 5) ?? 3,
        estimated_duration_minutes: 5,
        content: JSON.parse(cand.contentJson),
        answer_key: JSON.parse(cand.answerKeyJson),
        provenance: JSON.parse(cand.provenanceJson || '{"source_ids":[],"fact_ids":[]}'),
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
          validator_version: "1.0.0",
          checks: [],
        },
        publication: {
          status: "published",
          publication_id: pubQuery.publicationId,
          published_at: pubQuery.publishedAt,
          published_by: pubQuery.publishedBy,
        },
      };
      return { source: "published_db", def, runId: cand.runId, candidateId: cand.candidateId };
    }
  }

  // 2. Fallback seamlessly to verified static adapter
  const def = loadStaticDefinition(format, requestedGameId);
  return { source: "static_adapter", def, runId: null, candidateId: null };
}

function toPublicSessionSnapshot(
  session: typeof gameSessions.$inferSelect,
  state: FactorySessionStoredState
) {
  // Always assert zero secret leakage before leaving the server layer
  assertNoSecretLeak(state.clientPayload);
  return {
    sessionId: session.id,
    format: state.attribution.format,
    source: state.source,
    status: session.status,
    score: session.score,
    maxScore: session.maxScore,
    correctCount: session.correctCount,
    totalItems: state.totalItems,
    solvedItems: state.solvedItems,
    hintsUsed: state.hintsUsed,
    rated: state.rated,
    game: state.clientPayload,
  };
}

async function loadOwnedFactorySession(
  sessionId: string,
  userId: string | null,
  guestToken: string | null
) {
  const session = await db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, sessionId))
    .get();
  if (!session || !session.mode.startsWith("gf:")) {
    throw new Error("SESSION_NOT_FOUND");
  }
  if (session.userId) {
    if (!userId || userId !== session.userId) throw new Error("SESSION_FORBIDDEN");
  } else if (session.guestToken) {
    if (!guestToken || guestToken !== session.guestToken) throw new Error("SESSION_FORBIDDEN");
  } else {
    throw new Error("SESSION_FORBIDDEN");
  }

  const state = JSON.parse(session.questionPayloadJson) as FactorySessionStoredState;
  if (!state || state.version !== 1 || !state.serverKey || !state.clientPayload) {
    throw new Error("SESSION_CORRUPTED");
  }
  return { session, state };
}

export async function createFactoryGameSession(params: {
  format: GameFormat;
  gameId?: string;
  userId: string | null;
  guestToken: string | null;
  idempotencyKey?: string;
  env?: Record<string, string | undefined>;
}) {
  if (!SUPPORTED_RUNTIME_FORMATS.has(params.format)) {
    throw new Error(`FORMAT_NOT_SUPPORTED_IN_RUNTIME: ${params.format}`);
  }
  if (!isGameFormatServerEnabled(params.format, params.env)) {
    throw new Error(`FORMAT_SERVER_MODE_DISABLED: ${params.format}`);
  }

  const ownerKey = ownerKeyFor(params.userId, params.guestToken);
  if (!ownerKey) {
    throw new Error("SESSION_OWNER_REQUIRED");
  }

  const modeKey = sessionModeKey(params.format);
  const normalizedKey = params.idempotencyKey
    ? normalizeIdempotencyKey(params.idempotencyKey)
    : null;
  const requestFingerprint = normalizedKey
    ? computeRequestFingerprint({
        scope: "session_creation",
        payload: { format: params.format, gameId: params.gameId ?? null, ownerKey },
      })
    : null;

  if (normalizedKey) {
    const ownedRows = await db
      .select()
      .from(gameSessions)
      .where(
        params.userId
          ? and(eq(gameSessions.mode, modeKey), eq(gameSessions.userId, params.userId))
          : and(eq(gameSessions.mode, modeKey), eq(gameSessions.guestToken, params.guestToken!))
      )
      .all();
    for (const row of ownedRows) {
      const cfg = JSON.parse(row.configJson || "{}") as FactorySessionConfig;
      if (cfg.idempotencyKey === normalizedKey) {
        if (cfg.requestFingerprint && cfg.requestFingerprint !== requestFingerprint) {
          throw new Error("IDEMPOTENCY_CONFLICT");
        }
        const state = JSON.parse(row.questionPayloadJson) as FactorySessionStoredState;
        return { idempotentReplay: true, ...toPublicSessionSnapshot(row, state) };
      }
    }
  }

  const resolved = await resolveGameDefinition(
    params.format as RuntimeSupportedFormat,
    params.gameId
  );
  const clientPayload = toClientGamePayload(resolved.def);
  const serverKey = toServerAnswerKey(resolved.def);
  const totalItems = countTotalItems(resolved.def);

  const attribution: GameFactoryEventAttribution = {
    format: resolved.def.format,
    generator_id: resolved.def.generation.generator_id,
    generator_version: resolved.def.generation.generator_version,
    game_id: resolved.def.game_id,
    game_version: resolved.def.version,
    run_id: resolved.runId,
    candidate_id: resolved.candidateId,
    difficulty: resolved.def.difficulty,
    language: resolved.def.language,
  };

  const sessionId = crypto.randomUUID();
  const ts = nowIso();
  const state: FactorySessionStoredState = {
    version: 1,
    source: resolved.source,
    attribution,
    serverKey,
    clientPayload,
    hintsUsed: 0,
    solvedItems: [],
    totalItems,
    startedAtMs: Date.now(),
    rated: false,
  };

  const config: FactorySessionConfig = {
    gameId: resolved.def.game_id,
    gameVersion: resolved.def.version,
    generatorId: resolved.def.generation.generator_id,
    generatorVersion: resolved.def.generation.generator_version,
    idempotencyKey: normalizedKey,
    requestFingerprint,
  };

  const newRow: typeof gameSessions.$inferInsert = {
    id: sessionId,
    userId: params.userId,
    guestToken: params.guestToken,
    mode: modeKey,
    configJson: JSON.stringify(config),
    questionPayloadJson: JSON.stringify(state),
    currentIndex: 0,
    score: 0,
    maxScore: totalItems * 100,
    correctCount: 0,
    totalQuestions: totalItems,
    status: "active",
    startedAt: ts,
    completedAt: null,
  };

  await db.insert(gameSessions).values(newRow).run();

  await trackGameFactoryEvent({
    eventName: "game_start",
    attribution,
    userId: params.userId,
    guestToken: params.guestToken,
    sessionId,
    extra: { source: resolved.source },
  });

  const saved = await db
    .select()
    .from(gameSessions)
    .where(eq(gameSessions.id, sessionId))
    .get();
  return { idempotentReplay: false, ...toPublicSessionSnapshot(saved!, state) };
}

export async function getFactoryGameSession(params: {
  sessionId: string;
  userId: string | null;
  guestToken: string | null;
}) {
  const { session, state } = await loadOwnedFactorySession(
    params.sessionId,
    params.userId,
    params.guestToken
  );
  return toPublicSessionSnapshot(session, state);
}

export type FactorySessionAction =
  | { type: "use_hint"; tileIndex?: number }
  | {
      type: "submit_answer";
      slotId?: string;
      guess?: string;
      selectedOptionIndex?: number;
      verdict?: boolean;
      targetId?: string;
      cells?: Array<{ r: number; c: number }>;
      questionId?: string;
    }
  | { type: "abandon" }
  | { type: "rate"; rating: number };

async function maybeUnlockVerifiedCard(
  session: typeof gameSessions.$inferSelect,
  serverKey: ServerAnswerKey<unknown>
) {
  const ownerKey = ownerKeyFor(session.userId, session.guestToken);
  if (!ownerKey) return null;

  const verifiedIds = serverKey.provenance.provenance_refs
    ? extractVerifiedPersonIds(serverKey.provenance.provenance_refs)
    : serverKey.provenance.source_ids.filter(isVerifiedPersonId);
  if (verifiedIds.length === 0) return null;

  const personId = verifiedIds[0];
  const existsInPersons = await db
    .select({ id: persons.id })
    .from(persons)
    .where(eq(persons.id, personId))
    .get();
  if (!existsInPersons) return null;

  const already = await db
    .select({ id: userCollection.id })
    .from(userCollection)
    .where(
      and(eq(userCollection.ownerKey, ownerKey), eq(userCollection.personId, personId))
    )
    .get();
  if (already) return null;

  await db
    .insert(userCollection)
    .values({
      id: crypto.randomUUID(),
      ownerKey,
      userId: session.userId,
      guestToken: session.guestToken,
      personId,
      rarity: "common",
      unlockedVia: session.mode,
      unlockedAt: nowIso(),
    })
    .run();

  return personId;
}

export async function applyFactorySessionAction(params: {
  sessionId: string;
  userId: string | null;
  guestToken: string | null;
  action: FactorySessionAction;
}) {
  const { session, state } = await loadOwnedFactorySession(
    params.sessionId,
    params.userId,
    params.guestToken
  );

  const action = params.action;

  if (action.type === "rate") {
    if (!Number.isInteger(action.rating) || action.rating < 1 || action.rating > 5) {
      throw new Error("INVALID_RATING");
    }
    if (!state.rated) {
      state.rated = true;
      await db
        .update(gameSessions)
        .set({ questionPayloadJson: JSON.stringify(state) })
        .where(eq(gameSessions.id, session.id))
        .run();
      await trackGameFactoryEvent({
        eventName: "game_rated",
        attribution: state.attribution,
        userId: session.userId,
        guestToken: session.guestToken,
        sessionId: session.id,
        extra: { rating: action.rating },
      });
    }
    return {
      ok: true,
      rated: true,
      session: toPublicSessionSnapshot(session, state),
    };
  }

  if (session.status !== "active") {
    throw new Error("SESSION_NOT_ACTIVE");
  }

  if (action.type === "abandon") {
    const ts = nowIso();
    await db
      .update(gameSessions)
      .set({ status: "abandoned", completedAt: ts })
      .where(eq(gameSessions.id, session.id))
      .run();
    await trackGameFactoryEvent({
      eventName: "game_abandoned",
      attribution: state.attribution,
      userId: session.userId,
      guestToken: session.guestToken,
      sessionId: session.id,
      extra: { step: state.solvedItems.length, duration_ms: Math.max(0, Date.now() - state.startedAtMs) },
    });
    const updated = { ...session, status: "abandoned", completedAt: ts };
    return { ok: true, session: toPublicSessionSnapshot(updated, state) };
  }

  if (action.type === "use_hint") {
    let hintPayload: Record<string, unknown> | null = null;
    const fmt = state.serverKey.format;

    if (fmt === "satire") {
      const k = state.serverKey.answer_key as SatireAnswerKey;
      if (state.hintsUsed < k.hints.length) {
        hintPayload = { hintIndex: state.hintsUsed, hint: k.hints[state.hintsUsed] };
        state.hintsUsed++;
      }
    } else if (fmt === "detective") {
      const k = state.serverKey.answer_key as VisualDossierAnswerKey | InvestigationCaseAnswerKey;
      if (k.variant === "visual_dossier") {
        const c = state.clientPayload.content as { revealedClues: unknown[] };
        const nextIdx = c.revealedClues.length;
        if (nextIdx < k.allClues.length) {
          const nextClue = structuredClone(k.allClues[nextIdx]);
          c.revealedClues.push(nextClue);
          state.hintsUsed++;
          hintPayload = { clue: nextClue };
        }
      }
    } else if (fmt === "rebus") {
      const k = state.serverKey.answer_key as RebusStaticAnswerKey;
      const idx = action.tileIndex ?? state.hintsUsed;
      const found = k.tileHints?.find((t) => t.index === idx && t.baseWord);
      if (found) {
        state.hintsUsed++;
        hintPayload = { tileIndex: found.index, baseWord: found.baseWord };
      }
    } else if (fmt === "cryptic_crossword") {
      const k = state.serverKey.answer_key as CrypticAnswerKey;
      const slotKeys = Object.keys(k.slots);
      const pickedKey = slotKeys[Math.min(state.hintsUsed, Math.max(0, slotKeys.length - 1))];
      if (pickedKey && k.slots[pickedKey]) {
        state.hintsUsed++;
        hintPayload = { slotId: pickedKey, hint: k.slots[pickedKey].logicHint };
      }
    }

    if (hintPayload) {
      await db
        .update(gameSessions)
        .set({ questionPayloadJson: JSON.stringify(state) })
        .where(eq(gameSessions.id, session.id))
        .run();
      await trackGameFactoryEvent({
        eventName: "hint_used",
        attribution: state.attribution,
        userId: session.userId,
        guestToken: session.guestToken,
        sessionId: session.id,
        extra: { hints_used_total: state.hintsUsed },
      });
    }

    return {
      ok: true,
      hint: hintPayload,
      session: toPublicSessionSnapshot(session, state),
    };
  }

  // submit_answer
  const fmt = state.serverKey.format;
  const elapsedMs = Math.max(0, Date.now() - state.startedAtMs);
  let gradeResult: {
    isCorrect: boolean;
    pointsAwarded: number;
    feedback: object;
    revealPayload?: Record<string, unknown>;
  };
  let itemKey = "main";

  if (fmt === "crossword") {
    itemKey = action.slotId ?? "";
    gradeResult = crosswordSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<CrosswordAnswerKey>,
      submission: { slotId: itemKey, guess: action.guess ?? "" },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else if (fmt === "satire") {
    gradeResult = satireSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<SatireAnswerKey>,
      submission: { selectedOptionIndex: action.selectedOptionIndex ?? -1 },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else if (fmt === "truth_or_satire") {
    gradeResult = truthOrSatireSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<TruthOrSatireAnswerKey>,
      submission: { verdict: Boolean(action.verdict) },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else if (fmt === "rebus") {
    gradeResult = rebusSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<RebusStaticAnswerKey>,
      submission: { guess: action.guess ?? "" },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else if (fmt === "word_search") {
    itemKey = action.targetId ?? "";
    gradeResult = wordSearchSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<WordSearchStaticAnswerKey>,
      submission: { targetId: itemKey, cells: action.cells ?? [] },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else if (fmt === "cryptic_crossword") {
    itemKey = action.slotId ?? "";
    gradeResult = crypticCrosswordSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<CrypticAnswerKey>,
      submission: { slotId: itemKey, guess: action.guess ?? "" },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else if (fmt === "detective") {
    itemKey = action.questionId ?? "verdict";
    gradeResult = detectiveSessionGrader.grade({
      serverKey: state.serverKey as ServerAnswerKey<VisualDossierAnswerKey | InvestigationCaseAnswerKey>,
      submission: {
        questionId: action.questionId,
        selectedOptionIndex: action.selectedOptionIndex ?? -1,
      },
      hintsUsed: state.hintsUsed,
      timeMs: elapsedMs,
    });
  } else {
    throw new Error(`FORMAT_NOT_SUPPORTED_IN_RUNTIME: ${fmt}`);
  }

  let newScore = session.score;
  let newCorrect = session.correctCount;
  const alreadySolved = state.solvedItems.includes(itemKey);

  if (gradeResult.isCorrect && !alreadySolved) {
    state.solvedItems.push(itemKey);
    newScore += gradeResult.pointsAwarded;
    newCorrect += 1;
  }

  const singleShotFormats = new Set(["satire", "truth_or_satire", "rebus"]);
  const isCompleted =
    state.solvedItems.length >= state.totalItems ||
    (singleShotFormats.has(fmt) && !gradeResult.isCorrect);
  const nextStatus = isCompleted ? "completed" : "active";
  const ts = nowIso();

  await db
    .insert(gameAnswers)
    .values({
      id: crypto.randomUUID(),
      sessionId: session.id,
      questionIndex: session.currentIndex,
      questionId: `${state.attribution.game_id}:${itemKey}`,
      personId: null,
      submittedPayloadJson: JSON.stringify({ type: action.type, itemKey }),
      isCorrect: gradeResult.isCorrect,
      hintsUsed: state.hintsUsed,
      pointsAwarded: alreadySolved ? 0 : gradeResult.pointsAwarded,
      timeMs: elapsedMs,
      answeredAt: ts,
    })
    .run();

  await db
    .update(gameSessions)
    .set({
      questionPayloadJson: JSON.stringify(state),
      currentIndex: session.currentIndex + 1,
      score: newScore,
      correctCount: newCorrect,
      status: nextStatus,
      completedAt: isCompleted ? ts : null,
    })
    .where(eq(gameSessions.id, session.id))
    .run();

  await trackGameFactoryEvent({
    eventName: "answer_submitted",
    attribution: state.attribution,
    userId: session.userId,
    guestToken: session.guestToken,
    sessionId: session.id,
    extra: { is_correct: gradeResult.isCorrect, hints_used: state.hintsUsed },
  });

  let unlockedPersonId: string | null = null;
  if (isCompleted) {
    if (gradeResult.isCorrect || newCorrect > 0) {
      unlockedPersonId = await maybeUnlockVerifiedCard(session, state.serverKey);
    }
    await trackGameFactoryEvent({
      eventName: "game_completed",
      attribution: state.attribution,
      userId: session.userId,
      guestToken: session.guestToken,
      sessionId: session.id,
      extra: {
        score: newScore,
        duration_ms: elapsedMs,
        correct_count: newCorrect,
        total_items: state.totalItems,
      },
    });
  }

  const updated = {
    ...session,
    currentIndex: session.currentIndex + 1,
    score: newScore,
    correctCount: newCorrect,
    status: nextStatus,
    completedAt: isCompleted ? ts : null,
  };

  return {
    ok: true,
    isCorrect: gradeResult.isCorrect,
    pointsAwarded: alreadySolved ? 0 : gradeResult.pointsAwarded,
    feedback: gradeResult.feedback,
    ...(gradeResult.revealPayload ? { reveal: gradeResult.revealPayload } : {}),
    unlockedPersonId,
    session: toPublicSessionSnapshot(updated, state),
  };
}
