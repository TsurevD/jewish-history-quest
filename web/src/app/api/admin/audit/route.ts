import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { queryAuditLogs } from "@/lib/admin-foundation-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "audit:view", {
    auditAction: "audit_read_denied",
    auditEntityType: "audit_log",
    auditEntityId: "query",
  });
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const limitRaw = Number(sp.get("limit") ?? "50");
  const offsetRaw = Number(sp.get("offset") ?? "0");

  const data = await queryAuditLogs({
    action: sp.get("action") ?? undefined,
    entityType: sp.get("entityType") ?? undefined,
    actor: sp.get("actor") ?? undefined,
    q: sp.get("q") ?? undefined,
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    limit: Number.isFinite(limitRaw) ? limitRaw : 50,
    offset: Number.isFinite(offsetRaw) ? offsetRaw : 0,
  });

  return NextResponse.json(data);
}
