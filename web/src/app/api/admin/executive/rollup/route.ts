import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission, writeAuditLog } from "@/lib/admin-rbac";
import {
  addUtcDays,
  MAX_ROLLUP_WINDOW_DAYS,
  rebuildAnalyticsDailyRollups,
  utcDayKey,
} from "@/lib/analytics-rollups";

const bodySchema = z.object({
  fromDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(request: Request) {
  const auth = await requireAdminPermission(request, "settings:manage", {
    requireSameOrigin: true,
    auditAction: "executive_rollup_rebuild_denied",
    auditEntityType: "analytics_daily_rollups",
    auditEntityId: "rebuild",
    errorMessage: "Пересчёт суточных агрегатов доступен только администратору",
  });
  if (!auth.ok) return auth.response;

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный диапазон дат" }, { status: 400 });
  }

  const today = utcDayKey();
  const toDay = parsed.data.toDay ?? today;
  const fromDay = parsed.data.fromDay ?? addUtcDays(toDay, -29);

  try {
    const result = await rebuildAnalyticsDailyRollups({ fromDay, toDay });
    await writeAuditLog({
      actor: auth.identity.user.email,
      actorUserId: auth.identity.user.id,
      action: "rebuild_analytics_rollups",
      entityType: "analytics_daily_rollups",
      entityId: `${result.fromDay}..${result.toDay}`,
      summary: `Rebuilt rollups (${result.daysProcessed}d): ${result.rollupRowsWritten} rollup rows, ${result.activityRowsWritten} activity rows, ~${result.estimatedRowsRead} rows read`,
      after: result,
    });
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "ROLLUP_FAILED";
    const status = msg.startsWith("INVALID_") || msg.includes("MAX_") ? 400 : 500;
    return NextResponse.json(
      { error: msg, maxWindowDays: MAX_ROLLUP_WINDOW_DAYS },
      { status }
    );
  }
}
