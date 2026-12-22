-- ============================================================================
-- Migration 0012: Unified XP settings, monthly «Поле чудес» attempts, Pro entitlements
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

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
