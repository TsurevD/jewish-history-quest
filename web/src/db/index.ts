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
`;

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
    globalThis.__jhqSqlite = sqlite;
  }
  return globalThis.__jhqSqlite;
}

export function getDb(): DrizzleD1Database<typeof schema> {
  try {
    const ctx = getCloudflareContext();
    const d1 = (ctx?.env as { DB?: Parameters<typeof drizzleD1>[0] } | undefined)?.DB;
    if (d1) {
      return drizzleD1(d1, { schema });
    }
  } catch {
    // Not inside a Cloudflare Workers request context — fall back to local SQLite.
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
