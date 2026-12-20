// ============================================================================
// JHQ GAME FACTORY — DB-BACKED 5-AGENT RUNTIME POLICY BRIDGE (PR 1B / WP7)
// Reads `ai_agent_routes`, `ai_models`, and `ai_provider_configs` via Drizzle
// and delegates final safety/cost-priority enforcement to PR 1A's pure
// `resolveGeneratorRuntimePolicy()` — keeping paid inference strictly gated
// behind all 4 server-side checks + explicit per-request approval, and keeping
// automatic publishing permanently disabled (`autoPublishAllowed: false`).
// ============================================================================

import { and, eq } from "drizzle-orm";
import { aiAgentRoutes, aiModels, aiProviderConfigs, db } from "@/db";
import {
  defaultGeneratorRegistry,
  resolveGeneratorRuntimePolicy,
  type RuntimePolicyDecision,
} from "./registry";
import type { AiRuntimeTier, GeneratorRegistryEntry } from "./types";

export interface ResolvedGeneratorAiRoute {
  generatorId: string;
  orchestratorAgent: "quest";
  decision: RuntimePolicyDecision;
  selectedModelId: string | null;
  boundRoutes: Array<{
    agent: string;
    task: string;
    optional: boolean;
    activeRouteFound: boolean;
    primaryModelId: string | null;
    preferredRuntime: string | null;
    commercialUseAllowed: number | null;
  }>;
  identityPolicy: string;
}

function detectAvailableRuntimes(
  entry: GeneratorRegistryEntry,
  paidGateReady: boolean
): AiRuntimeTier[] {
  const runtimes = new Set<AiRuntimeTier>();
  if (entry.agent_binding.allowed_runtimes.includes("static_adapter")) {
    runtimes.add("static_adapter");
  }
  if (entry.agent_binding.allowed_runtimes.includes("local_cpu")) {
    runtimes.add("local_cpu");
  }
  if (entry.agent_binding.allowed_runtimes.includes("kaggle_batch")) {
    runtimes.add("kaggle_batch");
  }
  if (entry.agent_binding.allowed_runtimes.includes("colab_batch")) {
    runtimes.add("colab_batch");
  }
  if (paidGateReady) {
    if (entry.agent_binding.allowed_runtimes.includes("hf_provider")) {
      runtimes.add("hf_provider");
    }
    if (entry.agent_binding.allowed_runtimes.includes("paid_api")) {
      runtimes.add("paid_api");
    }
  }
  return Array.from(runtimes);
}

/**
 * Resolves the active runtime, model, license, and 4-way paid-gate policy for
 * a registered Game Factory generator against the live AI registry tables.
 */
export async function resolveGeneratorAiRoute(
  generatorId: string,
  options?: {
    useModel?: boolean;
    explicitApprovePaid?: boolean;
    registryEntry?: GeneratorRegistryEntry;
  }
): Promise<ResolvedGeneratorAiRoute> {
  const entry = options?.registryEntry ?? defaultGeneratorRegistry.get(generatorId);
  if (!entry) {
    throw new Error(`GENERATOR_NOT_FOUND: ${generatorId}`);
  }

  const hfToken = (process.env.HF_TOKEN || process.env.HUGGINGFACE_HUB_TOKEN || "").trim();
  const hasHfToken = hfToken.length > 0;
  const envAllowPaid = process.env.AI_ALLOW_PAID_INFERENCE === "1";

  const hfProv = await db
    .select()
    .from(aiProviderConfigs)
    .where(eq(aiProviderConfigs.providerId, "hf_inference_providers"))
    .get();

  const providerEnabled = hfProv?.isEnabled === 1;
  const providerPaidApproved = hfProv?.paidInferenceApproved === 1;
  const explicitApprovePaid = Boolean(options?.explicitApprovePaid);
  const useModel = options?.useModel ?? entry.agent_binding.requires_model;

  const boundRoutes: ResolvedGeneratorAiRoute["boundRoutes"] = [];
  let selectedModelId: string | null = null;
  let commercialUseAllowed: 1 | 0 | null = 1;

  for (const binding of entry.agent_binding.agent_tasks) {
    const route = await db
      .select()
      .from(aiAgentRoutes)
      .where(
        and(
          eq(aiAgentRoutes.agentName, binding.agent),
          eq(aiAgentRoutes.task, binding.task),
          eq(aiAgentRoutes.isActive, 1)
        )
      )
      .get();

    let modelCommercial: number | null = null;
    if (route?.primaryModelId) {
      const model = await db
        .select({
          modelId: aiModels.modelId,
          isEnabled: aiModels.isEnabled,
          commercialUseAllowed: aiModels.commercialUseAllowed,
        })
        .from(aiModels)
        .where(eq(aiModels.modelId, route.primaryModelId))
        .get();

      if (model && model.isEnabled === 1) {
        modelCommercial = model.commercialUseAllowed;
        if (useModel && !selectedModelId) {
          selectedModelId = model.modelId;
          commercialUseAllowed =
            model.commercialUseAllowed === 0
              ? 0
              : model.commercialUseAllowed === 1
                ? 1
                : null;
        }
      }
    }

    boundRoutes.push({
      agent: binding.agent,
      task: binding.task,
      optional: binding.optional,
      activeRouteFound: Boolean(route),
      primaryModelId: route?.primaryModelId ?? null,
      preferredRuntime: route?.preferredRuntime ?? null,
      commercialUseAllowed: modelCommercial,
    });
  }

  const paidGateReady =
    hasHfToken &&
    providerEnabled &&
    providerPaidApproved &&
    envAllowPaid &&
    explicitApprovePaid;

  const decision = resolveGeneratorRuntimePolicy(entry, {
    useModel,
    availableRuntimes: detectAvailableRuntimes(entry, paidGateReady),
    commercialUseAllowed,
    hasHfToken,
    providerEnabled,
    providerPaidApproved,
    envAllowPaidInference: envAllowPaid,
    explicitApprovePaid,
  });

  if (!decision.allowed) {
    selectedModelId = null;
  }

  return {
    generatorId: entry.generator_id,
    orchestratorAgent: entry.agent_binding.orchestrator_agent,
    decision,
    selectedModelId: useModel ? selectedModelId : null,
    boundRoutes,
    identityPolicy:
      "Model confidence is NEVER proof of Jewish origin; require primary sources & human review.",
  };
}
