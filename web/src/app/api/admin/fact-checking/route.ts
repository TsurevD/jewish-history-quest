import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import {
  addHistoricalSource,
  listFactCheckQueue,
  verifyHistoricalSource,
  type SourceType,
} from "@/lib/moderation-factcheck-service";

export const dynamic = "force-dynamic";

const ALLOWED_SOURCE_TYPES = new Set<SourceType>([
  "archive",
  "encyclopedia",
  "primary_source",
  "academic",
  "museum",
  "oral_history",
  "web",
]);

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "factcheck:verify", {
    auditAction: "factcheck_read_denied",
    auditEntityType: "fact_checking",
    auditEntityId: "queue",
  });
  if (!auth.ok) return auth.response;

  const data = await listFactCheckQueue();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "factcheck:verify", {
    requireSameOrigin: true,
    auditAction: "factcheck_write_denied",
    auditEntityType: "fact_checking",
    auditEntityId: "action",
  });
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const actorUserId = auth.identity.user.id;
  const actorName = auth.identity.user.username || auth.identity.user.email;

  try {
    if (body.kind === "verify_source") {
      const dec = body.decision;
      if (dec !== "verified" && dec !== "disputed" && dec !== "rejected") {
        return NextResponse.json({ error: "INVALID_DECISION" }, { status: 400 });
      }
      const res = await verifyHistoricalSource({
        sourceId: typeof body.sourceId === "string" ? body.sourceId : "",
        decision: dec,
        notes: typeof body.notes === "string" ? body.notes : undefined,
        promotePersonVerification: Boolean(body.promotePersonVerification),
        actorUserId,
        actorName,
      });
      return NextResponse.json(res);
    }

    const stRaw = typeof body.sourceType === "string" ? body.sourceType : "archive";
    const sourceType: SourceType = ALLOWED_SOURCE_TYPES.has(stRaw as SourceType)
      ? (stRaw as SourceType)
      : "archive";
    const res = await addHistoricalSource({
      entityType: typeof body.entityType === "string" ? body.entityType : "person",
      entityId: typeof body.entityId === "string" ? body.entityId : "",
      sourceType,
      citation: typeof body.citation === "string" ? body.citation : "",
      url: typeof body.url === "string" ? body.url : undefined,
      aiConfidenceNote:
        typeof body.aiConfidenceNote === "string" ? body.aiConfidenceNote : undefined,
      notes: typeof body.notes === "string" ? body.notes : undefined,
      actorUserId,
      actorName,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "FACTCHECK_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
