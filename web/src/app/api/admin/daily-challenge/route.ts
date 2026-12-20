import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import { getDailyChallengeAdminOverview } from "@/lib/admin-subscriptions-service";
import {
  addDailyChallengeExclusion,
  removeDailyChallengeExclusion,
} from "@/lib/personal-game-director";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "daily:manage", {
    auditAction: "daily_challenge_read_denied",
    auditEntityType: "daily_challenge",
    auditEntityId: "overview",
  });
  if (!auth.ok) return auth.response;

  const data = await getDailyChallengeAdminOverview();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "daily:manage", {
    requireSameOrigin: true,
    auditAction: "daily_challenge_write_denied",
    auditEntityType: "daily_challenge",
    auditEntityId: "exclusion",
  });
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });

  const entityType = body.entityType;
  const entityId = typeof body.entityId === "string" ? body.entityId.trim() : "";
  if (
    (entityType !== "person" && entityType !== "riddle" && entityType !== "game") ||
    !entityId
  ) {
    return NextResponse.json({ error: "INVALID_ENTITY" }, { status: 400 });
  }

  const actorUserId = auth.identity.user.id;
  const actorName = auth.identity.user.username || auth.identity.user.email;

  if (body.action === "remove_exclusion") {
    await removeDailyChallengeExclusion(entityType, entityId);
    await writeAuditLog({
      actor: actorName,
      actorUserId,
      action: "daily_challenge_exclusion_removed",
      entityType,
      entityId,
      summary: `Removed exclusion for ${entityType}:${entityId}`,
    });
    return NextResponse.json({ ok: true });
  }

  const res = await addDailyChallengeExclusion({
    entityType,
    entityId,
    reason: typeof body.reason === "string" ? body.reason : "Excluded by administrator",
    actorUserId,
  });
  await writeAuditLog({
    actor: actorName,
    actorUserId,
    action: "daily_challenge_exclusion_added",
    entityType,
    entityId,
    summary: `Excluded ${entityType}:${entityId} from daily challenges`,
  });
  return NextResponse.json(res, { status: 201 });
}
