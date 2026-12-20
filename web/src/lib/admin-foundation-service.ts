import crypto from "node:crypto";
import { and, desc, eq, gte, like, lte, or, sql } from "drizzle-orm";
import { adminUserRoles, contentAuditLogs, db, users } from "@/db";
import {
  ADMIN_PERMISSION_DEFINITIONS,
  ADMIN_ROLE_DEFINITIONS,
  DEFAULT_ROLE_PERMISSIONS,
  ensureAdminRbacSeeded,
  isAdminCapableRole,
  isKnownRoleSlug,
  writeAuditLog,
  type AdminRoleSlug,
} from "@/lib/admin-rbac";

export interface TeamUserSummary {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: string;
  extraRoles: string[];
  effectiveRoles: string[];
  status: string;
  preferredLocale: string;
  lastActiveAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function getTeamOverviewData(): Promise<{
  users: TeamUserSummary[];
  roles: typeof ADMIN_ROLE_DEFINITIONS;
  permissions: typeof ADMIN_PERMISSION_DEFINITIONS;
  rolePermissions: typeof DEFAULT_ROLE_PERMISSIONS;
}> {
  await ensureAdminRbacSeeded();

  const userRows = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      status: users.status,
      preferredLocale: users.preferredLocale,
      lastActiveAt: users.lastActiveAt,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .all();

  const extraByUser = new Map<string, string[]>();
  try {
    const extraRows = await db
      .select({
        userId: adminUserRoles.userId,
        roleSlug: adminUserRoles.roleSlug,
      })
      .from(adminUserRoles)
      .all();
    for (const row of extraRows) {
      const list = extraByUser.get(row.userId) ?? [];
      list.push(row.roleSlug);
      extraByUser.set(row.userId, list);
    }
  } catch {
    // Graceful fallback if additive table not yet migrated.
  }

  return {
    users: userRows.map((u) => {
      const extraRoles = extraByUser.get(u.id) ?? [];
      const effectiveRoles = [...new Set([u.role, ...extraRoles])];
      return {
        ...u,
        status: u.status || "active",
        extraRoles,
        effectiveRoles,
      };
    }),
    roles: ADMIN_ROLE_DEFINITIONS,
    permissions: ADMIN_PERMISSION_DEFINITIONS,
    rolePermissions: DEFAULT_ROLE_PERMISSIONS,
  };
}

export async function updateTeamMemberAccess(params: {
  actorId: string;
  actorEmail: string;
  targetUserId: string;
  primaryRole?: AdminRoleSlug;
  extraRoles?: AdminRoleSlug[];
  status?: "active" | "suspended";
  reason?: string;
}): Promise<{ ok: true; user: TeamUserSummary } | { ok: false; status: number; error: string }> {
  await ensureAdminRbacSeeded();

  const target = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      status: users.status,
      preferredLocale: users.preferredLocale,
      lastActiveAt: users.lastActiveAt,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.id, params.targetUserId))
    .get();

  if (!target) {
    return { ok: false, status: 404, error: "Пользователь не найден" };
  }

  if (params.primaryRole && !isKnownRoleSlug(params.primaryRole)) {
    return { ok: false, status: 400, error: "Неизвестная основная роль" };
  }
  if (params.extraRoles) {
    for (const r of params.extraRoles) {
      if (!isKnownRoleSlug(r)) {
        return { ok: false, status: 400, error: `Неизвестная дополнительная роль: ${r}` };
      }
    }
  }

  const nextPrimaryRole = params.primaryRole ?? target.role;
  const nextStatus = params.status ?? (target.status || "active");
  const currentExtraRows = await db
    .select({ roleSlug: adminUserRoles.roleSlug })
    .from(adminUserRoles)
    .where(eq(adminUserRoles.userId, target.id))
    .all();
  const prevExtraRoles = currentExtraRows.map((r) => r.roleSlug);
  const nextExtraRoles = params.extraRoles
    ? [...new Set(params.extraRoles.filter((r) => r !== nextPrimaryRole))]
    : prevExtraRoles.filter((r) => r !== nextPrimaryRole);

  // Prevent self-suspension or self-removal of admin rights
  const prevEffective = new Set([target.role, ...prevExtraRoles]);
  const nextEffective = new Set([nextPrimaryRole, ...nextExtraRoles]);
  const wasAdmin = [...prevEffective].some(isAdminCapableRole);
  const willBeAdmin = [...nextEffective].some(isAdminCapableRole);

  if (params.actorId === target.id && nextStatus === "suspended") {
    return { ok: false, status: 409, error: "Нельзя заблокировать собственный аккаунт" };
  }
  if (params.actorId === target.id && wasAdmin && !willBeAdmin) {
    return {
      ok: false,
      status: 409,
      error: "Нельзя снять права администратора с собственного аккаунта",
    };
  }

  // Prevent removing or suspending the last active admin / super_admin
  if (wasAdmin && (target.status !== "suspended") && (!willBeAdmin || nextStatus === "suspended")) {
    const allUsers = await db
      .select({ id: users.id, role: users.role, status: users.status })
      .from(users)
      .all();
    const allExtra = await db
      .select({ userId: adminUserRoles.userId, roleSlug: adminUserRoles.roleSlug })
      .from(adminUserRoles)
      .all();

    const adminUsers = new Set<string>();
    for (const u of allUsers) {
      if ((u.status || "active") === "active" && isAdminCapableRole(u.role)) {
        adminUsers.add(u.id);
      }
    }
    for (const e of allExtra) {
      if (!isAdminCapableRole(e.roleSlug)) continue;
      const u = allUsers.find((row) => row.id === e.userId);
      if (u && (u.status || "active") === "active") adminUsers.add(e.userId);
    }

    if (adminUsers.size <= 1 && adminUsers.has(target.id)) {
      return {
        ok: false,
        status: 409,
        error: "Невозможно лишить прав или заблокировать единственного активного администратора",
      };
    }
  }

  const now = new Date().toISOString();
  await db
    .update(users)
    .set({
      role: nextPrimaryRole,
      status: nextStatus,
      updatedAt: now,
    })
    .where(eq(users.id, target.id))
    .run();

  if (params.extraRoles !== undefined) {
    await db.delete(adminUserRoles).where(eq(adminUserRoles.userId, target.id)).run();
    for (const rSlug of nextExtraRoles) {
      await db
        .insert(adminUserRoles)
        .values({
          id: crypto.randomUUID(),
          userId: target.id,
          roleSlug: rSlug,
          assignedBy: params.actorEmail,
          createdAt: now,
        })
        .run();
    }
  }

  await writeAuditLog({
    actor: params.actorEmail,
    actorUserId: params.actorId,
    action: nextStatus !== (target.status || "active") ? "user_status_change" : "role_change",
    entityType: "user",
    entityId: target.id,
    summary: `Updated access for ${target.username}: role ${target.role} → ${nextPrimaryRole}, status ${target.status || "active"} → ${nextStatus}${params.reason ? ` (${params.reason})` : ""}`,
    before: {
      role: target.role,
      extraRoles: prevExtraRoles,
      status: target.status || "active",
    },
    after: {
      role: nextPrimaryRole,
      extraRoles: nextExtraRoles,
      status: nextStatus,
    },
    metadata: params.reason ? { reason: params.reason } : {},
    createdAt: now,
  });

  return {
    ok: true,
    user: {
      ...target,
      role: nextPrimaryRole,
      status: nextStatus,
      extraRoles: nextExtraRoles,
      effectiveRoles: [...new Set([nextPrimaryRole, ...nextExtraRoles])],
      updatedAt: now,
    },
  };
}

export interface AuditFilterParams {
  action?: string;
  entityType?: string;
  actor?: string;
  q?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export async function queryAuditLogs(filters: AuditFilterParams = {}) {
  const limit = Math.max(1, Math.min(200, filters.limit ?? 50));
  const offset = Math.max(0, filters.offset ?? 0);
  const conds = [];

  if (filters.action?.trim()) conds.push(eq(contentAuditLogs.action, filters.action.trim()));
  if (filters.entityType?.trim()) {
    conds.push(eq(contentAuditLogs.entityType, filters.entityType.trim()));
  }
  if (filters.actor?.trim()) {
    conds.push(like(contentAuditLogs.actor, `%${filters.actor.trim()}%`));
  }
  if (filters.from?.trim()) conds.push(gte(contentAuditLogs.createdAt, filters.from.trim()));
  if (filters.to?.trim()) conds.push(lte(contentAuditLogs.createdAt, filters.to.trim()));
  if (filters.q?.trim()) {
    const pattern = `%${filters.q.trim()}%`;
    conds.push(
      or(
        like(contentAuditLogs.summary, pattern),
        like(contentAuditLogs.entityId, pattern),
        like(contentAuditLogs.actor, pattern)
      )
    );
  }

  const whereClause = conds.length > 0 ? and(...conds) : undefined;

  const [{ count: total }] = whereClause
    ? await db
        .select({ count: sql<number>`count(*)` })
        .from(contentAuditLogs)
        .where(whereClause)
        .all()
    : await db.select({ count: sql<number>`count(*)` }).from(contentAuditLogs).all();

  const items = whereClause
    ? await db
        .select()
        .from(contentAuditLogs)
        .where(whereClause)
        .orderBy(desc(contentAuditLogs.createdAt))
        .limit(limit)
        .offset(offset)
        .all()
    : await db
        .select()
        .from(contentAuditLogs)
        .orderBy(desc(contentAuditLogs.createdAt))
        .limit(limit)
        .offset(offset)
        .all();

  const actionFacets = await db
    .select({ action: contentAuditLogs.action, count: sql<number>`count(*)` })
    .from(contentAuditLogs)
    .groupBy(contentAuditLogs.action)
    .all();

  const entityFacets = await db
    .select({ entityType: contentAuditLogs.entityType, count: sql<number>`count(*)` })
    .from(contentAuditLogs)
    .groupBy(contentAuditLogs.entityType)
    .all();

  return {
    total,
    limit,
    offset,
    items,
    facets: {
      actions: actionFacets,
      entityTypes: entityFacets,
    },
  };
}
