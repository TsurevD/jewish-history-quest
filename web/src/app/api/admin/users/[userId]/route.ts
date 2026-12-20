import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getIndividualUserProfile } from "@/lib/users-intelligence-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  const auth = await requireAdminPermission(request, "users:view", {
    auditAction: "user_profile_read_denied",
    auditEntityType: "user",
    auditEntityId: userId,
  });
  if (!auth.ok) return auth.response;

  const profile = await getIndividualUserProfile(userId);
  if (!profile) {
    return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  }

  return NextResponse.json(profile);
}
