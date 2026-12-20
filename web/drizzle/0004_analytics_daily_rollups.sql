-- ============================================================================
-- Migration 0004: Analytics Daily Rollups, Pseudonymous Activity & Indexes
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Zero destructive changes. Do NOT wrap in BEGIN/COMMIT — D1 wraps atomically.
-- Designed to eliminate unfiltered full-table scans on D1 free-tier quotas.
-- ============================================================================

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

-- Pseudonymous per-day activity table (hashed actor_key: u:<hash>, g:<hash>, v:<hash>)
-- Stores NO emails, NO IP addresses, NO raw user agents, NO browser fingerprints.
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

-- Additive covering indexes on existing core tables to avoid full-table scans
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
