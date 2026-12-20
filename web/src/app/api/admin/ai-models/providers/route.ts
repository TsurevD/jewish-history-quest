import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { aiProviderConfigs, db } from "@/db";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { getAiModelLabOverview, writeAiAuditLog } from "@/lib/ai-models-service";

const providerPatchSchema = z.object({
  providerId: z.string().min(2),
  isEnabled: z.boolean().optional(),
  paidInferenceApproved: z.boolean().optional(),
  monthlyBudgetCapUsd: z.number().min(0).max(10000).optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAdminPermission(req, "ai_models:providers", {
    requireSameOrigin: true,
    auditAction: "ai_provider_update_denied",
    auditEntityType: "ai_provider",
    auditEntityId: "providers",
    errorMessage: "Изменение провайдеров и лимитов оплаты доступно только администратору",
  });
  if (!auth.ok) return auth.response;

  const parsed = providerPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные параметры провайдера" }, { status: 400 });
  }

  const { providerId, isEnabled, paidInferenceApproved, monthlyBudgetCapUsd } = parsed.data;
  const existing = await db
    .select()
    .from(aiProviderConfigs)
    .where(eq(aiProviderConfigs.providerId, providerId))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Провайдер не найден" }, { status: 404 });
  }

  await db
    .update(aiProviderConfigs)
    .set({
      isEnabled: isEnabled === undefined ? existing.isEnabled : isEnabled ? 1 : 0,
      paidInferenceApproved:
        paidInferenceApproved === undefined
          ? existing.paidInferenceApproved
          : paidInferenceApproved
          ? 1
          : 0,
      monthlyBudgetCapUsd: monthlyBudgetCapUsd ?? existing.monthlyBudgetCapUsd,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(aiProviderConfigs.providerId, providerId))
    .run();

  await writeAiAuditLog(
    auth.identity.user.email,
    "update_ai_provider",
    "ai_provider",
    providerId,
    `Provider ${providerId}: enabled=${isEnabled ?? existing.isEnabled}, paidApproved=${paidInferenceApproved ?? existing.paidInferenceApproved}, cap=$${monthlyBudgetCapUsd ?? existing.monthlyBudgetCapUsd}`
  );

  return NextResponse.json({ ok: true, overview: await getAiModelLabOverview() });
}
