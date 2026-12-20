// ============================================================================
// JHQ WORKERS-COMPATIBLE BOUNDED IMPORT VALIDATOR (H3 P1 Remediation)
// Pure module — ZERO `node:fs`, ZERO `better-sqlite3`, ZERO repo paths!
// Safe to import from Cloudflare Workers / OpenNext API routes.
//
// Design guarantees:
//   - Hard payload byte cap (`MAX_IMPORT_BYTES = 512 KiB`) and chunk cap (50 rows).
//   - Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
//   - Forces `publicationStatus = 'draft'` — NEVER auto-publishes on import.
//   - Defaults to `mode: 'dry_run'`. Commit path is additionally gated behind
//     explicit `ALLOW_HTTP_CHUNKED_IMPORT === '1'` (disabled by default in prod).
//   - All-or-nothing validation: zero partial commits on malformed chunks.
// ============================================================================

import { z } from "zod";
import { JHQ_CATEGORIES, JHQ_EPOCHS } from "@/lib/daily-quest-constants";

export const MAX_IMPORT_BYTES = 512 * 1024;
export const MAX_IMPORT_CHUNK_ROWS = 50;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function hasPrototypePollutionKeys(value: unknown, depth = 0): boolean {
  if (depth > 6 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollutionKeys(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasPrototypePollutionKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

const personRowSchema = z.object({
  id: z.string().regex(/^JCWC-\d{4}$/),
  fullName: z.string().min(2).max(160),
  era: z.enum(JHQ_EPOCHS),
  primaryCategory: z.enum(JHQ_CATEGORIES),
  birthYear: z.string().max(40).default(""),
  deathYear: z.string().max(40).default(""),
  birthPlace: z.string().max(160).default(""),
  countryRegion: z.string().max(120).default(""),
  profession: z.string().max(160).default(""),
  mainAchievement: z.string().min(3).max(600),
  detailedBiography: z.string().min(10).max(5000),
  originSource: z.string().min(5).max(500),
  achievementSource: z.string().min(5).max(500),
  verificationStatus: z.enum(["Подтверждено", "Требует проверки", "На проверке"]),
  batchId: z.string().regex(/^batch_\d{2}$/).default("batch_01"),
});

const riddleRowSchema = z.object({
  riddleId: z.string().regex(/^JCWC-\d{4}-Q\d+$/),
  personId: z.string().regex(/^JCWC-\d{4}$/),
  angle: z.string().min(1).max(80),
  question: z.string().min(8).max(800),
  options: z.array(z.string().min(1).max(300)).min(2).max(6),
  correctOptionIndex: z.number().int().min(0).max(5),
  correctAnswer: z.string().min(1).max(300),
  explanation: z.string().min(5).max(1200),
  difficulty: z.number().int().min(1).max(5),
  gameModes: z.array(z.string().min(1).max(40)).min(1).max(10),
});

export const chunkImportEnvelopeSchema = z.object({
  mode: z.enum(["dry_run", "commit"]).default("dry_run"),
  entityType: z.enum(["persons", "riddles"]),
  rows: z.array(z.unknown()).min(1).max(MAX_IMPORT_CHUNK_ROWS),
});

export interface ChunkValidationReport {
  ok: boolean;
  mode: "dry_run" | "commit";
  entityType: "persons" | "riddles";
  totalRows: number;
  validCount: number;
  errorCount: number;
  errors: Array<{ index: number; message: string }>;
  forcedPublicationStatus: "draft";
  validRows: Array<z.infer<typeof personRowSchema> | z.infer<typeof riddleRowSchema>>;
}

export function validateImportChunk(rawBody: unknown): ChunkValidationReport {
  if (hasPrototypePollutionKeys(rawBody)) {
    return {
      ok: false,
      mode: "dry_run",
      entityType: "persons",
      totalRows: 0,
      validCount: 0,
      errorCount: 1,
      errors: [{ index: -1, message: "FORBIDDEN_OBJECT_KEYS_DETECTED" }],
      forcedPublicationStatus: "draft",
      validRows: [],
    };
  }

  const envelope = chunkImportEnvelopeSchema.safeParse(rawBody);
  if (!envelope.success) {
    return {
      ok: false,
      mode: "dry_run",
      entityType: "persons",
      totalRows: 0,
      validCount: 0,
      errorCount: 1,
      errors: [
        {
          index: -1,
          message: `Invalid envelope: ${envelope.error.issues[0]?.message ?? "schema_error"}`,
        },
      ],
      forcedPublicationStatus: "draft",
      validRows: [],
    };
  }

  const { mode, entityType, rows } = envelope.data;
  const errors: Array<{ index: number; message: string }> = [];
  const validRows: ChunkValidationReport["validRows"] = [];
  const seenIds = new Set<string>();

  rows.forEach((row, index) => {
    if (entityType === "persons") {
      const parsed = personRowSchema.safeParse(row);
      if (!parsed.success) {
        errors.push({
          index,
          message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        });
        return;
      }
      if (seenIds.has(parsed.data.id)) {
        errors.push({ index, message: `Duplicate id in chunk: ${parsed.data.id}` });
        return;
      }
      seenIds.add(parsed.data.id);
      validRows.push(parsed.data);
    } else {
      const parsed = riddleRowSchema.safeParse(row);
      if (!parsed.success) {
        errors.push({
          index,
          message: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        });
        return;
      }
      if (parsed.data.correctOptionIndex >= parsed.data.options.length) {
        errors.push({
          index,
          message: `correctOptionIndex (${parsed.data.correctOptionIndex}) out of options bounds (${parsed.data.options.length})`,
        });
        return;
      }
      if (seenIds.has(parsed.data.riddleId)) {
        errors.push({ index, message: `Duplicate riddleId in chunk: ${parsed.data.riddleId}` });
        return;
      }
      seenIds.add(parsed.data.riddleId);
      validRows.push(parsed.data);
    }
  });

  return {
    ok: errors.length === 0,
    mode,
    entityType,
    totalRows: rows.length,
    validCount: validRows.length,
    errorCount: errors.length,
    errors,
    forcedPublicationStatus: "draft",
    validRows,
  };
}
