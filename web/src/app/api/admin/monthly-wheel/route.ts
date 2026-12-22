import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import { getMonthlyWheelWindow, setMonthlyWheelForceOpen } from "@/lib/monthly-wheel";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "admin:access", {
    auditAction: "monthly_wheel_read_denied",
    auditEntityType: "monthly_wheel",
    auditEntityId: "window",
  });
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getMonthlyWheelWindow());
}

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "admin:access", {
    requireSameOrigin: true,
    auditAction: "monthly_wheel_write_denied",
    auditEntityType: "monthly_wheel",
    auditEntityId: "force_open",
  });
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as { forceOpen?: boolean } | null;
  if (!body || typeof body.forceOpen !== "boolean") {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  await setMonthlyWheelForceOpen(body.forceOpen);
  await writeAuditLog({
    actor: auth.identity.user?.email ?? "admin",
    actorUserId: auth.identity.user?.id ?? null,
    action: body.forceOpen ? "monthly_wheel_force_open" : "monthly_wheel_force_close",
    entityType: "monthly_wheel",
    entityId: "force_open",
    summary: body.forceOpen
      ? "Открыт тестовый доступ к «Полю чудес месяца»"
      : "Тестовый доступ к «Полю чудес месяца» закрыт",
  });
  return NextResponse.json(await getMonthlyWheelWindow());
}
