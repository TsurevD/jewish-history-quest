// ============================================================================
// JHQ ADMIN COMMAND CENTER — GRANULAR RBAC, CSRF, COOKIES & ENHANCED AUDIT
// Strictly additive & backwards-compatible with existing `users.role` values
// (`admin` aliases `super_admin`; `editor` maps to Content Editor — NO publish).
// ============================================================================

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUserRoles,
  contentAuditLogs,
  db,
} from "@/db";
import { getRequestIdentity, type RequestIdentity } from "@/lib/identity";

export type AdminRoleSlug =
  | "super_admin"
  | "admin"
  | "content_admin"
  | "fact_checker"
  | "moderator"
  | "editor"
  | "host"
  | "player";

export type AdminPermissionSlug =
  | "admin:access"
  | "dashboard:view"
  | "users:view"
  | "users:manage"
  | "intelligence:view"
  | "games:analytics"
  | "content:view"
  | "content:edit"
  | "content:publish"
  | "content:rollback"
  | "content:import"
  | "crossword:edit"
  | "crossword:generate"
  | "game_factory:read"
  | "game_factory:generate"
  | "game_factory:review"
  | "game_factory:publish"
  | "moderation:review"
  | "factcheck:verify"
  | "daily:manage"
  | "team:manage"
  | "notifications:manage"
  | "reports:export"
  | "system:health"
  | "system:backup"
  | "audit:view"
  | "ai_models:view"
  | "ai_models:manage"
  | "ai_models:providers"
  | "settings:manage";

export interface RoleDefinition {
  slug: AdminRoleSlug;
  displayName: string;
  description: string;
  assignable: boolean;
  isLegacyAlias?: boolean;
}

export interface PermissionDefinition {
  slug: AdminPermissionSlug;
  module: string;
  description: string;
}

export const ADMIN_ROLE_DEFINITIONS: readonly RoleDefinition[] = [
  {
    slug: "super_admin",
    displayName: "Суперадминистратор",
    description: "Полный доступ к платформе, команде, настройкам, публикации и бэкапам.",
    assignable: true,
  },
  {
    slug: "admin",
    displayName: "Администратор (legacy)",
    description: "Полный доступ (совместимость с существующими аккаунтами admin).",
    assignable: true,
    isLegacyAlias: true,
  },
  {
    slug: "content_admin",
    displayName: "Контент-администратор",
    description: "Управление библиотекой контента, модерацией, публикацией и откатами.",
    assignable: true,
  },
  {
    slug: "fact_checker",
    displayName: "Исторический фактчекер",
    description: "Проверка исторических фактов, источников и верификация записей.",
    assignable: true,
  },
  {
    slug: "moderator",
    displayName: "Модератор",
    description: "Проверка черновиков, комментарии, запросы правок и жалобы.",
    assignable: true,
  },
  {
    slug: "editor",
    displayName: "Редактор контента",
    description: "Создание и редактирование игр, кроссвордов и кандидатов без права публикации.",
    assignable: true,
  },
  {
    slug: "host",
    displayName: "Ведущий Quiz Night",
    description: "Проведение живых комнат Quiz Night без доступа к админ-панели.",
    assignable: true,
  },
  {
    slug: "player",
    displayName: "Участник",
    description: "Стандартный аккаунт игрока без административных прав.",
    assignable: true,
  },
] as const;

export const ADMIN_PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  { slug: "admin:access", module: "core", description: "Вход в раздел /admin" },
  { slug: "dashboard:view", module: "dashboard", description: "Просмотр Executive Dashboard" },
  { slug: "users:view", module: "users", description: "Просмотр списка и профилей пользователей" },
  { slug: "users:manage", module: "users", description: "Блокировка/активация аккаунтов пользователей" },
  { slug: "intelligence:view", module: "intelligence", description: "Аналитика знаний, эпох и сегментов" },
  { slug: "games:analytics", module: "games", description: "Аналитика игровых форматов и сессий" },
  { slug: "content:view", module: "content", description: "Просмотр библиотеки контента и визуалов" },
  { slug: "content:edit", module: "content", description: "Изменение статусов draft/reviewed/archived" },
  { slug: "content:publish", module: "content", description: "Публикация досье, партий и визуалов" },
  { slug: "content:rollback", module: "content", description: "Откат опубликованных версий" },
  { slug: "content:import", module: "content", description: "Импорт датасетов из репозитория" },
  { slug: "crossword:edit", module: "crossword", description: "Редактирование кроссвордов в Studio" },
  { slug: "crossword:generate", module: "crossword", description: "Генерация кроссвордов (CSP / AI)" },
  { slug: "game_factory:read", module: "game_factory", description: "Просмотр запусков и кандидатов Game Factory" },
  { slug: "game_factory:generate", module: "game_factory", description: "Запуск генераторов Game Factory" },
  { slug: "game_factory:review", module: "game_factory", description: "Валидация и ревью кандидатов Game Factory" },
  { slug: "game_factory:publish", module: "game_factory", description: "Публикация и откат Game Factory" },
  { slug: "moderation:review", module: "moderation", description: "Очереди модерации и замечания" },
  { slug: "factcheck:verify", module: "factcheck", description: "Подтверждение фактов и первоисточников" },
  { slug: "daily:manage", module: "daily", description: "Настройка ежедневных челленджей" },
  { slug: "team:manage", module: "team", description: "Управление командой и ролями" },
  { slug: "notifications:manage", module: "notifications", description: "Подготовка кампаний и уведомлений" },
  { slug: "reports:export", module: "reports", description: "Экспорт аналитических отчётов" },
  { slug: "system:health", module: "system", description: "Мониторинг состояния системы" },
  { slug: "system:backup", module: "system", description: "Операции резервного копирования" },
  { slug: "audit:view", module: "audit", description: "Просмотр журнала аудита" },
  { slug: "ai_models:view", module: "ai_models", description: "Просмотр реестра AI Model Lab" },
  { slug: "ai_models:manage", module: "ai_models", description: "Маршруты, HF-поиск и тесты промптов" },
  { slug: "ai_models:providers", module: "ai_models", description: "Управление провайдерами и лимитами оплаты" },
  { slug: "settings:manage", module: "settings", description: "Системные настройки платформы" },
] as const;

const ALL_PERMISSIONS: AdminPermissionSlug[] = ADMIN_PERMISSION_DEFINITIONS.map((p) => p.slug);

export const DEFAULT_ROLE_PERMISSIONS: Readonly<Record<AdminRoleSlug, readonly AdminPermissionSlug[]>> = {
  super_admin: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  content_admin: [
    "admin:access",
    "dashboard:view",
    "users:view",
    "intelligence:view",
    "games:analytics",
    "content:view",
    "content:edit",
    "content:publish",
    "content:rollback",
    "crossword:edit",
    "crossword:generate",
    "game_factory:read",
    "game_factory:generate",
    "game_factory:review",
    "game_factory:publish",
    "moderation:review",
    "factcheck:verify",
    "daily:manage",
    "reports:export",
    "audit:view",
    "ai_models:view",
  ],
  fact_checker: [
    "admin:access",
    "dashboard:view",
    "content:view",
    "moderation:review",
    "factcheck:verify",
    "audit:view",
  ],
  moderator: [
    "admin:access",
    "dashboard:view",
    "content:view",
    "moderation:review",
    "audit:view",
  ],
  // Explicitly NO content:publish, NO game_factory:publish, NO team:manage, NO ai_models:providers
  editor: [
    "admin:access",
    "dashboard:view",
    "games:analytics",
    "content:view",
    "content:edit",
    "crossword:edit",
    "crossword:generate",
    "game_factory:read",
    "game_factory:generate",
    "game_factory:review",
    "reports:export",
    "ai_models:view",
    "ai_models:manage",
    "audit:view",
  ],
  host: [],
  player: [],
};

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
  group: "overview" | "audience" | "content" | "operations" | "system";
  requiredPermission: AdminPermissionSlug;
  status: "live" | "planned";
  plannedPr?: string;
  description: string;
}

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    id: "dashboard",
    label: "Обзор",
    href: "/admin",
    group: "overview",
    requiredPermission: "admin:access",
    status: "live",
    description: "Текущая панель контента, визуалов и базовых метрик (Executive KPI — PR 2).",
  },
  {
    id: "users",
    label: "Пользователи",
    href: "/admin/users",
    group: "audience",
    requiredPermission: "users:view",
    status: "live",
    description: "Реестр участников, фильтры, статусы и карточки профилей.",
  },
  {
    id: "intelligence",
    label: "Аналитика знаний",
    href: "/admin/intelligence",
    group: "audience",
    requiredPermission: "intelligence:view",
    status: "live",
    description: "Уровни знаний, тепловая карта 6 эпох, 8 категорий и когорты удержания.",
  },
  {
    id: "games",
    label: "Аналитика игр",
    href: "/admin/games",
    group: "audience",
    requiredPermission: "games:analytics",
    status: "live",
    description: "Сравнение форматов, доходимость, точность, отвалы и повторы.",
  },
  {
    id: "content",
    label: "Библиотека контента",
    href: "/admin/content",
    group: "content",
    requiredPermission: "content:view",
    status: "live",
    description: "Сверка D1/JSON/витрины, дубликаты и калькулятор ёмкости контента.",
  },
  {
    id: "crossword-studio",
    label: "Crossword Studio",
    href: "/admin/crossword-studio",
    group: "content",
    requiredPermission: "crossword:edit",
    status: "live",
    description: "Редактор сеток, CSP/AI генерация, 10 автопроверок и превью.",
  },
  {
    id: "game-factory",
    label: "Game Factory",
    href: "/admin/game-factory",
    group: "content",
    requiredPermission: "game_factory:read",
    status: "live",
    description: "Запуски генераторов, валидация кандидатов, публикация и откат.",
  },
  {
    id: "ai-models",
    label: "AI Model Lab",
    href: "/admin/models",
    group: "content",
    requiredPermission: "ai_models:view",
    status: "live",
    description: "Реестр моделей Hugging Face / Kaggle и маршруты 5 AI-агентов.",
  },
  {
    id: "moderation",
    label: "Модерация",
    href: "/admin/moderation",
    group: "operations",
    requiredPermission: "moderation:review",
    status: "live",
    description: "Очередь проверки правок, жалобы пользователей и метрики команды.",
  },
  {
    id: "fact-checking",
    label: "Фактчекинг",
    href: "/admin/fact-checking",
    group: "operations",
    requiredPermission: "factcheck:verify",
    status: "live",
    description: "Исторические первоисточники и верификация отдельно от AI-оценки.",
  },
  {
    id: "daily-challenge",
    label: "Мой дневной квиз",
    href: "/admin/daily-challenge",
    group: "operations",
    requiredPermission: "daily:manage",
    status: "live",
    description: "PR 8A (подписки пользователей), PR 8B (Personal Game Director), PR 8C (управление и аналитика).",
  },
  {
    id: "team",
    label: "Команда и роли",
    href: "/admin/team",
    group: "operations",
    requiredPermission: "team:manage",
    status: "live",
    description: "Назначение ролей, матрица гранулярных прав и статусы аккаунтов.",
  },
  {
    id: "notifications",
    label: "Кампании и уведомления",
    href: "/admin/notifications",
    group: "operations",
    requiredPermission: "notifications:manage",
    status: "live",
    description: "Черновики рассылок и уведомлений с учётом согласия пользователей.",
  },
  {
    id: "offer-requests",
    label: "Заявки Pro и Квиз-найт",
    href: "/admin/offer-requests",
    group: "system",
    requiredPermission: "reports:export",
    status: "live",
    description: "Заявки на Pro и Квиз-найт: имя, контакт, организация и выгрузка CSV.",
  },
  {
    id: "reports",
    label: "Отчёты и экспорт",
    href: "/admin/reports",
    group: "system",
    requiredPermission: "reports:export",
    status: "live",
    description: "Выгрузки CSV/Excel и сохранённые конфигурации отчётов.",
  },
  {
    id: "system-health",
    label: "Состояние системы",
    href: "/admin/system-health",
    group: "system",
    requiredPermission: "system:health",
    status: "live",
    description: "Живой пинг БД, ошибки API/AI-задач и готовность Daily Challenge.",
  },
  {
    id: "audit",
    label: "Настройки и аудит",
    href: "/admin/audit",
    group: "system",
    requiredPermission: "audit:view",
    status: "live",
    description: "Журнал всех действий с фильтрами, before/after diff и политиками безопасности.",
  },
] as const;

export function isKnownRoleSlug(role: string): role is AdminRoleSlug {
  return ADMIN_ROLE_DEFINITIONS.some((r) => r.slug === role);
}

export function getDefaultPermissionsForRole(role: string): AdminPermissionSlug[] {
  if (!isKnownRoleSlug(role)) return [];
  return [...DEFAULT_ROLE_PERMISSIONS[role]];
}

export function isAdminCapableRole(role: string): boolean {
  return role === "super_admin" || role === "admin";
}

export async function ensureAdminRbacSeeded(): Promise<void> {
  const now = new Date().toISOString();
  try {
    for (const role of ADMIN_ROLE_DEFINITIONS) {
      await db
        .insert(adminRoles)
        .values({
          roleSlug: role.slug,
          displayName: role.displayName,
          description: role.description,
          isSystem: 1,
          createdAt: now,
        })
        .onConflictDoNothing()
        .run();
    }

    for (const perm of ADMIN_PERMISSION_DEFINITIONS) {
      await db
        .insert(adminPermissions)
        .values({
          permissionSlug: perm.slug,
          module: perm.module,
          description: perm.description,
        })
        .onConflictDoNothing()
        .run();
    }

    for (const [roleSlug, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      for (const permSlug of perms) {
        await db
          .insert(adminRolePermissions)
          .values({ roleSlug, permissionSlug: permSlug })
          .onConflictDoNothing()
          .run();
      }
    }
  } catch {
    // Gracefully allow built-in defaults if RBAC tables are not yet migrated.
  }
}

export interface ResolvedAccess {
  roles: string[];
  permissions: Set<AdminPermissionSlug>;
}

/**
 * Resolves effective roles + permissions for a user.
 * Merges `users.role` + any additive `admin_user_roles` rows + DB grants + built-in defaults.
 */
export async function resolveUserAccess(
  userId: string,
  primaryRole: string
): Promise<ResolvedAccess> {
  const rolesSet = new Set<string>([primaryRole]);
  const perms = new Set<AdminPermissionSlug>(getDefaultPermissionsForRole(primaryRole));

  try {
    const extraRoles = await db
      .select({ roleSlug: adminUserRoles.roleSlug })
      .from(adminUserRoles)
      .where(eq(adminUserRoles.userId, userId))
      .all();

    for (const row of extraRoles) {
      rolesSet.add(row.roleSlug);
      for (const p of getDefaultPermissionsForRole(row.roleSlug)) {
        perms.add(p);
      }
    }

    // Also include any DB-level role_permission grants (additive customization).
    const allRoleSlugs = [...rolesSet];
    for (const rSlug of allRoleSlugs) {
      const dbPerms = await db
        .select({ permissionSlug: adminRolePermissions.permissionSlug })
        .from(adminRolePermissions)
        .where(eq(adminRolePermissions.roleSlug, rSlug))
        .all();
      for (const dp of dbPerms) {
        perms.add(dp.permissionSlug as AdminPermissionSlug);
      }
    }
  } catch {
    // Fallback to static DEFAULT_ROLE_PERMISSIONS when additive tables are absent.
  }

  return { roles: [...rolesSet], permissions: perms };
}

export function hasPermission(
  permissions: ReadonlySet<AdminPermissionSlug>,
  required: AdminPermissionSlug
): boolean {
  return permissions.has(required);
}

export function hasAnyPermission(
  permissions: ReadonlySet<AdminPermissionSlug>,
  required: ReadonlyArray<AdminPermissionSlug>
): boolean {
  return required.some((p) => permissions.has(p));
}

// ============================================================================
// CSRF / SAME-ORIGIN & SECURE COOKIES
// ============================================================================
export function verifySameOriginRequest(
  req: Request
): { ok: true } | { ok: false; reason: string } {
  const secFetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return { ok: false, reason: "CROSS_SITE_REQUEST_FORBIDDEN" };
  }

  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  const hostHeader = req.headers.get("host")?.trim().toLowerCase();
  let urlHost = "";
  try {
    urlHost = new URL(req.url).host.toLowerCase();
  } catch {
    urlHost = "";
  }
  const allowedHosts = new Set([forwardedHost, hostHeader, urlHost].filter(Boolean) as string[]);

  const origin = req.headers.get("origin")?.trim();
  if (!origin) {
    // When Origin is omitted (e.g. non-CORS browser navigations / forms), still verify Referer host if supplied
    const referer = req.headers.get("referer")?.trim();
    if (referer) {
      let refererHost: string;
      try {
        refererHost = new URL(referer).host.toLowerCase();
      } catch {
        return { ok: false, reason: "INVALID_REFERER_HEADER" };
      }
      if (allowedHosts.size > 0 && !allowedHosts.has(refererHost)) {
        return { ok: false, reason: "REFERER_HOST_MISMATCH" };
      }
    }
    return { ok: true };
  }

  if (origin === "null") {
    return { ok: false, reason: "INVALID_ORIGIN_NULL" };
  }

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return { ok: false, reason: "INVALID_ORIGIN_HEADER" };
  }

  if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
    return { ok: false, reason: "ORIGIN_HOST_MISMATCH" };
  }

  return { ok: true };
}

/**
 * Enables `Secure` cookie attribute in production HTTPS while remaining usable
 * on plain-HTTP localhost development and smoke tests.
 */
export function shouldUseSecureCookie(req?: Request): boolean {
  if (req) {
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    if (proto === "https") return true;
    try {
      const u = new URL(req.url);
      if (u.protocol === "https:") return true;
      if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return false;
    } catch {
      // fall through
    }
  }
  return process.env.NODE_ENV === "production";
}

// ============================================================================
// ENHANCED AUDIT LOGGING (with automatic secret redaction)
// ============================================================================
const SECRET_KEY_RE = /(password|passwd|secret|token|apikey|api_key|authorization|cookie|hash)/i;

function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SECRET_KEY_RE.test(k) ? "[REDACTED]" : redactSensitive(v, depth + 1);
  }
  return out;
}

export async function writeAuditLog(params: {
  actor: string;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  createdAt?: string;
}): Promise<void> {
  const safeBefore =
    params.before === undefined ? null : JSON.stringify(redactSensitive(params.before));
  const safeAfter =
    params.after === undefined ? null : JSON.stringify(redactSensitive(params.after));
  const safeMeta = JSON.stringify(redactSensitive(params.metadata ?? {}));
  const now = params.createdAt ?? new Date().toISOString();

  await db
    .insert(contentAuditLogs)
    .values({
      id: crypto.randomUUID(),
      actor: params.actor,
      actorUserId: params.actorUserId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      beforeJson: safeBefore,
      afterJson: safeAfter,
      metadataJson: safeMeta,
      createdAt: now,
    })
    .run();
}

export async function recordDeniedAuditEvent(
  actor: string,
  action: string,
  entityType: string,
  entityId: string,
  reason: string,
  actorUserId?: string | null
): Promise<void> {
  try {
    await writeAuditLog({
      actor,
      actorUserId: actorUserId ?? null,
      action,
      entityType,
      entityId,
      summary: `Denied: ${reason}`,
      metadata: { denied: true, reason },
    });
  } catch {
    // Do not mask 403 responses if audit insert fails.
  }
}

// ============================================================================
// UNIFIED BACKEND PERMISSION GUARD
// ============================================================================
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface AdminGuardSuccess {
  ok: true;
  identity: RequestIdentity & { user: NonNullable<RequestIdentity["user"]> };
  roles: string[];
  permissions: Set<AdminPermissionSlug>;
}

export interface AdminGuardFailure {
  ok: false;
  response: NextResponse;
}

export async function requireAdminPermission(
  req: Request,
  requiredPermission: AdminPermissionSlug | ReadonlyArray<AdminPermissionSlug>,
  options?: {
    requireSameOrigin?: boolean;
    auditAction?: string;
    auditEntityType?: string;
    auditEntityId?: string;
    errorMessage?: string;
    identityOverride?: RequestIdentity;
  }
): Promise<AdminGuardSuccess | AdminGuardFailure> {
  const enforceOrigin = options?.requireSameOrigin ?? MUTATING_METHODS.has(req.method.toUpperCase());
  if (enforceOrigin) {
    const originCheck = verifySameOriginRequest(req);
    if (!originCheck.ok) {
      return {
        ok: false,
        response: NextResponse.json({ error: originCheck.reason }, { status: 403 }),
      };
    }
  }

  const identity = options?.identityOverride ?? (await getRequestIdentity());
  if (!identity.user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Требуется авторизация" }, { status: 403 }),
    };
  }

  if (identity.user.status === "suspended") {
    await recordDeniedAuditEvent(
      identity.user.email,
      options?.auditAction ?? "admin_suspended_denied",
      options?.auditEntityType ?? "admin_auth",
      options?.auditEntityId ?? req.url,
      "Account is suspended",
      identity.user.id
    );
    return {
      ok: false,
      response: NextResponse.json({ error: "Аккаунт заблокирован" }, { status: 403 }),
    };
  }

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  const reqList = Array.isArray(requiredPermission) ? requiredPermission : [requiredPermission];
  if (!hasAnyPermission(access.permissions, reqList)) {
    await recordDeniedAuditEvent(
      identity.user.email,
      options?.auditAction ?? "admin_rbac_denied",
      options?.auditEntityType ?? "admin_auth",
      options?.auditEntityId ?? req.url,
      `Roles [${access.roles.join(", ")}] missing [${reqList.join(" | ")}]`,
      identity.user.id
    );
    return {
      ok: false,
      response: NextResponse.json(
        { error: options?.errorMessage ?? "Недостаточно прав для выполнения операции" },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    identity: { ...identity, user: identity.user },
    roles: access.roles,
    permissions: access.permissions,
  };
}
