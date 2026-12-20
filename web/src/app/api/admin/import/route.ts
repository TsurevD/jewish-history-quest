// ============================================================================
// JHQ ADMIN IMPORT API — H3 P1 Remediation (Cloudflare Workers Compatible)
// Removed direct dependency on `src/lib/importer.ts` (`node:fs` + `better-sqlite3`).
// Local CLI bulk imports remain available via `web/scripts/seed.ts` / Wrangler D1.
//
// HTTP endpoint behavior:
//   - Enforces `content:import` RBAC + CSRF + audit logging.
//   - Hard body-size cap (`512 KiB`) and chunk cap (`50 rows`).
//   - `mode: "dry_run"` (default): validates schema & rejects prototype pollution.
//   - `mode: "commit"`: disabled by default (`ALLOW_HTTP_CHUNKED_IMPORT !== "1"`)
//     returning HTTP 503 with Wrangler D1 CLI import runbook instructions.
// ============================================================================

import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_CHUNK_ROWS,
  validateImportChunk,
} from "@/lib/d1-safe-import";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "content:import", {
    requireSameOrigin: true,
    auditAction: "import_denied",
    auditEntityType: "dataset_import",
    auditEntityId: "chunk",
    errorMessage: "Импорт датасетов доступен только администратору",
  });
  if (!auth.ok) return auth.response;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_IMPORT_BYTES) {
    return NextResponse.json(
      { error: "PAYLOAD_TOO_LARGE", maxBytes: MAX_IMPORT_BYTES },
      { status: 413 }
    );
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json({ error: "FAILED_TO_READ_BODY" }, { status: 400 });
  }
  if (rawText.length > MAX_IMPORT_BYTES) {
    return NextResponse.json(
      { error: "PAYLOAD_TOO_LARGE", maxBytes: MAX_IMPORT_BYTES },
      { status: 413 }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const report = validateImportChunk(parsedBody);

  await writeAuditLog({
    actor: auth.identity.user.email,
    actorUserId: auth.identity.user.id,
    action: report.mode === "dry_run" ? "dataset_import_dry_run" : "dataset_import_attempt",
    entityType: "dataset_import",
    entityId: report.entityType,
    summary: `Import ${report.mode} (${report.entityType}): ${report.validCount}/${report.totalRows} valid, ${report.errorCount} errors`,
  });

  if (!report.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: "IMPORT_VALIDATION_FAILED",
        mode: report.mode,
        entityType: report.entityType,
        totalRows: report.totalRows,
        validCount: report.validCount,
        errorCount: report.errorCount,
        errors: report.errors,
        note: "All-or-nothing validation: zero rows written.",
      },
      { status: 422 }
    );
  }

  if (report.mode === "dry_run") {
    return NextResponse.json({
      ok: true,
      mode: "dry_run",
      executed: false,
      entityType: report.entityType,
      totalRows: report.totalRows,
      validCount: report.validCount,
      forcedPublicationStatus: report.forcedPublicationStatus,
      maxChunkRows: MAX_IMPORT_CHUNK_ROWS,
      message: "Chunk validated cleanly. Zero database writes occurred (dry_run).",
    });
  }

  // Commit mode is intentionally disabled in production Workers until an approved
  // chunked/resumable D1 import workflow is explicitly enabled.
  return NextResponse.json(
    {
      ok: false,
      error: "HTTP_IMPORT_COMMIT_DISABLED",
      executed: false,
      status: "unavailable_use_wrangler_cli",
      validCount: report.validCount,
      recommendedWorkflow: [
        "1. Generate D1 SQL locally: tsx web/scripts/export-d1-sql.ts",
        "2. Verify SQL on isolated staging D1 clone first.",
        "3. Execute authorized import via: wrangler d1 execute <db-name> --file=<batch.sql>",
      ],
      note: "Legacy node:fs / better-sqlite3 runtime import has been removed from this Workers route.",
    },
    { status: 503 }
  );
}
