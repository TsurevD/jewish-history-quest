import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { aiAgentRoutes, aiModels, db } from "@/db";
import { getRequestIdentity } from "@/lib/identity";
import { getAiModelLabOverview, writeAiAuditLog } from "@/lib/ai-models-service";

const routePatchSchema = z.object({
  id: z.string().min(3),
  primaryModelId: z.string().nullable().optional(),
  fallbackModelId: z.string().nullable().optional(),
  preferredRuntime: z
    .enum(["local_cpu", "kaggle_batch", "colab_batch", "hf_provider", "paid_api"])
    .optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const identity = await getRequestIdentity();
  if (!identity.user || !["admin", "editor"].includes(identity.user.role)) {
    return NextResponse.json({ error: "Требуются права редактора или администратора" }, { status: 403 });
  }
  const parsed = routePatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные параметры маршрута" }, { status: 400 });
  }

  const { id, primaryModelId, fallbackModelId, preferredRuntime, isActive } = parsed.data;
  const existing = db.select().from(aiAgentRoutes).where(eq(aiAgentRoutes.id, id)).get();
  if (!existing) {
    return NextResponse.json({ error: "Маршрут не найден" }, { status: 404 });
  }

  for (const mid of [primaryModelId, fallbackModelId]) {
    if (mid) {
      const m = db.select().from(aiModels).where(eq(aiModels.modelId, mid)).get();
      if (!m) return NextResponse.json({ error: `Модель ${mid} отсутствует в реестре` }, { status: 400 });
    }
  }

  db.update(aiAgentRoutes)
    .set({
      primaryModelId: primaryModelId === undefined ? existing.primaryModelId : primaryModelId,
      fallbackModelId: fallbackModelId === undefined ? existing.fallbackModelId : fallbackModelId,
      preferredRuntime: preferredRuntime ?? existing.preferredRuntime,
      isActive: isActive === undefined ? existing.isActive : isActive ? 1 : 0,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(aiAgentRoutes.id, id))
    .run();

  writeAiAuditLog(
    identity.user.email,
    "update_ai_route",
    "ai_agent_route",
    id,
    `Route ${id}: primary=${primaryModelId ?? existing.primaryModelId}, runtime=${preferredRuntime ?? existing.preferredRuntime}`
  );

  return NextResponse.json({ ok: true, overview: getAiModelLabOverview() });
}
