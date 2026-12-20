// ============================================================================
// JHQ GAME FACTORY — DUAL-RUNTIME ATOMIC TRANSACTION LAYER (PR 1B / WP2)
// Supports BOTH:
//   - Cloudflare D1 via native `d1.batch(preparedStatements)`
//   - Local better-sqlite3 via synchronous `sqlite.transaction(...)`
// ZERO unsafe runtime casts (does not call `.batch()` on better-sqlite3).
// ============================================================================

import type Database from "better-sqlite3";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getSqlite } from "@/db";

export type SqlParam = string | number | null;

export interface AtomicSqlStatement {
  sql: string;
  params?: ReadonlyArray<SqlParam>;
}

export interface AtomicSqlResult {
  changes: number;
}

export interface MinimalD1PreparedStatement {
  bind(...values: SqlParam[]): MinimalD1PreparedStatement;
}

export interface MinimalD1Result {
  meta?: { changes?: number };
}

export interface MinimalD1Database {
  prepare(query: string): MinimalD1PreparedStatement;
  batch(statements: MinimalD1PreparedStatement[]): Promise<MinimalD1Result[]>;
}

export type AtomicDbRuntime =
  | { kind: "d1"; d1: MinimalD1Database }
  | { kind: "sqlite"; sqlite: Database.Database };

function isD1Database(candidate: unknown): candidate is MinimalD1Database {
  return (
    candidate !== null &&
    typeof candidate === "object" &&
    typeof (candidate as MinimalD1Database).prepare === "function" &&
    typeof (candidate as MinimalD1Database).batch === "function"
  );
}

/**
 * Resolves the active atomic database handle without unsafe casts.
 * Returns Cloudflare D1 when executing inside a Workers request context;
 * otherwise returns the local better-sqlite3 instance.
 */
export function resolveAtomicDbRuntime(
  override?: AtomicDbRuntime
): AtomicDbRuntime {
  if (override) return override;

  try {
    const ctx = getCloudflareContext();
    const envDb = (ctx?.env as { DB?: unknown } | undefined)?.DB;
    if (isD1Database(envDb)) {
      return { kind: "d1", d1: envDb };
    }
  } catch {
    // Not inside a Cloudflare Workers request context — fall back to local SQLite.
  }

  return { kind: "sqlite", sqlite: getSqlite() };
}

/**
 * Executes multiple SQL statements as a SINGLE atomic transaction on both
 * Cloudflare D1 (`batch()`) and local better-sqlite3 (`transaction()`).
 * If any statement fails (e.g., UNIQUE / CHECK / FK violation), the entire
 * batch rolls back atomically.
 */
export async function runAtomicSqlBatch(
  statements: ReadonlyArray<AtomicSqlStatement>,
  override?: AtomicDbRuntime
): Promise<AtomicSqlResult[]> {
  if (statements.length === 0) {
    return [];
  }

  const runtime = resolveAtomicDbRuntime(override);

  if (runtime.kind === "d1") {
    const prepared = statements.map((stmt) => {
      const base = runtime.d1.prepare(stmt.sql);
      return stmt.params && stmt.params.length > 0
        ? base.bind(...stmt.params)
        : base;
    });
    const results = await runtime.d1.batch(prepared);
    return results.map((r) => ({ changes: r.meta?.changes ?? 0 }));
  }

  const executeTx = runtime.sqlite.transaction(
    (items: ReadonlyArray<AtomicSqlStatement>): AtomicSqlResult[] => {
      const out: AtomicSqlResult[] = [];
      for (const stmt of items) {
        const prepared = runtime.sqlite.prepare(stmt.sql);
        const res =
          stmt.params && stmt.params.length > 0
            ? prepared.run(...stmt.params)
            : prepared.run();
        out.push({ changes: res.changes });
      }
      return out;
    }
  );

  return executeTx(statements);
}

/**
 * Detects SQLite/D1 unique constraint violations across both runtimes.
 */
export function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: unknown }).code;
  if (code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT_PRIMARYKEY") {
    return true;
  }
  return /UNIQUE constraint failed/i.test(err.message);
}
