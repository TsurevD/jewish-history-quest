import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import {
  createNotificationDraft,
  listNotificationDrafts,
  updateNotificationDraftStatus,
} from "@/lib/admin-subscriptions-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "notifications:manage", {
    auditAction: "notifications_read_denied",
    auditEntityType: "notification_draft",
    auditEntityId: "list",
  });
  if (!auth.ok) return auth.response;

  const data = await listNotificationDrafts();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "notifications:manage", {
    requireSameOrigin: true,
    auditAction: "notifications_write_denied",
    auditEntityType: "notification_draft",
    auditEntityId: "draft",
  });
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });

  const actorUserId = auth.identity.user.id;
  const actorName = auth.identity.user.username || auth.identity.user.email;

  try {
    if (body.action === "update_status") {
      const st = body.status;
      if (
        st !== "draft" &&
        st !== "awaiting_approval" &&
        st !== "approved_manual_only" &&
        st !== "cancelled"
      ) {
        return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
      }
      const res = await updateNotificationDraftStatus({
        id: typeof body.id === "string" ? body.id : "",
        status: st,
        actorUserId,
        actorName,
      });
      return NextResponse.json(res);
    }

    const res = await createNotificationDraft({
      title: typeof body.title === "string" ? body.title : "",
      body: typeof body.body === "string" ? body.body : "",
      campaignType: typeof body.campaignType === "string" ? body.campaignType : "daily_challenge",
      channel: typeof body.channel === "string" ? body.channel : "in_app",
      targetSegment: typeof body.targetSegment === "string" ? body.targetSegment : undefined,
      targetFormat: typeof body.targetFormat === "string" ? body.targetFormat : undefined,
      targetLanguage: typeof body.targetLanguage === "string" ? body.targetLanguage : undefined,
      targetKnowledgeLevel:
        typeof body.targetKnowledgeLevel === "string" ? body.targetKnowledgeLevel : undefined,
      targetInterest: typeof body.targetInterest === "string" ? body.targetInterest : undefined,
      actorUserId,
      actorName,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "NOTIFICATION_ERROR";
    return NextResponse.json({ error: code }, { status: 400 });
  }
}
