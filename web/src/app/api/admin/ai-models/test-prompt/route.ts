import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { aiProviderConfigs, aiUsageLogs, db } from "@/db";
import { requireAdminPermission } from "@/lib/admin-rbac";
import { runHeuristicPromptTest } from "@/lib/ai-models-service";

const promptSchema = z.object({
  modelId: z.string().min(3),
  runtime: z.enum(["heuristic_baseline", "hf_provider"]).default("heuristic_baseline"),
  prompt: z.string().min(10).max(4000),
  approvePaid: z.boolean().default(false),
});

export async function POST(req: Request) {
  const auth = await requireAdminPermission(req, "ai_models:manage", {
    requireSameOrigin: true,
    auditAction: "ai_prompt_test_denied",
    auditEntityType: "ai_model",
    auditEntityId: "test-prompt",
  });
  if (!auth.ok) return auth.response;

  const parsed = promptSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Введите текст промпта (10–4000 символов)" }, { status: 400 });
  }

  const { modelId, runtime, prompt, approvePaid } = parsed.data;

  if (runtime === "heuristic_baseline") {
    const out = runHeuristicPromptTest(prompt);
    await db
      .insert(aiUsageLogs)
      .values({
        id: `use-${crypto.randomUUID().slice(0, 12)}`,
        agentName: "admin_lab",
        modelId,
        providerId: "local_cpu",
        task: "prompt_test_baseline",
        inputTokens: Math.ceil(prompt.length / 4),
        outputTokens: 60,
        units: 1,
        latencyMs: out.latencyMs,
        estimatedCostUsd: 0,
        status: "ok",
        notes: "Zero-cost deterministic historical extraction check (no weights downloaded).",
        createdAt: new Date().toISOString(),
      })
      .run();
    return NextResponse.json({
      ok: true,
      ...out,
      safetyNotice: "Model output or confidence is NEVER proof of historical identity; verify primary sources.",
    });
  }

  // Strict server-side safety gates for paid remote inference
  const hfToken = (process.env.HF_TOKEN || process.env.HUGGINGFACE_HUB_TOKEN || "").trim();
  if (!hfToken) {
    return NextResponse.json(
      { error: "HF_TOKEN не задан на сервере (.env.local). Токены хранятся только на бэкенде." },
      { status: 412 }
    );
  }
  const prov = await db
    .select()
    .from(aiProviderConfigs)
    .where(eq(aiProviderConfigs.providerId, "hf_inference_providers"))
    .get();
  if (!prov?.isEnabled || !prov.paidInferenceApproved || !approvePaid || process.env.AI_ALLOW_PAID_INFERENCE !== "1") {
    return NextResponse.json(
      {
        error:
          "Платный удалённый инференс заблокирован политикой безопасности. Требуется: включить провайдера, активировать paid_inference_approved в БД, задать AI_ALLOW_PAID_INFERENCE=1 на сервере и отметить явное подтверждение.",
      },
      { status: 403 }
    );
  }

  const repoId = modelId.replace(/^hf:/, "");
  const t0 = performance.now();
  try {
    const resp = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${hfToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: repoId,
        messages: [
          {
            role: "system",
            content:
              "You are a careful historical research assistant. Cite exact sources from context, separate verified evidence from assumptions, and NEVER infer Jewish origin from surname or birthplace alone.",
          },
          { role: "user", content: prompt },
        ],
        max_tokens: 350,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(25000),
    });
    const latencyMs = Math.round((performance.now() - t0) * 10) / 10;
    if (!resp.ok) {
      const body = await resp.text();
      return NextResponse.json(
        { error: `HF Router error (${resp.status}): ${body.slice(0, 260)}` },
        { status: 502 }
      );
    }
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    await db
      .insert(aiUsageLogs)
      .values({
        id: `use-${crypto.randomUUID().slice(0, 12)}`,
        agentName: "admin_lab",
        modelId,
        providerId: "hf_inference_providers",
        task: "prompt_test_hf_router",
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
        units: 1,
        latencyMs,
        estimatedCostUsd: 0,
        status: "ok",
        notes: "Verify exact partner-provider cost in HF billing settings.",
        createdAt: new Date().toISOString(),
      })
      .run();

    return NextResponse.json({
      ok: true,
      runtime: "hf_provider",
      latencyMs,
      result: { text: data.choices?.[0]?.message?.content ?? "", usage: data.usage ?? null },
      safetyNotice: "Model output or confidence is NEVER proof of historical identity; verify primary sources.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Ошибка HF Router: ${err instanceof Error ? err.message : "unknown"}` },
      { status: 502 }
    );
  }
}
