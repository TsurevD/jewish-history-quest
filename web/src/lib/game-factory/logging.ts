// ============================================================================
// JHQ GAME FACTORY — STRUCTURED TRACEABILITY LOGGING & IDEMPOTENCY HELPERS (PR 1A)
// Ensures every log event carries run_id, candidate_id, generator_version, seed,
// and validation_status while stripping any forbidden secret keys so answer keys
// can never leak into server or telemetry logs.
// ============================================================================

import crypto from "node:crypto";
import { FORBIDDEN_CLIENT_KEYS, findSecretKeyLeaks } from "./serializer";
import type { GameFactoryTraceContext, IdempotencyRecord, IdempotencyScope } from "./types";

export type GameFactoryLogLevel = "info" | "warn" | "error";

export interface StructuredGameFactoryLog {
  ts: string;
  level: GameFactoryLogLevel;
  component: "jhq_game_factory";
  event: string;
  run_id: string | null;
  candidate_id: string | null;
  generator_id: string | null;
  generator_version: string;
  seed: number | string | null;
  validation_status: GameFactoryTraceContext["validation_status"];
  format: string | null;
  data: Record<string, unknown>;
  redacted_fields?: string[];
}

function redactSecretsDeep(
  value: unknown,
  path: string,
  redactedPaths: string[]
): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item, idx) =>
      redactSecretsDeep(item, `${path}[${idx}]`, redactedPaths)
    );
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const nextPath = `${path}.${k}`;
    if (FORBIDDEN_CLIENT_KEYS.has(k)) {
      redactedPaths.push(nextPath);
    } else {
      clean[k] = redactSecretsDeep(v, nextPath, redactedPaths);
    }
  }
  return clean;
}

/**
 * Builds a structured traceability event guaranteed free of answer-key fields.
 * Forbidden keys and their values are omitted completely; only field paths are
 * recorded under `redacted_fields` for audit visibility.
 */
export function buildStructuredLogEvent(
  level: GameFactoryLogLevel,
  event: string,
  trace: GameFactoryTraceContext,
  data: Record<string, unknown> = {}
): StructuredGameFactoryLog {
  const redactedPaths: string[] = [];
  const safeData = redactSecretsDeep(data, "$", redactedPaths) as Record<
    string,
    unknown
  >;
  const remainingLeaks = findSecretKeyLeaks(safeData);
  if (remainingLeaks.length > 0) {
    throw new Error(`LOG_SECRET_LEAK_BLOCKED: ${remainingLeaks.join(", ")}`);
  }

  return {
    ts: new Date().toISOString(),
    level,
    component: "jhq_game_factory",
    event,
    run_id: trace.run_id ?? null,
    candidate_id: trace.candidate_id ?? null,
    generator_id: trace.generator_id ?? null,
    generator_version: trace.generator_version,
    seed: trace.seed ?? null,
    validation_status: trace.validation_status,
    format: trace.format ?? null,
    data: safeData,
    ...(redactedPaths.length > 0 ? { redacted_fields: redactedPaths } : {}),
  };
}

export function logGameFactoryEvent(
  level: GameFactoryLogLevel,
  event: string,
  trace: GameFactoryTraceContext,
  data: Record<string, unknown> = {}
): StructuredGameFactoryLog {
  const entry = buildStructuredLogEvent(level, event, trace, data);
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
  return entry;
}

function canonicalizeJson(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson);
  }
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value as Record<string, unknown>).sort()) {
    const val = (value as Record<string, unknown>)[key];
    if (val !== undefined) {
      sorted[key] = canonicalizeJson(val);
    }
  }
  return sorted;
}

export function normalizeIdempotencyKey(raw: string | null | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (trimmed.length < 4 || trimmed.length > 100) {
    throw new Error("INVALID_IDEMPOTENCY_KEY: length must be between 4 and 100 characters");
  }
  if (!/^[A-Za-z0-9._:-]+$/.test(trimmed)) {
    throw new Error("INVALID_IDEMPOTENCY_KEY: only [A-Za-z0-9._:-] characters allowed");
  }
  return trimmed;
}

/**
 * Deterministic SHA-256 fingerprint over canonical sorted JSON (independent of
 * object key insertion order). Reused by PR 1B for idempotent generation,
 * publication, and session creation conflict checks.
 */
export function computeRequestFingerprint(payload: unknown): string {
  const canonical = JSON.stringify(canonicalizeJson(payload));
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function createIdempotencyRecord(
  scope: IdempotencyScope,
  rawKey: string,
  payload: unknown
): IdempotencyRecord {
  return {
    scope,
    key: normalizeIdempotencyKey(rawKey),
    request_fingerprint: computeRequestFingerprint({ scope, payload }),
  };
}
