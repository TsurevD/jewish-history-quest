import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { aiModels, db } from "@/db";
import { requireAdminPermission } from "@/lib/admin-rbac";
import {
  getAiModelLabOverview,
  upsertDiscoveredHfModel,
  writeAiAuditLog,
} from "@/lib/ai-models-service";

const patchSchema = z.object({
  modelId: z.string().min(3),
  isEnabled: z.boolean().optional(),
  evaluationStatus: z
    .enum(["discovered", "shortlisted", "benchmarked", "approved", "restricted", "deprecated"])
    .optional(),
  requiresHumanReview: z.boolean().optional(),
});

const discoverSchema = z.object({
  search: z.string().max(120).optional(),
  pipelineTag: z.string().max(60).optional(),
  license: z.string().max(60).optional(),
  sort: z.enum(["downloads", "likes", "lastModified"]).default("downloads"),
  limit: z.number().int().min(1).max(20).default(8),
  save: z.boolean().default(true),
});

export async function GET(req: Request) {
  const auth = await requireAdminPermission(req, "ai_models:view", {
    auditAction: "ai_models_read_denied",
    auditEntityType: "ai_model",
    auditEntityId: "registry",
  });
  if (!auth.ok) return auth.response;
  return NextResponse.json(await getAiModelLabOverview());
}

export async function PATCH(req: Request) {
  const auth = await requireAdminPermission(req, "ai_models:manage", {
    requireSameOrigin: true,
    auditAction: "ai_models_update_denied",
    auditEntityType: "ai_model",
    auditEntityId: "update",
  });
  if (!auth.ok) return auth.response;
  const actorEmail = auth.identity.user.email;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректные параметры", details: parsed.error.flatten() }, { status: 400 });
  }
  const { modelId, isEnabled, evaluationStatus, requiresHumanReview } = parsed.data;
  const existing = await db.select().from(aiModels).where(eq(aiModels.modelId, modelId)).get();
  if (!existing) {
    return NextResponse.json({ error: "Модель не найдена" }, { status: 404 });
  }

  await db
    .update(aiModels)
    .set({
      isEnabled: isEnabled === undefined ? existing.isEnabled : isEnabled ? 1 : 0,
      evaluationStatus: evaluationStatus ?? existing.evaluationStatus,
      requiresHumanReview:
        requiresHumanReview === undefined ? existing.requiresHumanReview : requiresHumanReview ? 1 : 0,
      lastCheckedAt: new Date().toISOString(),
    })
    .where(eq(aiModels.modelId, modelId))
    .run();

  await writeAiAuditLog(
    actorEmail,
    "update_ai_model",
    "ai_model",
    modelId,
    `Updated ${modelId} (enabled=${isEnabled ?? existing.isEnabled}, status=${evaluationStatus ?? existing.evaluationStatus})`
  );

  return NextResponse.json({ ok: true, overview: await getAiModelLabOverview() });
}

export async function POST(req: Request) {
  const auth = await requireAdminPermission(req, "ai_models:manage", {
    requireSameOrigin: true,
    auditAction: "ai_models_discover_denied",
    auditEntityType: "ai_model",
    auditEntityId: "huggingface_hub",
  });
  if (!auth.ok) return auth.response;
  const actorEmail = auth.identity.user.email;
  const parsed = discoverSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Некорректный запрос поиска", details: parsed.error.flatten() }, { status: 400 });
  }

  const { search, pipelineTag, license, sort, limit, save } = parsed.data;
  const qs = new URLSearchParams({ sort, direction: "-1", limit: String(limit) });
  if (search?.trim()) qs.set("search", search.trim());
  if (pipelineTag?.trim()) qs.set("pipeline_tag", pipelineTag.trim());
  if (license?.trim()) qs.set("filter", `license:${license.trim()}`);

  const headers: Record<string, string> = { Accept: "application/json" };
  const hfToken = (process.env.HF_TOKEN || process.env.HUGGINGFACE_HUB_TOKEN || "").trim();
  if (hfToken) headers.Authorization = `Bearer ${hfToken}`;

  try {
    const resp = await fetch(`https://huggingface.co/api/models?${qs.toString()}`, {
      headers,
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    if (!resp.ok) {
      return NextResponse.json({ error: `Hugging Face Hub вернул статус ${resp.status}` }, { status: 502 });
    }
    const items = (await resp.json()) as Array<{
      id: string;
      pipeline_tag?: string;
      library_name?: string;
      downloads?: number;
      likes?: number;
      lastModified?: string;
      tags?: string[];
      gated?: boolean | string;
    }>;

    let inserted = 0;
    let updated = 0;
    if (save) {
      for (const item of items) {
        if (!item?.id) continue;
        const r = await upsertDiscoveredHfModel(item);
        if (r.inserted) inserted++;
        else updated++;
      }
      await writeAiAuditLog(
        actorEmail,
        "discover_hf_models",
        "ai_model",
        "huggingface_hub",
        `HF discovery (search=${search || "*"}, task=${pipelineTag || "*"}): +${inserted} new, ${updated} updated`
      );
    }

    return NextResponse.json({
      ok: true,
      count: items.length,
      inserted,
      updated,
      overview: await getAiModelLabOverview(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Ошибка подключения к Hugging Face Hub: ${err instanceof Error ? err.message : "unknown"}` },
      { status: 502 }
    );
  }
}
