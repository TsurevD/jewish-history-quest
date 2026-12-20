// ============================================================================
// JHQ ADMIN BACKUP INFO ENDPOINT — M3 P1 Remediation
// Previously returned a misleading `"Recorded D1 Time Travel checkpoint"`
// message without executing any real backup operation. Now returns an honest
// `executed: false` status with exact operator CLI commands for Cloudflare D1
// Time Travel — preserving RBAC, CSRF, and secret-free error handling.
// ============================================================================

import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "system:backup", {
    requireSameOrigin: true,
    auditAction: "backup_denied",
    auditEntityType: "database",
    auditEntityId: "backup",
    errorMessage: "Операции резервного копирования доступны только администратору",
  });
  if (!auth.ok) return auth.response;

  await writeAuditLog({
    actor: auth.identity.user.email,
    actorUserId: auth.identity.user.id,
    action: "backup_instructions_requested",
    entityType: "database",
    entityId: "d1-time-travel",
    summary:
      "Returned manual D1 Time Travel operator instructions (no automated snapshot executed).",
  });

  return NextResponse.json(
    {
      ok: true,
      executed: false,
      status: "manual_operator_required",
      mode: "d1-time-travel-instructions",
      verifiedBackupCreated: false,
      message:
        "Автоматическая точка восстановления НЕ создана: это руководство для оператора. Проверьте и зафиксируйте Time Travel bookmark вручную через Wrangler CLI.",
      operatorCommands: {
        inspectBookmark: "wrangler d1 time-travel info <database-name>",
        restoreBookmark: "wrangler d1 time-travel restore <database-name> --bookmark=<BOOKMARK_ID>",
        exportSqlBackup: "wrangler d1 export <database-name> --remote --output=./backup.sql",
      },
      evidenceNote:
        "A real backup is confirmed only after recording the bookmark ID returned by `wrangler d1 time-travel info` or verifying the exported SQL artifact.",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
