import { NextResponse } from "next/server";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import { listOfferRequests, offerRequestsToCsv, offerRequestsTableReady } from "@/lib/offer-requests";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminPermission(request, "reports:export", {
    auditAction: "offer_requests_access_denied",
    auditEntityType: "offer_requests",
    auditEntityId: "list",
  });
  if (!auth.ok) return auth.response;

  const ready = await offerRequestsTableReady();
  const rows = ready ? await listOfferRequests(500) : [];
  const url = new URL(request.url);
  if (url.searchParams.get("format") === "csv") {
    await writeAuditLog({
      actor: auth.identity.user.username || auth.identity.user.email,
      actorUserId: auth.identity.user.id,
      action: "offer_requests_exported",
      entityType: "offer_requests",
      entityId: "csv",
      summary: `Exported ${rows.length} offer requests`,
    });
    return new NextResponse(offerRequestsToCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="offer-requests.csv"',
      },
    });
  }

  return NextResponse.json({ ready, requests: rows });
}
