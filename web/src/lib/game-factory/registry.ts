// ============================================================================
// JHQ GAME FACTORY — GENERATOR REGISTRY (PR 1A, 5-Agent Compatible)
// Preserves the 5 existing AI agent profiles from scripts/ai_models/registry.py
// (DEFAULT_ROUTES, L621-L648) and mirrors runtime cost-priority + 4-way paid
// inference gate from scripts/ai_models/router.py (L18-L24, L48-L54).
// DB-backed persistence sync belongs to PR 1B.
// ============================================================================

import type {
  AgentProfileName,
  AiRuntimeTier,
  GameFormat,
  GeneratorRegistryEntry,
  GeneratorStatus,
} from "./types";

export const FIVE_AI_AGENTS: readonly AgentProfileName[] = [
  "research",
  "quest",
  "website",
  "visual",
  "analytics",
] as const;

/** Mirrors scripts/ai_models/router.py RUNTIME_PRIORITY (L18-L24) + static_adapter */
export const RUNTIME_PRIORITY_ORDER: Readonly<Record<AiRuntimeTier, number>> = {
  static_adapter: 0,
  local_cpu: 1,
  kaggle_batch: 2,
  colab_batch: 3,
  hf_provider: 4,
  paid_api: 5,
};

/** Exact mirror of the 21 routes in scripts/ai_models/registry.py DEFAULT_ROUTES (L621-L648) */
export const KNOWN_AGENT_ROUTES: ReadonlySet<string> = new Set([
  // research
  "research:embeddings",
  "research:reranking",
  "research:ner",
  "research:classification",
  "research:information-extraction",
  "research:summarization",
  // quest (Game Director)
  "quest:story-generation",
  "quest:question-generation",
  "quest:difficulty-adaptation",
  "quest:educational-explanations",
  // website
  "website:code-assistance",
  "website:code-review",
  "website:test-generation",
  // visual
  "visual:image-generation",
  "visual:image-editing",
  "visual:ocr",
  "visual:image-optimization",
  // analytics
  "analytics:classification",
  "analytics:clustering",
  "analytics:data-analysis",
  "analytics:forecasting",
]);

const PAID_RUNTIMES = new Set<AiRuntimeTier>(["hf_provider", "paid_api"]);

export const DEFAULT_GENERATORS: GeneratorRegistryEntry[] = [
  {
    generator_id: "crossword_static_adapter",
    format: "crossword",
    name: "Classic Crossword Static Adapter",
    version: "1.0.0",
    status: "active",
    deterministic: true,
    requires_solver: true,
    max_items_per_run: 1,
    supported_languages: ["ru"],
    difficulty_range: [1, 5],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [],
      requires_model: false,
      allowed_runtimes: ["static_adapter"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Wraps existing verified classic crossword puzzles into the canonical GameDefinition contract.",
  },
  {
    generator_id: "crossword_csp",
    format: "crossword",
    name: "CSP / Backtracking Crossword Generator",
    version: "0.1.0",
    status: "experimental",
    deterministic: true,
    requires_solver: true,
    max_items_per_run: 5,
    supported_languages: ["ru", "he"],
    difficulty_range: [1, 5],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [
        { agent: "research", task: "information-extraction", optional: true },
        { agent: "quest", task: "difficulty-adaptation", optional: true },
        { agent: "quest", task: "educational-explanations", optional: true },
      ],
      requires_model: false,
      allowed_runtimes: ["local_cpu", "kaggle_batch", "colab_batch"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Planned Phase 3 MRV + forward-checking crossword generator with independent solver.",
  },
  {
    generator_id: "quiz_verified_adapter",
    format: "quiz",
    name: "Verified Quiz Engine Adapter",
    version: "1.0.0",
    status: "active",
    deterministic: true,
    requires_solver: false,
    max_items_per_run: 25,
    supported_languages: ["ru", "he", "en"],
    difficulty_range: [1, 5],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [],
      requires_model: false,
      allowed_runtimes: ["static_adapter"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Logical registration for existing SQLite-backed quiz modes (game-engine.ts).",
  },
  {
    generator_id: "quiz_night_pack",
    format: "quiz_night",
    name: "Quiz Night Package Validator",
    version: "1.0.0",
    status: "active",
    deterministic: true,
    requires_solver: false,
    max_items_per_run: 1,
    supported_languages: ["ru", "he", "en"],
    difficulty_range: [1, 5],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [
        { agent: "research", task: "reranking", optional: true },
        { agent: "quest", task: "question-generation", optional: true },
      ],
      requires_model: false,
      allowed_runtimes: ["static_adapter", "local_cpu"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Maps to scripts/validate_quiz.py and quiz_night_packs contract.",
  },
  {
    generator_id: "word_search_grid",
    format: "word_search",
    name: "Deterministic Word Search (Tafzoret)",
    version: "1.0.0",
    status: "experimental",
    deterministic: true,
    requires_solver: true,
    max_items_per_run: 5,
    supported_languages: ["ru", "he"],
    difficulty_range: [1, 4],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [{ agent: "research", task: "ner", optional: true }],
      requires_model: false,
      allowed_runtimes: ["local_cpu"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Planned migration of word-puzzles-data.ts placement logic into Game Factory.",
  },
  {
    generator_id: "rebus_template",
    format: "rebus",
    name: "Rule-Based Rebus Generator",
    version: "0.1.0",
    status: "disabled",
    deterministic: true,
    requires_solver: true,
    max_items_per_run: 5,
    supported_languages: ["ru"],
    difficulty_range: [1, 4],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [{ agent: "quest", task: "educational-explanations", optional: true }],
      requires_model: false,
      allowed_runtimes: ["local_cpu"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Planned transformation-rule rebus generator with deterministic solver.",
  },
  {
    generator_id: "logic_csp",
    format: "logic_puzzle",
    name: "Logic Grid CSP/SAT Generator",
    version: "0.1.0",
    status: "disabled",
    deterministic: true,
    requires_solver: true,
    max_items_per_run: 3,
    supported_languages: ["ru", "he", "en"],
    difficulty_range: [2, 5],
    agent_binding: {
      orchestrator_agent: "quest",
      agent_tasks: [{ agent: "quest", task: "story-generation", optional: true }],
      requires_model: false,
      allowed_runtimes: ["local_cpu", "kaggle_batch"],
      require_commercial_license: true,
      requires_human_review: true,
    },
    description: "Planned Phase 5 constraint-based logic puzzle generator.",
  },
];

export interface RuntimePolicyInput {
  /** Whether a model-assisted step is actually requested for this run */
  useModel?: boolean;
  /** Available runtimes on the current host/environment */
  availableRuntimes: AiRuntimeTier[];
  /** Candidate model commercial license status (1=yes, 0=no, null=unknown/needs review) */
  commercialUseAllowed?: 1 | 0 | null;
  /** 4-way paid inference gate inputs (router.py L48-L54 & test-prompt/route.ts L57-L77) */
  hasHfToken?: boolean;
  providerEnabled?: boolean;
  providerPaidApproved?: boolean;
  envAllowPaidInference?: boolean;
  explicitApprovePaid?: boolean;
}

export interface RuntimePolicyDecision {
  allowed: boolean;
  selectedRuntime: AiRuntimeTier | null;
  paidInferenceActive: boolean;
  /** Mandatory safety invariant: generated content can NEVER auto-publish. */
  autoPublishAllowed: false;
  requiresHumanReview: true;
  reason?: string;
}

/**
 * Pure runtime & safety policy evaluator mirroring scripts/ai_models/router.py.
 * Enforces:
 *   - Strict cost-priority ordering (local_cpu -> kaggle_batch -> colab_batch -> hf_provider -> paid_api).
 *   - Commercial license guard.
 *   - 4-way paid inference hard gate.
 *   - No automatic publication.
 */
export function resolveGeneratorRuntimePolicy(
  entry: GeneratorRegistryEntry,
  input: RuntimePolicyInput
): RuntimePolicyDecision {
  const paidGatePassed = Boolean(
    input.hasHfToken &&
      input.providerEnabled &&
      input.providerPaidApproved &&
      input.envAllowPaidInference &&
      input.explicitApprovePaid
  );

  if (
    input.useModel &&
    entry.agent_binding.require_commercial_license &&
    input.commercialUseAllowed === 0
  ) {
    return {
      allowed: false,
      selectedRuntime: null,
      paidInferenceActive: false,
      autoPublishAllowed: false,
      requiresHumanReview: true,
      reason: "COMMERCIAL_LICENSE_REQUIRED",
    };
  }

  const allowedSet = new Set(entry.agent_binding.allowed_runtimes);
  const candidates = input.availableRuntimes
    .filter((rt) => allowedSet.has(rt))
    .sort((a, b) => RUNTIME_PRIORITY_ORDER[a] - RUNTIME_PRIORITY_ORDER[b]);

  for (const rt of candidates) {
    if (PAID_RUNTIMES.has(rt)) {
      if (!paidGatePassed) {
        continue;
      }
      return {
        allowed: true,
        selectedRuntime: rt,
        paidInferenceActive: true,
        autoPublishAllowed: false,
        requiresHumanReview: true,
      };
    }

    return {
      allowed: true,
      selectedRuntime: rt,
      paidInferenceActive: false,
      autoPublishAllowed: false,
      requiresHumanReview: true,
    };
  }

  const hadPaidCandidate = candidates.some((rt) => PAID_RUNTIMES.has(rt));
  return {
    allowed: false,
    selectedRuntime: null,
    paidInferenceActive: false,
    autoPublishAllowed: false,
    requiresHumanReview: true,
    reason: hadPaidCandidate
      ? "PAID_INFERENCE_GATE_BLOCKED"
      : "NO_ALLOWED_RUNTIME_AVAILABLE",
  };
}

function validateRegistryEntry(entry: GeneratorRegistryEntry): void {
  if (!entry.agent_binding) {
    throw new Error(`MISSING_AGENT_BINDING: ${entry.generator_id}`);
  }
  if (entry.agent_binding.orchestrator_agent !== "quest") {
    throw new Error(
      `INVALID_ORCHESTRATOR_AGENT: ${entry.generator_id} must use 'quest' as Game Director`
    );
  }
  if (!entry.agent_binding.allowed_runtimes.length) {
    throw new Error(`EMPTY_ALLOWED_RUNTIMES: ${entry.generator_id}`);
  }
  for (const binding of entry.agent_binding.agent_tasks) {
    const key = `${binding.agent}:${binding.task}`;
    if (!KNOWN_AGENT_ROUTES.has(key)) {
      throw new Error(
        `INVALID_AGENT_ROUTE_BINDING: '${key}' on '${entry.generator_id}' is not in DEFAULT_ROUTES`
      );
    }
  }
  if (
    !entry.agent_binding.requires_model &&
    entry.agent_binding.allowed_runtimes.some((rt) => PAID_RUNTIMES.has(rt))
  ) {
    throw new Error(
      `PAID_RUNTIME_FOR_NON_MODEL_GENERATOR: '${entry.generator_id}' cannot allow paid runtimes`
    );
  }
}

export class GeneratorRegistry {
  private readonly entries = new Map<string, GeneratorRegistryEntry>();

  constructor(seed: GeneratorRegistryEntry[] = DEFAULT_GENERATORS) {
    for (const entry of seed) {
      this.register(entry);
    }
  }

  register(entry: GeneratorRegistryEntry): void {
    if (this.entries.has(entry.generator_id)) {
      throw new Error(`GENERATOR_ALREADY_REGISTERED: ${entry.generator_id}`);
    }
    validateRegistryEntry(entry);
    this.entries.set(entry.generator_id, structuredClone(entry));
  }

  get(generatorId: string): GeneratorRegistryEntry | null {
    const found = this.entries.get(generatorId);
    return found ? structuredClone(found) : null;
  }

  list(filter?: {
    format?: GameFormat;
    status?: GeneratorStatus;
    agent?: AgentProfileName;
  }): GeneratorRegistryEntry[] {
    return Array.from(this.entries.values())
      .filter((entry) => {
        if (filter?.format && entry.format !== filter.format) return false;
        if (filter?.status && entry.status !== filter.status) return false;
        if (filter?.agent) {
          const matchesOrchestrator = entry.agent_binding.orchestrator_agent === filter.agent;
          const matchesTask = entry.agent_binding.agent_tasks.some(
            (t) => t.agent === filter.agent
          );
          if (!matchesOrchestrator && !matchesTask) return false;
        }
        return true;
      })
      .map((entry) => structuredClone(entry));
  }
}

export const defaultGeneratorRegistry = new GeneratorRegistry();
