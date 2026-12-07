-- ============================================================================
-- JEWISH HISTORY QUEST — SHARED OPEN AI MODEL REGISTRY SCHEMA
-- Dialect: SQLite (web/var/jhq.db) — 1:1 portable to PostgreSQL/Supabase
-- Additive only: never alters existing Research, Quest, Visual, or Analytics tables.
-- ============================================================================

CREATE TABLE IF NOT EXISTS ai_models (
  model_id TEXT PRIMARY KEY,                              -- e.g. hf:Qwen/Qwen3-8B
  model_name TEXT NOT NULL,
  source_platform TEXT NOT NULL CHECK (source_platform IN ('huggingface', 'kaggle', 'local', 'other')),
  repository_url TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('language', 'research', 'visual', 'analytics')),
  model_task TEXT NOT NULL,                               -- primary task slug
  tasks_json TEXT NOT NULL DEFAULT '[]',                  -- all supported tasks
  architecture TEXT,
  framework TEXT,                                         -- transformers | gguf | onnx | diffusers | lightgbm | paddleocr
  license TEXT NOT NULL DEFAULT 'unknown',                -- SPDX or custom license slug
  commercial_use_allowed INTEGER,                         -- 1=yes, 0=no, NULL=requires human/legal check
  license_notes TEXT,
  parameter_count_b REAL,                                 -- parameters in billions (nullable for tabular/classical)
  context_length INTEGER,
  quantization TEXT DEFAULT 'none',                       -- fp16 | bf16 | fp8 | int8 | q4_k_m | none
  required_ram_gb REAL,
  required_vram_gb REAL,                                  -- 0 = CPU-viable
  disk_size_gb REAL,
  supported_languages_json TEXT NOT NULL DEFAULT '[]',
  api_available INTEGER NOT NULL DEFAULT 0,               -- 1 if reachable via hosted/HF Inference Providers
  providers_json TEXT NOT NULL DEFAULT '[]',              -- e.g. ["together","fireworks","fal"]
  local_exec_available INTEGER NOT NULL DEFAULT 0,        -- 1 if viable on current local host
  kaggle_compatible INTEGER NOT NULL DEFAULT 0,           -- 1 if viable on Kaggle T4 x2 (32GB) / TPU v5e-8 batch
  colab_compatible INTEGER NOT NULL DEFAULT 0,
  pricing_model TEXT NOT NULL DEFAULT 'unknown' CHECK (
    pricing_model IN ('free_local', 'free_quota_batch', 'pay_per_token', 'pay_per_image', 'hybrid', 'unknown')
  ),
  estimated_cost_json TEXT NOT NULL DEFAULT '{}',         -- never assume free merely because weights are open
  downloads_count INTEGER NOT NULL DEFAULT 0,
  likes_count INTEGER NOT NULL DEFAULT 0,
  upstream_updated_at TEXT,
  benchmark_results_json TEXT NOT NULL DEFAULT '{}',      -- latest rolled-up benchmark summary
  evaluation_status TEXT NOT NULL DEFAULT 'discovered' CHECK (
    evaluation_status IN ('discovered', 'shortlisted', 'benchmarked', 'approved', 'restricted', 'deprecated')
  ),
  requires_human_review INTEGER NOT NULL DEFAULT 1,       -- historical identity claims always require human review
  is_enabled INTEGER NOT NULL DEFAULT 1,
  last_checked_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_models_platform ON ai_models(source_platform);
CREATE INDEX IF NOT EXISTS idx_ai_models_category ON ai_models(category);
CREATE INDEX IF NOT EXISTS idx_ai_models_task ON ai_models(model_task);
CREATE INDEX IF NOT EXISTS idx_ai_models_status ON ai_models(evaluation_status);
CREATE INDEX IF NOT EXISTS idx_ai_models_license ON ai_models(license);
CREATE INDEX IF NOT EXISTS idx_ai_models_downloads ON ai_models(downloads_count DESC);

-- Routing profiles for the 5 platform agents
CREATE TABLE IF NOT EXISTS ai_agent_routes (
  id TEXT PRIMARY KEY,                                    -- e.g. research:embeddings
  agent_name TEXT NOT NULL CHECK (
    agent_name IN ('research', 'quest', 'website', 'visual', 'analytics')
  ),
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

-- Immutable benchmark run history from the Model Testing Lab
CREATE TABLE IF NOT EXISTS ai_benchmark_runs (
  run_id TEXT PRIMARY KEY,
  model_id TEXT NOT NULL REFERENCES ai_models(model_id) ON DELETE CASCADE,
  suite_name TEXT NOT NULL,
  runtime TEXT NOT NULL,                                  -- heuristic_baseline | local_cpu | kaggle_batch | hf_provider
  tasks_count INTEGER NOT NULL DEFAULT 0,
  quality_score REAL,                                     -- 0..100
  factual_accuracy REAL,                                  -- 0..100
  date_accuracy REAL,                                     -- 0..100
  source_attribution_accuracy REAL,                       -- 0..100
  origin_evidence_separation REAL,                        -- 0..100 (evidence vs assumption + negative trap)
  hallucination_rate REAL,                                -- 0..100 (lower is better)
  latency_ms REAL,
  throughput_tps REAL,
  peak_ram_mb REAL,
  peak_vram_mb REAL,
  estimated_cost_usd REAL NOT NULL DEFAULT 0.0,
  license_suitable INTEGER,                               -- 1=yes, 0=no, NULL=review
  raw_results_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT,
  executed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_bench_model ON ai_benchmark_runs(model_id);
CREATE INDEX IF NOT EXISTS idx_ai_bench_exec ON ai_benchmark_runs(executed_at DESC);

-- Provider configuration & safety switches (NEVER stores raw API keys!)
CREATE TABLE IF NOT EXISTS ai_provider_configs (
  provider_id TEXT PRIMARY KEY,                           -- huggingface_hub | hf_inference_providers | kaggle_api | local_transformers | local_ollama
  display_name TEXT NOT NULL,
  platform TEXT NOT NULL,
  auth_env_var TEXT,                                      -- env var or file path hint, NEVER actual secret
  is_enabled INTEGER NOT NULL DEFAULT 1,
  is_paid_tier INTEGER NOT NULL DEFAULT 0,
  paid_inference_approved INTEGER NOT NULL DEFAULT 0,     -- explicit admin approval required before paid calls
  monthly_budget_cap_usd REAL NOT NULL DEFAULT 0.0,
  free_quota_note TEXT,
  pricing_note TEXT,
  last_health_check_at TEXT,
  updated_at TEXT NOT NULL
);

-- Async Kaggle / Colab batch notebook job tracking (notebooks are NOT permanent API servers)
CREATE TABLE IF NOT EXISTS ai_jobs (
  job_id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('kaggle', 'colab', 'local')),
  kernel_slug TEXT NOT NULL,
  agent_name TEXT,
  model_id TEXT REFERENCES ai_models(model_id) ON DELETE SET NULL,
  workload_type TEXT NOT NULL,                            -- benchmark | batch_nlp | batch_image | dataset_prep
  status TEXT NOT NULL DEFAULT 'queued' CHECK (
    status IN ('draft', 'queued', 'running', 'complete', 'error', 'cancelled')
  ),
  output_dir TEXT,
  error_message TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  submitted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_jobs_status ON ai_jobs(status);

-- Usage & cost monitoring log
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

CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_agent ON ai_usage_logs(agent_name);
