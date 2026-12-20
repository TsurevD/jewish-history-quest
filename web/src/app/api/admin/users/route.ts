import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getUsersDirectory } from "@/lib/users-intelligence-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "users:view", {
    auditAction: "users_directory_read_denied",
    auditEntityType: "users",
    auditEntityId: "directory",
  });
  if (!auth.ok) return auth.response;

  const sp = new URL(request.url).searchParams;
  const limitRaw = Number(sp.get("limit") ?? "50");
  const offsetRaw = Number(sp.get("offset") ?? "0");

  const data = await getUsersDirectory({
    q: sp.get("q") ?? undefined,
    status: sp.get("status") ?? undefined,
    segment: sp.get("segment") ?? undefined,
    knowledgeLevel: sp.get("knowledgeLevel") ?? undefined,
    format: sp.get("format") ?? undefined,
    epoch: sp.get("epoch") ?? undefined,
    locale: sp.get("locale") ?? undefined,
    regFrom: sp.get("regFrom") ?? undefined,
    regTo: sp.get("regTo") ?? undefined,
    limit: Number.isFinite(limitRaw) ? limitRaw : 50,
    offset: Number.isFinite(offsetRaw) ? offsetRaw : 0,
  });

  return NextResponse.json(data);
}
