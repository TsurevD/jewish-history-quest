import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import type Database from "better-sqlite3";
import { drizzle as drizzleD1, type DrizzleD1Database } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "./schema";

const WEB_ROOT = process.cwd().endsWith("web")
  ? process.cwd()
  : path.join(process.cwd(), "web");

export const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const isNodeTestRunner =
  process.argv.includes("--test") || Boolean(process.env.NODE_TEST_CONTEXT);
export const DB_PATH = process.env.JHQ_DB_PATH
  ? path.resolve(process.env.JHQ_DB_PATH)
  : path.join(WEB_ROOT, "var", isNodeTestRunner ? "jhq.test.db" : "jhq.db");
export const DB_DIR = path.dirname(DB_PATH);

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS persons (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  alternative_names_json TEXT NOT NULL,
  birth_year TEXT NOT NULL,
  death_year TEXT NOT NULL,
  birth_place TEXT NOT NULL,
  country_region TEXT NOT NULL,
  era TEXT NOT NULL,
  profession TEXT NOT NULL,
  primary_category TEXT NOT NULL,
  main_achievement TEXT NOT NULL,
  detailed_biography TEXT NOT NULL,
  jewish_origin_confirmation TEXT NOT NULL,
  confirmation_type TEXT NOT NULL,
  origin_source TEXT NOT NULL,
  achievement_source TEXT NOT NULL,
  additional_sources_json TEXT NOT NULL,
  little_known_fact TEXT NOT NULL,
  quiz_riddle TEXT NOT NULL,
  quiz_answer TEXT NOT NULL,
  quiz_difficulty INTEGER NOT NULL,
  verification_status TEXT NOT NULL,
  confidence_level TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'draft',
  batch_id TEXT NOT NULL DEFAULT 'batch_01',
  reviewed_by TEXT,
  published_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_persons_era ON persons(era);
CREATE INDEX IF NOT EXISTS idx_persons_category ON persons(primary_category);
CREATE INDEX IF NOT EXISTS idx_persons_pub_status ON persons(publication_status);
CREATE INDEX IF NOT EXISTS idx_persons_pub_era ON persons(publication_status, era);
CREATE INDEX IF NOT EXISTS idx_persons_pub_category ON persons(publication_status, primary_category);
CREATE INDEX IF NOT EXISTS idx_persons_pub_difficulty ON persons(publication_status, quiz_difficulty);
CREATE INDEX IF NOT EXISTS idx_persons_pub_name ON persons(publication_status, full_name);

CREATE TABLE IF NOT EXISTS person_game_metadata (
  person_id TEXT PRIMARY KEY REFERENCES persons(id) ON DELETE CASCADE,
  lifespan TEXT NOT NULL,
  country_summary TEXT NOT NULL,
  base_difficulty INTEGER NOT NULL,
  supported_modes_json TEXT NOT NULL,
  era_sort_year INTEGER NOT NULL,
  geo_macro_region TEXT NOT NULL,
  card_rarity TEXT NOT NULL,
  card_tagline TEXT NOT NULL,
  detective_clues_json TEXT NOT NULL,
  who_among_them_prompt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_meta_era_sort ON person_game_metadata(era_sort_year, person_id);
CREATE INDEX IF NOT EXISTS idx_meta_rarity ON person_game_metadata(card_rarity);

CREATE TABLE IF NOT EXISTS riddles (
  riddle_id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  angle TEXT NOT NULL,
  question TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_option_index INTEGER NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT NOT NULL,
  difficulty INTEGER NOT NULL,
  game_modes_json TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'draft'
);
CREATE INDEX IF NOT EXISTS idx_riddles_person ON riddles(person_id);
CREATE INDEX IF NOT EXISTS idx_riddles_difficulty ON riddles(difficulty);
CREATE INDEX IF NOT EXISTS idx_riddles_pub_status ON riddles(publication_status);
CREATE INDEX IF NOT EXISTS idx_riddles_pub_person ON riddles(publication_status, person_id);

CREATE TABLE IF NOT EXISTS quests (
  quest_id TEXT PRIMARY KEY,
  quest_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  person_id TEXT,
  intro TEXT NOT NULL,
  situation TEXT NOT NULL,
  riddle TEXT NOT NULL,
  hints_json TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_option_index INTEGER NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT NOT NULL,
  little_known_fact TEXT NOT NULL,
  origin_confirmation TEXT NOT NULL,
  difficulty INTEGER NOT NULL DEFAULT 3,
  publication_status TEXT NOT NULL DEFAULT 'draft'
);

CREATE TABLE IF NOT EXISTS quiz_night_packs (
  quiz_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  theme TEXT NOT NULL,
  description TEXT NOT NULL,
  mode TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  rounds_count INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'draft',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS geo_locations (
  person_id TEXT PRIMARY KEY REFERENCES persons(id) ON DELETE CASCADE,
  place_label TEXT NOT NULL,
  macro_region TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS visual_assets (
  asset_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  linked_quests_json TEXT NOT NULL,
  linked_person_ids_json TEXT NOT NULL,
  visual_category TEXT NOT NULL,
  source_or_model TEXT NOT NULL,
  generation_prompt TEXT,
  license TEXT NOT NULL,
  author TEXT NOT NULL,
  source_url TEXT,
  is_ai_reconstruction INTEGER NOT NULL,
  verification_status TEXT NOT NULL,
  file_path TEXT NOT NULL,
  original_path TEXT,
  derived_versions_json TEXT NOT NULL,
  dimensions TEXT NOT NULL,
  format TEXT NOT NULL,
  file_size_bytes INTEGER,
  sha256 TEXT,
  reuse_tags_json TEXT NOT NULL,
  readiness_status TEXT NOT NULL,
  notes TEXT,
  publication_status TEXT NOT NULL DEFAULT 'draft'
);
CREATE INDEX IF NOT EXISTS idx_visual_category ON visual_assets(visual_category);
CREATE INDEX IF NOT EXISTS idx_visual_readiness ON visual_assets(readiness_status);
CREATE INDEX IF NOT EXISTS idx_visual_pub_status ON visual_assets(publication_status);
CREATE INDEX IF NOT EXISTS idx_visual_pub_ready ON visual_assets(publication_status, readiness_status);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'player',
  preferred_locale TEXT NOT NULL DEFAULT 'ru',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  guest_token TEXT,
  mode TEXT NOT NULL,
  config_json TEXT NOT NULL,
  question_payload_json TEXT NOT NULL,
  current_index INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_game_sessions_user ON game_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_game_sessions_guest ON game_sessions(guest_token);
CREATE INDEX IF NOT EXISTS idx_game_sessions_mode_score ON game_sessions(mode, score);

CREATE TABLE IF NOT EXISTS game_answers (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES game_sessions(id) ON DELETE CASCADE,
  question_index INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  person_id TEXT,
  submitted_payload_json TEXT NOT NULL,
  is_correct INTEGER NOT NULL,
  hints_used INTEGER NOT NULL DEFAULT 0,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  time_ms INTEGER NOT NULL DEFAULT 0,
  answered_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_game_answers_session ON game_answers(session_id);

CREATE TABLE IF NOT EXISTS user_collection (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  guest_token TEXT,
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  rarity TEXT NOT NULL,
  unlocked_via TEXT NOT NULL,
  unlocked_at TEXT NOT NULL,
  UNIQUE(owner_key, person_id)
);

CREATE TABLE IF NOT EXISTS quiz_night_rooms (
  code TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES quiz_night_packs(quiz_id),
  host_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  host_token_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'lobby',
  current_round_index INTEGER NOT NULL DEFAULT 0,
  current_question_index INTEGER NOT NULL DEFAULT 0,
  revealed_answer INTEGER NOT NULL DEFAULT 0,
  hint_step_shown INTEGER NOT NULL DEFAULT 0,
  timer_ends_at TEXT,
  timer_duration_sec INTEGER NOT NULL DEFAULT 45,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_night_teams (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES quiz_night_rooms(code) ON DELETE CASCADE,
  name TEXT NOT NULL,
  captain_name TEXT,
  join_token_hash TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE(room_code, name)
);
CREATE INDEX IF NOT EXISTS idx_qn_teams_room ON quiz_night_teams(room_code);

CREATE TABLE IF NOT EXISTS quiz_night_submissions (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES quiz_night_rooms(code) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES quiz_night_teams(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  answer_text TEXT NOT NULL,
  bet_points INTEGER NOT NULL DEFAULT 0,
  is_correct INTEGER,
  points_awarded INTEGER NOT NULL DEFAULT 0,
  submitted_at TEXT NOT NULL,
  UNIQUE(room_code, team_id, question_id)
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  user_id TEXT,
  guest_token TEXT,
  session_id TEXT,
  mode TEXT,
  person_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_analytics_event_name ON analytics_events(event_name);
CREATE INDEX IF NOT EXISTS idx_analytics_created_at ON analytics_events(created_at);

CREATE TABLE IF NOT EXISTS content_audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON content_audit_logs(created_at);

CREATE TABLE IF NOT EXISTS ai_models (
  model_id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL,
  source_platform TEXT NOT NULL CHECK (source_platform IN ('huggingface', 'kaggle', 'local', 'other')),
  repository_url TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('language', 'research', 'visual', 'analytics')),
  model_task TEXT NOT NULL,
  tasks_json TEXT NOT NULL DEFAULT '[]',
  architecture TEXT,
  framework TEXT,
  license TEXT NOT NULL DEFAULT 'unknown',
  commercial_use_allowed INTEGER,
  license_notes TEXT,
  parameter_count_b REAL,
  context_length INTEGER,
  quantization TEXT DEFAULT 'none',
  required_ram_gb REAL,
  required_vram_gb REAL,
  disk_size_gb REAL,
  supported_languages_json TEXT NOT NULL DEFAULT '[]',
  api_available INTEGER NOT NULL DEFAULT 0,
  providers_json TEXT NOT NULL DEFAULT '[]',
  local_exec_available INTEGER NOT NULL DEFAULT 0,
  kaggle_compatible INTEGER NOT NULL DEFAULT 0,
  colab_compatible INTEGER NOT NULL DEFAULT 0,
  pricing_model TEXT NOT NULL DEFAULT 'unknown' CHECK (
    pricing_model IN ('free_local', 'free_quota_batch', 'pay_per_token', 'pay_per_image', 'hybrid', 'unknown')
  ),
  estimated_cost_json TEXT NOT NULL DEFAULT '{}',
  downloads_count INTEGER NOT NULL DEFAULT 0,
  likes_count INTEGER NOT NULL DEFAULT 0,
  upstream_updated_at TEXT,
  benchmark_results_json TEXT NOT NULL DEFAULT '{}',
  evaluation_status TEXT NOT NULL DEFAULT 'discovered' CHECK (
    evaluation_status IN ('discovered', 'shortlisted', 'benchmarked', 'approved', 'restricted', 'deprecated')
  ),
  requires_human_review INTEGER NOT NULL DEFAULT 1,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  last_checked_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_models_platform ON ai_models(source_platform);
CREATE INDEX IF NOT EXISTS idx_ai_models_category ON ai_models(category);
CREATE INDEX IF NOT EXISTS idx_ai_models_task ON ai_models(model_task);
CREATE INDEX IF NOT EXISTS idx_ai_models_status ON ai_models(evaluation_status);
CREATE INDEX IF NOT EXISTS idx_ai_models_license ON ai_models(license);

CREATE TABLE IF NOT EXISTS ai_agent_routes (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL CHECK (agent_name IN ('research', 'quest', 'website', 'visual', 'analytics')),
  task TEXT NOT NULL,
  primary_model_id TEXT REFERENCES ai_models(model_id) ON DELETE SET NULL,
  fallback_model_id TEXT REFERENCES ai_models(model_id) ON DELETE SET NULL,
  preferred_runtime TEXT NOT NULL DEFAULT 'local_cpu' CHECK (
    preferred_runtime IN ('local_cpu', 'kaggle_batch', 'colab_batch', 'hf_provider', 'paid_api')
  ),
  max_cost_per_task_usd REAL NOT NULL DEFAULT 0.0,
  require_commercial_license INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  UNIQUE(agent_name, task)
);
CREATE INDEX IF NOT EXISTS idx_ai_routes_agent ON ai_agent_routes(agent_name);

CREATE TABLE IF NOT EXISTS ai_benchmark_runs (
  run_id TEXT PRIMARY KEY,
  model_id TEXT NOT NULL REFERENCES ai_models(model_id) ON DELETE CASCADE,
  suite_name TEXT NOT NULL,
  runtime TEXT NOT NULL,
  tasks_count INTEGER NOT NULL DEFAULT 0,
  quality_score REAL,
  factual_accuracy REAL,
  date_accuracy REAL,
  source_attribution_accuracy REAL,
  origin_evidence_separation REAL,
  hallucination_rate REAL,
  latency_ms REAL,
  throughput_tps REAL,
  peak_ram_mb REAL,
  peak_vram_mb REAL,
  estimated_cost_usd REAL NOT NULL DEFAULT 0.0,
  license_suitable INTEGER,
  raw_results_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT,
  executed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_bench_model ON ai_benchmark_runs(model_id);
CREATE INDEX IF NOT EXISTS idx_ai_bench_exec ON ai_benchmark_runs(executed_at);

CREATE TABLE IF NOT EXISTS ai_provider_configs (
  provider_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  platform TEXT NOT NULL,
  auth_env_var TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  is_paid_tier INTEGER NOT NULL DEFAULT 0,
  paid_inference_approved INTEGER NOT NULL DEFAULT 0,
  monthly_budget_cap_usd REAL NOT NULL DEFAULT 0.0,
  free_quota_note TEXT,
  pricing_note TEXT,
  last_health_check_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_jobs (
  job_id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('kaggle', 'colab', 'local')),
  kernel_slug TEXT NOT NULL,
  agent_name TEXT,
  model_id TEXT REFERENCES ai_models(model_id) ON DELETE SET NULL,
  workload_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('draft', 'queued', 'running', 'complete', 'error', 'cancelled')),
  output_dir TEXT,
  error_message TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  submitted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_jobs(status);

CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  agent_name TEXT NOT NULL,
  model_id TEXT REFERENCES ai_models(model_id) ON DELETE SET NULL,
  provider_id TEXT REFERENCES ai_provider_configs(provider_id) ON DELETE SET NULL,
  task TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  units INTEGER NOT NULL DEFAULT 1,
  latency_ms REAL,
  estimated_cost_usd REAL NOT NULL DEFAULT 0.0,
  status TEXT NOT NULL DEFAULT 'ok',
  notes TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_ai_usage_agent ON ai_usage_logs(agent_name);

CREATE TABLE IF NOT EXISTS rubric_attempts (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  rubric_slug TEXT NOT NULL,
  question_id TEXT NOT NULL,
  is_correct INTEGER NOT NULL,
  answered_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_rubric_attempt_unique ON rubric_attempts(owner_key, question_id);
CREATE INDEX IF NOT EXISTS idx_rubric_attempt_user ON rubric_attempts(user_id);

CREATE TABLE IF NOT EXISTS game_generator_registry (
  generator_id TEXT PRIMARY KEY,
  format TEXT NOT NULL,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'experimental' CHECK (
    status IN ('active', 'disabled', 'experimental')
  ),
  orchestrator_agent TEXT NOT NULL DEFAULT 'quest' CHECK (
    orchestrator_agent IN ('research', 'quest', 'website', 'visual', 'analytics')
  ),
  agent_tasks_json TEXT NOT NULL DEFAULT '[]',
  deterministic INTEGER NOT NULL DEFAULT 1 CHECK (deterministic IN (0, 1)),
  requires_solver INTEGER NOT NULL DEFAULT 0 CHECK (requires_solver IN (0, 1)),
  input_schema_json TEXT NOT NULL DEFAULT '{}',
  output_schema_json TEXT NOT NULL DEFAULT '{}',
  config_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gf_reg_format ON game_generator_registry(format);
CREATE INDEX IF NOT EXISTS idx_gf_reg_status ON game_generator_registry(status);

CREATE TABLE IF NOT EXISTS game_generation_runs (
  run_id TEXT PRIMARY KEY,
  idempotency_key TEXT,
  request_fingerprint TEXT,
  requested_by TEXT NOT NULL,
  format TEXT NOT NULL,
  theme TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'ru' CHECK (language IN ('ru', 'he', 'en')),
  difficulty INTEGER NOT NULL DEFAULT 3 CHECK (difficulty BETWEEN 1 AND 5),
  requested_count INTEGER NOT NULL DEFAULT 1 CHECK (requested_count BETWEEN 1 AND 10),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'running', 'completed', 'failed', 'cancelled')
  ),
  generator_id TEXT NOT NULL REFERENCES game_generator_registry(generator_id) ON DELETE RESTRICT,
  generator_version TEXT NOT NULL,
  model_id TEXT REFERENCES ai_models(model_id) ON DELETE SET NULL,
  runtime TEXT NOT NULL DEFAULT 'local_cpu' CHECK (
    runtime IN ('static_adapter', 'local_cpu', 'kaggle_batch', 'colab_batch', 'hf_provider', 'paid_api')
  ),
  seed TEXT NOT NULL,
  input_snapshot_json TEXT NOT NULL DEFAULT '{}',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  error_code TEXT,
  error_message TEXT
);
CREATE INDEX IF NOT EXISTS idx_gf_runs_status ON game_generation_runs(status);
CREATE INDEX IF NOT EXISTS idx_gf_runs_format_status ON game_generation_runs(format, status);
CREATE INDEX IF NOT EXISTS idx_gf_runs_started_at ON game_generation_runs(started_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_runs_idempotency
  ON game_generation_runs(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS game_generation_candidates (
  candidate_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES game_generation_runs(run_id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  format TEXT NOT NULL,
  title TEXT NOT NULL,
  content_json TEXT NOT NULL,
  answer_key_json TEXT NOT NULL,
  provenance_json TEXT NOT NULL DEFAULT '{}',
  quality_score REAL NOT NULL DEFAULT 0,
  editorial_status TEXT NOT NULL DEFAULT 'generated' CHECK (
    editorial_status IN ('generated', 'validating', 'needs_revision', 'rejected', 'approved')
  ),
  review_note TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gf_cand_run ON game_generation_candidates(run_id);
CREATE INDEX IF NOT EXISTS idx_gf_cand_format_status ON game_generation_candidates(format, editorial_status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_cand_game_version
  ON game_generation_candidates(game_id, version);
CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_cand_run_candidate
  ON game_generation_candidates(run_id, candidate_id);

CREATE TABLE IF NOT EXISTS game_validation_results (
  validation_id TEXT PRIMARY KEY,
  candidate_id TEXT NOT NULL REFERENCES game_generation_candidates(candidate_id) ON DELETE CASCADE,
  validator_name TEXT NOT NULL,
  validator_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('passed', 'failed', 'warning')),
  score REAL NOT NULL DEFAULT 0,
  results_json TEXT NOT NULL DEFAULT '[]',
  blocking_errors_json TEXT NOT NULL DEFAULT '[]',
  warnings_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gf_val_cand_created
  ON game_validation_results(candidate_id, created_at);
CREATE INDEX IF NOT EXISTS idx_gf_val_status ON game_validation_results(status);

CREATE TABLE IF NOT EXISTS game_publications (
  publication_id TEXT PRIMARY KEY,
  idempotency_key TEXT,
  request_fingerprint TEXT,
  candidate_id TEXT NOT NULL REFERENCES game_generation_candidates(candidate_id) ON DELETE RESTRICT,
  game_id TEXT NOT NULL,
  published_version INTEGER NOT NULL CHECK (published_version >= 1),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'published', 'archived', 'unpublished')
  ),
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL,
  unpublished_at TEXT,
  rollback_to_publication_id TEXT REFERENCES game_publications(publication_id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_gf_pub_game_status ON game_publications(game_id, status);
CREATE INDEX IF NOT EXISTS idx_gf_pub_candidate ON game_publications(candidate_id);

CREATE TABLE IF NOT EXISTS audio_assets (
  asset_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  duration_sec REAL CHECK (duration_sec IS NULL OR duration_sec >= 0),
  rights_holder TEXT NOT NULL,
  license_slug TEXT NOT NULL,
  commercial_use_allowed INTEGER CHECK (commercial_use_allowed IS NULL OR commercial_use_allowed IN (0, 1)),
  reproduction_allowed INTEGER NOT NULL DEFAULT 0 CHECK (reproduction_allowed IN (0, 1)),
  territory_restrictions TEXT,
  source_url TEXT,
  provenance_notes TEXT,
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (
    verification_status IN ('verified', 'editorial_reviewed', 'needs_review', 'restricted', 'rejected')
  ),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    publication_status IN ('draft', 'published', 'archived', 'unpublished')
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audio_assets_license ON audio_assets(license_slug);
CREATE INDEX IF NOT EXISTS idx_audio_assets_verification ON audio_assets(verification_status);
CREATE INDEX IF NOT EXISTS idx_audio_assets_publication ON audio_assets(publication_status);
`;

function ensureGameFactoryAdditiveSchema(sqlite: Database.Database): void {
  const ensureCol = (table: string, col: string, ddl: string) => {
    const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
  };
  ensureCol("game_generator_registry", "orchestrator_agent", "orchestrator_agent TEXT NOT NULL DEFAULT 'quest'");
  ensureCol("game_generator_registry", "agent_tasks_json", "agent_tasks_json TEXT NOT NULL DEFAULT '[]'");
  ensureCol("game_generator_registry", "deterministic", "deterministic INTEGER NOT NULL DEFAULT 1");
  ensureCol("game_generator_registry", "requires_solver", "requires_solver INTEGER NOT NULL DEFAULT 0");
  ensureCol("game_generation_runs", "idempotency_key", "idempotency_key TEXT");
  ensureCol("game_generation_runs", "request_fingerprint", "request_fingerprint TEXT");
  ensureCol("game_generation_candidates", "reviewed_at", "reviewed_at TEXT");
  ensureCol("game_publications", "idempotency_key", "idempotency_key TEXT");
  ensureCol("game_publications", "request_fingerprint", "request_fingerprint TEXT");

  sqlite.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_runs_idempotency
      ON game_generation_runs(idempotency_key)
      WHERE idempotency_key IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_pub_active_game
      ON game_publications(game_id)
      WHERE status = 'published';
    CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_pub_idempotency
      ON game_publications(idempotency_key)
      WHERE idempotency_key IS NOT NULL;
  `);
}

function ensureAdminFoundationAdditiveSchema(sqlite: Database.Database): void {
  const ensureCol = (table: string, col: string, ddl: string) => {
    const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === col)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
  };

  ensureCol("users", "status", "status TEXT NOT NULL DEFAULT 'active'");
  ensureCol("users", "last_active_at", "last_active_at TEXT");
  ensureCol("content_audit_logs", "actor_user_id", "actor_user_id TEXT");
  ensureCol("content_audit_logs", "before_json", "before_json TEXT");
  ensureCol("content_audit_logs", "after_json", "after_json TEXT");
  ensureCol("content_audit_logs", "metadata_json", "metadata_json TEXT NOT NULL DEFAULT '{}'");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS admin_roles (
      role_slug TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      description TEXT NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 1 CHECK (is_system IN (0, 1)),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_permissions (
      permission_slug TEXT PRIMARY KEY,
      module TEXT NOT NULL,
      description TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_role_permissions (
      role_slug TEXT NOT NULL REFERENCES admin_roles(role_slug) ON DELETE CASCADE,
      permission_slug TEXT NOT NULL REFERENCES admin_permissions(permission_slug) ON DELETE CASCADE,
      PRIMARY KEY (role_slug, permission_slug)
    );
    CREATE TABLE IF NOT EXISTS admin_user_roles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_slug TEXT NOT NULL REFERENCES admin_roles(role_slug) ON DELETE CASCADE,
      assigned_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_admin_user_roles_pair
      ON admin_user_roles(user_id, role_slug);
    CREATE INDEX IF NOT EXISTS idx_admin_user_roles_user
      ON admin_user_roles(user_id);
    CREATE INDEX IF NOT EXISTS idx_admin_user_roles_role
      ON admin_user_roles(role_slug);
    CREATE INDEX IF NOT EXISTS idx_audit_entity
      ON content_audit_logs(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_audit_actor
      ON content_audit_logs(actor);
    CREATE INDEX IF NOT EXISTS idx_audit_action
      ON content_audit_logs(action);
  `);
}

function ensureAnalyticsRollupAdditiveSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS analytics_daily_rollups (
      day_utc TEXT NOT NULL,
      metric_key TEXT NOT NULL,
      dimension TEXT NOT NULL DEFAULT '',
      value_num REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (day_utc, metric_key, dimension)
    );
    CREATE INDEX IF NOT EXISTS idx_adr_metric_day
      ON analytics_daily_rollups(metric_key, day_utc);

    CREATE TABLE IF NOT EXISTS analytics_daily_activity (
      day_utc TEXT NOT NULL,
      actor_key TEXT NOT NULL,
      actor_type TEXT NOT NULL CHECK (actor_type IN ('user', 'guest', 'visitor')),
      is_new_user INTEGER NOT NULL DEFAULT 0 CHECK (is_new_user IN (0, 1)),
      sessions_started INTEGER NOT NULL DEFAULT 0,
      sessions_completed INTEGER NOT NULL DEFAULT 0,
      answers_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      PRIMARY KEY (day_utc, actor_key)
    );
    CREATE INDEX IF NOT EXISTS idx_ada_type_day
      ON analytics_daily_activity(actor_type, day_utc);
    CREATE INDEX IF NOT EXISTS idx_ada_actor_day
      ON analytics_daily_activity(actor_key, day_utc);

    CREATE INDEX IF NOT EXISTS idx_game_sessions_started_at
      ON game_sessions(started_at);
    CREATE INDEX IF NOT EXISTS idx_game_sessions_status_started
      ON game_sessions(status, started_at);
    CREATE INDEX IF NOT EXISTS idx_game_answers_answered_at
      ON game_answers(answered_at);
    CREATE INDEX IF NOT EXISTS idx_users_created_at
      ON users(created_at);
    CREATE INDEX IF NOT EXISTS idx_analytics_name_created
      ON analytics_events(event_name, created_at);
    CREATE INDEX IF NOT EXISTS idx_persons_ver_pub
      ON persons(verification_status, publication_status);
  `);
}

function ensureUserPreferencesAdditiveSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS user_preferences (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      preferred_formats_json TEXT NOT NULL DEFAULT '[]',
      preferred_epochs_json TEXT NOT NULL DEFAULT '[]',
      preferred_categories_json TEXT NOT NULL DEFAULT '[]',
      preferred_topics_json TEXT NOT NULL DEFAULT '[]',
      daily_task_volume INTEGER NOT NULL DEFAULT 10 CHECK (daily_task_volume IN (5, 10, 15, 20)),
      difficulty_preference INTEGER CHECK (difficulty_preference IS NULL OR difficulty_preference BETWEEN 1 AND 5),
      preferred_language TEXT NOT NULL DEFAULT 'ru' CHECK (preferred_language IN ('ru', 'en', 'he')),
      frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekdays', 'weekends', '3x_week', 'weekly', 'custom')),
      delivery_time_utc TEXT,
      timezone TEXT NOT NULL DEFAULT 'UTC',
      repeat_mode TEXT NOT NULL DEFAULT 'no_repeats' CHECK (repeat_mode IN ('no_repeats', 'allow_review', 'spaced_repetition')),
      notification_channels_json TEXT NOT NULL DEFAULT '[]',
      subscription_status TEXT NOT NULL DEFAULT 'not_configured' CHECK (subscription_status IN ('not_configured', 'active', 'paused', 'cancelled')),
      updated_at TEXT NOT NULL
    );
  `);

  // Forward-upgrade existing local SQLite tables created with pre-0010 CHECK constraint
  const ddlRow = sqlite
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user_preferences'`)
    .get() as { sql?: string } | undefined;
  if (ddlRow?.sql && !ddlRow.sql.includes("'3x_week'")) {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS user_preferences_v2 (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        preferred_formats_json TEXT NOT NULL DEFAULT '[]',
        preferred_epochs_json TEXT NOT NULL DEFAULT '[]',
        preferred_categories_json TEXT NOT NULL DEFAULT '[]',
        preferred_topics_json TEXT NOT NULL DEFAULT '[]',
        daily_task_volume INTEGER NOT NULL DEFAULT 10 CHECK (daily_task_volume IN (5, 10, 15, 20)),
        difficulty_preference INTEGER CHECK (difficulty_preference IS NULL OR difficulty_preference BETWEEN 1 AND 5),
        preferred_language TEXT NOT NULL DEFAULT 'ru' CHECK (preferred_language IN ('ru', 'en', 'he')),
        frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekdays', 'weekends', '3x_week', 'weekly', 'custom')),
        delivery_time_utc TEXT,
        timezone TEXT NOT NULL DEFAULT 'UTC',
        repeat_mode TEXT NOT NULL DEFAULT 'no_repeats' CHECK (repeat_mode IN ('no_repeats', 'allow_review', 'spaced_repetition')),
        notification_channels_json TEXT NOT NULL DEFAULT '[]',
        subscription_status TEXT NOT NULL DEFAULT 'not_configured' CHECK (subscription_status IN ('not_configured', 'active', 'paused', 'cancelled')),
        updated_at TEXT NOT NULL
      );
      INSERT INTO user_preferences_v2 (
        user_id, preferred_formats_json, preferred_epochs_json, preferred_categories_json,
        preferred_topics_json, daily_task_volume, difficulty_preference, preferred_language,
        frequency, delivery_time_utc, timezone, repeat_mode, notification_channels_json,
        subscription_status, updated_at
      )
      SELECT
        user_id, preferred_formats_json, preferred_epochs_json, preferred_categories_json,
        preferred_topics_json, daily_task_volume, difficulty_preference, preferred_language,
        frequency, delivery_time_utc, timezone, repeat_mode, notification_channels_json,
        subscription_status, updated_at
      FROM user_preferences;
      DROP TABLE user_preferences;
      ALTER TABLE user_preferences_v2 RENAME TO user_preferences;
    `);
  }

  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_user_pref_status
      ON user_preferences(subscription_status);
    CREATE INDEX IF NOT EXISTS idx_game_answers_person_id
      ON game_answers(person_id);
    CREATE INDEX IF NOT EXISTS idx_game_answers_session_correct
      ON game_answers(session_id, is_correct);
    CREATE INDEX IF NOT EXISTS idx_game_sessions_user_started
      ON game_sessions(user_id, started_at);
    CREATE INDEX IF NOT EXISTS idx_user_collection_user_id
      ON user_collection(user_id);
  `);
}

function ensureGameAnalyticsAdditiveSchema(sqlite: Database.Database): void {
  const cols = sqlite.prepare(`PRAGMA table_info(game_sessions)`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "last_activity_at")) {
    sqlite.exec(`ALTER TABLE game_sessions ADD COLUMN last_activity_at TEXT`);
  }
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_game_sessions_mode_status
      ON game_sessions(mode, status);
    CREATE INDEX IF NOT EXISTS idx_rubric_attempt_slug
      ON rubric_attempts(rubric_slug, is_correct);
    CREATE INDEX IF NOT EXISTS idx_game_answers_qid
      ON game_answers(question_id, is_correct);
    CREATE INDEX IF NOT EXISTS idx_analytics_mode_event
      ON analytics_events(mode, event_name, created_at);
  `);
}

function ensureModerationFactcheckAdditiveSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS content_reports (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      message TEXT NOT NULL,
      reporter_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_note TEXT,
      resolved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      resolved_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_content_reports_status_created
      ON content_reports(status, created_at);
    CREATE INDEX IF NOT EXISTS idx_content_reports_entity
      ON content_reports(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS moderation_reviews (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      reviewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      reviewer_name TEXT NOT NULL,
      decision TEXT NOT NULL,
      comment TEXT,
      review_duration_ms INTEGER,
      errors_detected_count INTEGER NOT NULL DEFAULT 0,
      is_post_publication INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mod_reviews_entity
      ON moderation_reviews(entity_type, entity_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_mod_reviews_reviewer
      ON moderation_reviews(reviewer_user_id, created_at);

    CREATE TABLE IF NOT EXISTS historical_sources (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'archive',
      citation TEXT NOT NULL,
      url TEXT,
      verification_status TEXT NOT NULL DEFAULT 'pending',
      ai_confidence_note TEXT,
      added_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      verified_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      verified_by_name TEXT,
      verified_at TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_hist_sources_entity
      ON historical_sources(entity_type, entity_id);
    CREATE INDEX IF NOT EXISTS idx_hist_sources_status
      ON historical_sources(verification_status, updated_at);
  `);
}

function ensureDailyQuestAdditiveSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS daily_quest_packages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_utc TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'generated',
      config_snapshot_json TEXT NOT NULL DEFAULT '{}',
      items_json TEXT NOT NULL DEFAULT '[]',
      server_answer_key_json TEXT NOT NULL DEFAULT '{}',
      answers_json TEXT NOT NULL DEFAULT '{}',
      total_tasks INTEGER NOT NULL DEFAULT 0,
      completed_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      shortfall_count INTEGER NOT NULL DEFAULT 0,
      shortfall_reason TEXT,
      created_at TEXT NOT NULL,
      opened_at TEXT,
      completed_at TEXT,
      UNIQUE(user_id, day_utc)
    );
    CREATE INDEX IF NOT EXISTS idx_dq_pkg_day_status
      ON daily_quest_packages(day_utc, status);
    CREATE INDEX IF NOT EXISTS idx_dq_pkg_user_created
      ON daily_quest_packages(user_id, created_at);

    CREATE TABLE IF NOT EXISTS daily_quest_delivery_logs (
      id TEXT PRIMARY KEY,
      package_id TEXT REFERENCES daily_quest_packages(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_dq_delivery_user
      ON daily_quest_delivery_logs(user_id, created_at);

    CREATE TABLE IF NOT EXISTS daily_challenge_exclusions (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      excluded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_dq_excl_entity
      ON daily_challenge_exclusions(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS notification_drafts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      campaign_type TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      target_segment TEXT,
      target_format TEXT,
      target_language TEXT,
      target_knowledge_level TEXT,
      target_interest TEXT,
      estimated_audience_count INTEGER,
      status TEXT NOT NULL DEFAULT 'draft',
      respects_consent INTEGER NOT NULL DEFAULT 1,
      auto_send_enabled INTEGER NOT NULL DEFAULT 0,
      created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notif_drafts_status
      ON notification_drafts(status, updated_at);
  `);
}

function ensureReportsSystemHealthAdditiveSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS saved_report_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      report_type TEXT NOT NULL,
      export_format TEXT NOT NULL DEFAULT 'csv',
      filters_json TEXT NOT NULL DEFAULT '{}',
      created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_saved_reports_type
      ON saved_report_configs(report_type, updated_at);

    CREATE TABLE IF NOT EXISTS system_health_events (
      id TEXT PRIMARY KEY,
      component TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      code TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sys_health_comp_created
      ON system_health_events(component, created_at);
    CREATE INDEX IF NOT EXISTS idx_sys_health_severity
      ON system_health_events(severity, created_at);
  `);
}

function ensureUnifiedXpMonthlyWheelAdditiveSchema(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS monthly_wheel_attempts (
      id TEXT PRIMARY KEY,
      owner_key TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      guest_token TEXT,
      year_month TEXT NOT NULL,
      session_id TEXT,
      status TEXT NOT NULL DEFAULT 'started',
      won INTEGER NOT NULL DEFAULT 0 CHECK (won IN (0, 1)),
      prize_granted INTEGER NOT NULL DEFAULT 0 CHECK (prize_granted IN (0, 1)),
      bonus_xp INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      UNIQUE(owner_key, year_month)
    );
    CREATE INDEX IF NOT EXISTS idx_monthly_wheel_user_month
      ON monthly_wheel_attempts(user_id, year_month);
    CREATE INDEX IF NOT EXISTS idx_monthly_wheel_session
      ON monthly_wheel_attempts(session_id);

    CREATE TABLE IF NOT EXISTS user_entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      source TEXT NOT NULL,
      year_month TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'granted',
      granted_at TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      UNIQUE(user_id, kind, year_month)
    );
    CREATE INDEX IF NOT EXISTS idx_user_entitlements_user
      ON user_entitlements(user_id, status);
  `);
}

function ensureCatalogReadIndexes(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE INDEX IF NOT EXISTS idx_persons_pub_era ON persons(publication_status, era);
    CREATE INDEX IF NOT EXISTS idx_persons_pub_category ON persons(publication_status, primary_category);
    CREATE INDEX IF NOT EXISTS idx_persons_pub_difficulty ON persons(publication_status, quiz_difficulty);
    CREATE INDEX IF NOT EXISTS idx_persons_pub_name ON persons(publication_status, full_name);
    CREATE INDEX IF NOT EXISTS idx_meta_era_sort ON person_game_metadata(era_sort_year, person_id);
    CREATE INDEX IF NOT EXISTS idx_meta_rarity ON person_game_metadata(card_rarity);
    CREATE INDEX IF NOT EXISTS idx_riddles_pub_person ON riddles(publication_status, person_id);
    CREATE INDEX IF NOT EXISTS idx_visual_pub_status ON visual_assets(publication_status);
    CREATE INDEX IF NOT EXISTS idx_visual_pub_ready ON visual_assets(publication_status, readiness_status);
  `);
}

function ensureDailyQuestAnswersAdditiveSchema(sqlite: Database.Database): void {
  const cols = sqlite.prepare(`PRAGMA table_info(user_preferences)`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "custom_days_json")) {
    sqlite.exec(`ALTER TABLE user_preferences ADD COLUMN custom_days_json TEXT NOT NULL DEFAULT '[]'`);
  }
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS daily_quest_answers (
      id TEXT PRIMARY KEY,
      package_id TEXT NOT NULL REFERENCES daily_quest_packages(id) ON DELETE CASCADE,
      task_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      riddle_id TEXT NOT NULL,
      person_id TEXT,
      selected_index INTEGER NOT NULL CHECK (selected_index >= 0),
      server_is_correct INTEGER NOT NULL CHECK (server_is_correct IN (0, 1)),
      answered_at TEXT NOT NULL,
      UNIQUE(package_id, task_id)
    );
    CREATE INDEX IF NOT EXISTS idx_dq_ans_user_answered
      ON daily_quest_answers(user_id, answered_at);
    CREATE INDEX IF NOT EXISTS idx_dq_ans_riddle_user
      ON daily_quest_answers(riddle_id, user_id);
  `);
}

declare global {
  // eslint-disable-next-line no-var
  var __jhqSqlite: Database.Database | undefined;
  // eslint-disable-next-line no-var
  var __jhqLocalDb: DrizzleD1Database<typeof schema> | undefined;
}

export function getSqlite(): Database.Database {
  if (!globalThis.__jhqSqlite) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const req = createRequire(import.meta.url);
    const BetterSqlite3 = req("better-sqlite3") as typeof Database;
    const sqlite = new BetterSqlite3(DB_PATH);
    sqlite.exec(SCHEMA_SQL);
    ensureGameFactoryAdditiveSchema(sqlite);
    ensureAdminFoundationAdditiveSchema(sqlite);
    ensureAnalyticsRollupAdditiveSchema(sqlite);
    ensureUserPreferencesAdditiveSchema(sqlite);
    ensureGameAnalyticsAdditiveSchema(sqlite);
    ensureModerationFactcheckAdditiveSchema(sqlite);
    ensureDailyQuestAdditiveSchema(sqlite);
    ensureReportsSystemHealthAdditiveSchema(sqlite);
    ensureDailyQuestAnswersAdditiveSchema(sqlite);
    ensureUnifiedXpMonthlyWheelAdditiveSchema(sqlite);
    ensureCatalogReadIndexes(sqlite);
    globalThis.__jhqSqlite = sqlite;
  }
  return globalThis.__jhqSqlite;
}

export function getDb(): DrizzleD1Database<typeof schema> {
  const forceLocalSqlite =
    process.env.NODE_ENV !== "production" && process.env.JHQ_FORCE_SQLITE === "1";

  if (!forceLocalSqlite) {
    try {
      const ctx = getCloudflareContext();
      const d1 = (ctx?.env as { DB?: Parameters<typeof drizzleD1>[0] } | undefined)?.DB;
      if (d1) {
        return drizzleD1(d1, { schema });
      }
    } catch {
      // Not inside a Cloudflare Workers request context — fall back to local SQLite.
    }
  }

  if (!globalThis.__jhqLocalDb) {
    const req = createRequire(import.meta.url);
    const { drizzle: drizzleSqlite } = req("drizzle-orm/better-sqlite3") as {
      drizzle: (client: Database.Database, config: { schema: typeof schema }) => unknown;
    };
    globalThis.__jhqLocalDb = drizzleSqlite(getSqlite(), { schema }) as DrizzleD1Database<typeof schema>;
  }
  return globalThis.__jhqLocalDb;
}

export const db: DrizzleD1Database<typeof schema> = new Proxy(
  {} as DrizzleD1Database<typeof schema>,
  {
    get(_target, prop) {
      const active = getDb();
      const value = Reflect.get(active, prop, active);
      return typeof value === "function" ? value.bind(active) : value;
    },
  }
);
export * from "./schema";
