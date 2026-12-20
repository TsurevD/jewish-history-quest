import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import {
  listModerationQueue,
  resolveContentReport,
  submitModerationReview,
  type ModerationDecision,
} from "@/lib/moderation-factcheck-service";

export const dynamic = "force-dynamic";

const ALLOWED_DECISIONS = new Set<ModerationDecision>([
  "approved",
  "revision_requested",
  "rejected",
  "commented",
  "error_flagged",
  "post_pub_correction",
]);

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "moderation:review", {
    auditAction: "moderation_read_denied",
    auditEntityType: "moderation",
    auditEntityId: "queue",
  });
  if (!auth.ok) return auth.response;

  const data = await listModerationQueue();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "moderation:review", {
    requireSameOrigin: true,
    auditAction: "moderation_write_denied",
    auditEntityType: "moderation",
    auditEntityId: "action",
  });
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const actorUserId = auth.identity.user.id;
  const actorName = auth.identity.user.username || auth.identity.user.email;

  try {
    if (body.kind === "resolve_report") {
      const st = body.status;
      if (st !== "triaged" && st !== "resolved" && st !== "dismissed") {
        return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
      }
      const res = await resolveContentReport({
        reportId: typeof body.reportId === "string" ? body.reportId : "",
        status: st,
        resolutionNote: typeof body.resolutionNote === "string" ? body.resolutionNote : undefined,
        actorUserId,
        actorName,
      });
      return NextResponse.json(res);
    }

    const decisionRaw = typeof body.decision === "string" ? body.decision : "";
    if (!ALLOWED_DECISIONS.has(decisionRaw as ModerationDecision)) {
      return NextResponse.json({ error: "INVALID_DECISION" }, { status: 400 });
    }
    const res = await submitModerationReview({
      entityType: typeof body.entityType === "string" ? body.entityType : "",
      entityId: typeof body.entityId === "string" ? body.entityId : "",
      decision: decisionRaw as ModerationDecision,
      comment: typeof body.comment === "string" ? body.comment : undefined,
      reviewDurationMs:
        typeof body.reviewDurationMs === "number" ? body.reviewDurationMs : undefined,
      errorsDetectedCount:
        typeof body.errorsDetectedCount === "number" ? body.errorsDetectedCount : 0,
      isPostPublication: Boolean(body.isPostPublication),
      reviewerUserId: actorUserId,
      reviewerName: actorName,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "MODERATION_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
