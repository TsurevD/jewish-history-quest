import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import {
  deleteReportConfig,
  generateReportExport,
  listSavedReportConfigs,
  REPORT_TYPES,
  saveReportConfig,
  type ExportFormat,
  type ReportType,
} from "@/lib/reports-system-health-service";

export const dynamic = "force-dynamic";

const REPORT_TYPE_SET = new Set<string>(REPORT_TYPES);

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "reports:export", {
    auditAction: "reports_access_denied",
    auditEntityType: "reports",
    auditEntityId: "export",
  });
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const typeParam = url.searchParams.get("type");
  if (!typeParam) {
    const saved = await listSavedReportConfigs();
    return NextResponse.json({ reportTypes: REPORT_TYPES, savedConfigs: saved });
  }

  if (!REPORT_TYPE_SET.has(typeParam)) {
    return NextResponse.json({ error: "INVALID_REPORT_TYPE" }, { status: 400 });
  }

  const fmt: ExportFormat =
    url.searchParams.get("format") === "excel_csv" ? "excel_csv" : "csv";

  const exported = await generateReportExport(typeParam as ReportType, fmt);

  await writeAuditLog({
    actor: auth.identity.user.username || auth.identity.user.email,
    actorUserId: auth.identity.user.id,
    action: "report_exported",
    entityType: "report",
    entityId: typeParam,
    summary: `Exported ${typeParam} (${fmt}, ${exported.rowCount} rows)`,
  });

  return new NextResponse(exported.body, {
    status: 200,
    headers: {
      "Content-Type": exported.contentType,
      "Content-Disposition": `attachment; filename="${exported.filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "reports:export", {
    requireSameOrigin: true,
    auditAction: "reports_config_denied",
    auditEntityType: "report_config",
    auditEntityId: "save",
  });
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });

  if (body.action === "delete" && typeof body.id === "string") {
    await deleteReportConfig(body.id);
    await writeAuditLog({
      actor: auth.identity.user.username || auth.identity.user.email,
      actorUserId: auth.identity.user.id,
      action: "report_config_deleted",
      entityType: "report_config",
      entityId: body.id,
      summary: `Deleted saved report config ${body.id}`,
    });
    return NextResponse.json({ ok: true });
  }

  const rt = typeof body.reportType === "string" ? body.reportType : "";
  if (!REPORT_TYPE_SET.has(rt)) {
    return NextResponse.json({ error: "INVALID_REPORT_TYPE" }, { status: 400 });
  }

  const fmt: ExportFormat = body.exportFormat === "excel_csv" ? "excel_csv" : "csv";
  const saved = await saveReportConfig({
    name: typeof body.name === "string" ? body.name : `Report ${rt}`,
    reportType: rt as ReportType,
    exportFormat: fmt,
    actorUserId: auth.identity.user.id,
  });
  return NextResponse.json(saved, { status: 201 });
}
