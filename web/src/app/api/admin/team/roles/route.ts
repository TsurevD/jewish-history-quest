import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission, type AdminRoleSlug } from "@/lib/admin-rbac";
import { updateTeamMemberAccess } from "@/lib/admin-foundation-service";

const roleEnum = z.enum([
  "super_admin",
  "admin",
  "content_admin",
  "fact_checker",
  "moderator",
  "editor",
  "host",
  "player",
]);

const patchSchema = z.object({
  userId: z.string().min(4).max(100),
  primaryRole: roleEnum.optional(),
  extraRoles: z.array(roleEnum).max(8).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  reason: z.string().max(240).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireAdminPermission(request, "team:manage", {
    requireSameOrigin: true,
    auditAction: "team_role_change_denied",
    auditEntityType: "team",
    auditEntityId: "roles",
    errorMessage: "Управление ролями и статусами аккаунтов доступно только суперадминистратору",
  });
  if (!auth.ok) return auth.response;

  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Некорректные параметры назначения роли", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const result = await updateTeamMemberAccess({
    actorId: auth.identity.user.id,
    actorEmail: auth.identity.user.email,
    targetUserId: parsed.data.userId,
    primaryRole: parsed.data.primaryRole as AdminRoleSlug | undefined,
    extraRoles: parsed.data.extraRoles as AdminRoleSlug[] | undefined,
    status: parsed.data.status,
    reason: parsed.data.reason?.trim() || undefined,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ ok: true, user: result.user });
}
