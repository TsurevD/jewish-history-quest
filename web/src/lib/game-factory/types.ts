// ============================================================================
// JHQ GAME FACTORY — PHASE 1 CORE CONTRACTS (PR 1A)
// Aligns with docs/game-factory/GAME_SCHEMA.md, GAME_FACTORY_ARCHITECTURE.md,
// scripts/ai_models/registry.py (DEFAULT_ROUTES), and
// scripts/ai_models/router.py (RUNTIME_PRIORITY).
// Additive only: does not alter existing runtime APIs or database tables.
// ============================================================================

export type GameFormat =
  | "quiz"
  | "quiz_night"
  | "crossword"
  | "cryptic_crossword"
  | "word_search"
  | "rebus"
  | "logic_puzzle"
  | "detective"
  | "photo_quiz"
  | "music_quiz"
  | "satire"
  | "truth_or_satire";

/** Existing 5 AI agent profiles in schema/ai_models.sql (L59-L61) & ai_agent_routes */
export type AgentProfileName =
  | "research"
  | "quest"
  | "website"
  | "visual"
  | "analytics";

/** Mirrors scripts/ai_models/router.py RUNTIME_PRIORITY (L18-L24) + static adapter */
export type AiRuntimeTier =
  | "static_adapter"
  | "local_cpu"
  | "kaggle_batch"
  | "colab_batch"
  | "hf_provider"
  | "paid_api";

export type GeneratorStatus = "active" | "disabled" | "experimental";

export type RunStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type CandidateStatus =
  | "generated"
  | "validating"
  | "needs_revision"
  | "rejected"
  | "approved";

export type PublicationStatus =
  | "draft"
  | "published"
  | "archived"
  | "unpublished";

export type ValidationCheckStatus = "passed" | "failed" | "warning" | "skipped";

export type SupportedLanguage = "ru" | "he" | "en";
export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;

import type { ProvenanceRef } from "./provenance";

export type {
  ProvenanceEntityType,
  ProvenanceRef,
  ProvenanceVerificationStatus,
} from "./provenance";

export interface GameProvenance {
  source_ids: string[];
  fact_ids: string[];
  asset_ids?: string[];
  /** Typed D8 provenance entries distinguishing person, riddle, cultural_term, historical_event */
  provenance_refs?: ProvenanceRef[];
  notes?: string;
}

export interface GameGenerationMeta {
  run_id: string | null;
  generator_id: string;
  generator_version: string;
  /** Game Director agent profile ("quest") for orchestrated runs; optional for legacy drafts. */
  orchestrator_agent?: "quest" | null;
  model_id: string | null;
  seed: number | string | null;
  runtime?: AiRuntimeTier;
  prompt_template_version?: string | null;
}

export interface GameValidationCheck {
  name: string;
  status: ValidationCheckStatus;
  blocking: boolean;
  message?: string;
  details?: Record<string, unknown>;
}

export interface GameValidationSummary {
  status: "pending" | "passed" | "failed";
  validator_name?: string;
  validator_version: string;
  score?: number;
  checks: GameValidationCheck[];
  blocking_errors?: string[];
  warnings?: string[];
}

export interface GamePublicationMeta {
  status: PublicationStatus;
  publication_id?: string | null;
  published_at?: string | null;
  published_by?: string | null;
}

/**
 * Full server-side canonical game object.
 * NEVER serialize this directly to a browser/client response.
 */
export interface GameDefinition<
  TContent = Record<string, unknown>,
  TAnswerKey = Record<string, unknown>,
> {
  schema_version: "1.0";
  game_id: string;
  version: number;
  format: GameFormat;
  title: string;
  language: SupportedLanguage;
  theme: string;
  description: string;
  instructions?: string;
  difficulty: DifficultyLevel;
  estimated_duration_minutes: number;
  content: TContent;
  answer_key: TAnswerKey;
  provenance: GameProvenance;
  generation: GameGenerationMeta;
  validation: GameValidationSummary;
  publication: GamePublicationMeta;
}

/**
 * Strict allowlisted payload safe to return to the client/browser.
 * Contains NO answer_key, NO hidden hints, NO internal validation/provenance notes.
 */
export interface ClientGamePayload<TContent = Record<string, unknown>> {
  schema_version: "1.0";
  game_id: string;
  version: number;
  format: GameFormat;
  title: string;
  language: SupportedLanguage;
  theme: string;
  description: string;
  instructions?: string;
  difficulty: DifficultyLevel;
  estimated_duration_minutes: number;
  content: TContent;
  publication_status: PublicationStatus;
  generator_id: string;
  generator_version: string;
}

export interface GameScoringRules {
  max_points: number;
  hint_penalties?: number[];
  time_limit_sec?: number;
}

/**
 * Server-only verification envelope kept strictly on backend/DB.
 */
export interface ServerAnswerKey<TAnswerKey = Record<string, unknown>> {
  schema_version: "1.0";
  game_id: string;
  version: number;
  format: GameFormat;
  answer_key: TAnswerKey;
  scoring_rules?: GameScoringRules;
  provenance: GameProvenance;
  generation: GameGenerationMeta;
  validation: GameValidationSummary;
}

/**
 * Mandatory per-format allowlist sanitizer.
 * Implementations MUST build a brand-new object copying only public fields.
 */
export type ContentSanitizer<TContent> = (rawContent: TContent) => TContent;

/**
 * Binds a generator module to the existing 5 AI agent profiles (no new agents).
 */
export interface GeneratorAgentTaskBinding {
  agent: AgentProfileName;
  task: string;
  optional: boolean;
}

export interface GeneratorAgentBinding {
  orchestrator_agent: "quest";
  agent_tasks: GeneratorAgentTaskBinding[];
  requires_model: boolean;
  allowed_runtimes: AiRuntimeTier[];
  require_commercial_license: boolean;
  requires_human_review: boolean;
}

export interface GeneratorRegistryEntry {
  generator_id: string;
  format: GameFormat;
  name: string;
  version: string;
  status: GeneratorStatus;
  deterministic: boolean;
  requires_solver: boolean;
  description: string;
  max_items_per_run?: number;
  supported_languages?: SupportedLanguage[];
  difficulty_range?: [DifficultyLevel, DifficultyLevel];
  agent_binding: GeneratorAgentBinding;
  input_schema?: Record<string, unknown>;
  output_schema?: Record<string, unknown>;
}

export interface GameAdapter<
  TSource,
  TContent = Record<string, unknown>,
  TAnswerKey = Record<string, unknown>,
> {
  readonly format: GameFormat;
  readonly adapterId: string;
  readonly adapterVersion: string;
  readonly sanitizeContent: ContentSanitizer<TContent>;
  toGameDefinition(source: TSource): GameDefinition<TContent, TAnswerKey>;
}

export interface GameSessionGrader<
  TAnswerKey = Record<string, unknown>,
  TSubmission = Record<string, unknown>,
  TFeedback = Record<string, unknown>,
> {
  readonly format: GameFormat;
  grade(params: {
    serverKey: ServerAnswerKey<TAnswerKey>;
    submission: TSubmission;
    hintsUsed: number;
    timeMs: number;
  }): {
    isCorrect: boolean;
    pointsAwarded: number;
    feedback: TFeedback;
    revealPayload?: Record<string, unknown>;
  };
}

/** Structured traceability context required across generation, validation, and publication */
export interface GameFactoryTraceContext {
  run_id: string | null;
  candidate_id: string | null;
  generator_id?: string | null;
  generator_version: string;
  seed: number | string | null;
  validation_status: "pending" | "passed" | "failed" | "skipped";
  format?: GameFormat;
}

export type IdempotencyScope = "generation" | "publication" | "session_creation";

export interface IdempotencyRecord {
  scope: IdempotencyScope;
  key: string;
  request_fingerprint: string;
}
