import { NextResponse } from "next/server";
import { desc, like, or } from "drizzle-orm";
import { aiModels, contentAuditLogs, db, persons } from "@/db";
import {
  ADMIN_NAV_ITEMS,
  hasPermission,
  requireAdminPermission,
} from "@/lib/admin-rbac";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "admin:access", {
    auditAction: "admin_search_denied",
    auditEntityType: "admin_search",
    auditEntityId: "global",
  });
  if (!auth.ok) return auth.response;

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  const qLower = q.toLowerCase();

  const sections = ADMIN_NAV_ITEMS.filter(
    (item) =>
      hasPermission(auth.permissions, item.requiredPermission) &&
      (!qLower ||
        item.label.toLowerCase().includes(qLower) ||
        item.description.toLowerCase().includes(qLower) ||
        item.id.toLowerCase().includes(qLower))
  ).slice(0, 8);

  if (q.length < 2) {
    return NextResponse.json({
      query: q,
      sections,
      persons: [],
      auditLogs: [],
      models: [],
    });
  }

  const pattern = `%${q}%`;

  const matchedPersons = hasPermission(auth.permissions, "content:view")
    ? await db
        .select({
          id: persons.id,
          fullName: persons.fullName,
          era: persons.era,
          publicationStatus: persons.publicationStatus,
        })
        .from(persons)
        .where(or(like(persons.id, pattern), like(persons.fullName, pattern)))
        .limit(6)
        .all()
    : [];

  const matchedAudit = hasPermission(auth.permissions, "audit:view")
    ? await db
        .select({
          id: contentAuditLogs.id,
          actor: contentAuditLogs.actor,
          action: contentAuditLogs.action,
          entityType: contentAuditLogs.entityType,
          entityId: contentAuditLogs.entityId,
          createdAt: contentAuditLogs.createdAt,
        })
        .from(contentAuditLogs)
        .where(
          or(
            like(contentAuditLogs.summary, pattern),
            like(contentAuditLogs.entityId, pattern),
            like(contentAuditLogs.actor, pattern)
          )
        )
        .orderBy(desc(contentAuditLogs.createdAt))
        .limit(5)
        .all()
    : [];

  const matchedModels = hasPermission(auth.permissions, "ai_models:view")
    ? await db
        .select({
          modelId: aiModels.modelId,
          modelName: aiModels.modelName,
          evaluationStatus: aiModels.evaluationStatus,
        })
        .from(aiModels)
        .where(or(like(aiModels.modelId, pattern), like(aiModels.modelName, pattern)))
        .limit(5)
        .all()
    : [];

  return NextResponse.json({
    query: q,
    sections,
    persons: matchedPersons,
    auditLogs: matchedAudit,
    models: matchedModels,
  });
}
