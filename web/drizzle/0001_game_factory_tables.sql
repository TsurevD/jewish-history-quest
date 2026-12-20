-- ============================================================================
-- Migration 0001: JHQ Game Factory Persistence Tables
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Existing 24 tables are untouched. References ai_models(model_id).
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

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
CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_pub_active_game
  ON game_publications(game_id)
  WHERE status = 'published';
CREATE UNIQUE INDEX IF NOT EXISTS uq_gf_pub_idempotency
  ON game_publications(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
