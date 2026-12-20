// ============================================================================
// JHQ GAME FACTORY — ADMIN RBAC & CSRF / ORIGIN GUARD (PR 1B / WP4)
// Extended in Admin Foundation PR 1 to delegate CSRF/audit to admin-rbac.ts
// and recognize `super_admin` / `content_admin` alongside legacy `admin`/`editor`.
// ============================================================================

import { NextResponse } from "next/server";
import {
  recordDeniedAuditEvent as recordAdminDeniedAuditEvent,
  resolveUserAccess,
  verifySameOriginRequest,
} from "@/lib/admin-rbac";
import { getRequestIdentity, type RequestIdentity } from "@/lib/identity";

export { verifySameOriginRequest };

export type GameFactoryAllowedRole =
  | "admin"
  | "editor"
  | "super_admin"
  | "content_admin";

export interface AuthGuardSuccess {
  ok: true;
  identity: RequestIdentity & { user: NonNullable<RequestIdentity["user"]> };
}

export interface AuthGuardFailure {
  ok: false;
  response: NextResponse;
}

export async function recordDeniedAuditEvent(
  actor: string,
  action: string,
  entityId: string,
  reason: string
): Promise<void> {
  return recordAdminDeniedAuditEvent(actor, action, "game_factory_auth", entityId, reason);
}

export async function requireGameFactoryRole(
  req: Request,
  allowedRoles: ReadonlyArray<GameFactoryAllowedRole>,
  options?: {
    requireSameOrigin?: boolean;
    auditEntityId?: string;
    auditAction?: string;
    identityOverride?: RequestIdentity;
  }
): Promise<AuthGuardSuccess | AuthGuardFailure> {
  if (options?.requireSameOrigin) {
    const originCheck = verifySameOriginRequest(req);
    if (!originCheck.ok) {
      return {
        ok: false,
        response: NextResponse.json({ error: originCheck.reason }, { status: 403 }),
      };
    }
  }

  const identity = options?.identityOverride ?? (await getRequestIdentity());
  if (!identity.user || identity.user.status === "suspended") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Требуется авторизация" },
        { status: 403 }
      ),
    };
  }

  const expandedAllowed = new Set<string>(allowedRoles);
  // Preserve D3: `super_admin` and `content_admin` carry admin-level GF publish rights
  if (expandedAllowed.has("admin")) {
    expandedAllowed.add("super_admin");
    expandedAllowed.add("content_admin");
  }

  const access = await resolveUserAccess(identity.user.id, identity.user.role);
  const roleMatches = access.roles.some((r) => expandedAllowed.has(r));

  if (!roleMatches) {
    await recordDeniedAuditEvent(
      identity.user.email,
      options?.auditAction ?? "gf_rbac_denied",
      options?.auditEntityId ?? req.url,
      `Role '${identity.user.role}' cannot execute action requiring [${allowedRoles.join(", ")}]`
    );
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: allowedRoles.includes("editor")
            ? "Требуются права редактора или администратора"
            : "Требуются права администратора",
        },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    identity: { ...identity, user: identity.user },
  };
}
