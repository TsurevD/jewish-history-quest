-- ============================================================================
-- Migration 0011: Normalized Daily Quest Answers (M5) & Custom Schedule Days (M1)
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- Note: ALTER TABLE ADD COLUMN must run via d1_migrations (not re-run manually).
-- ============================================================================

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

-- Custom weekday cadence array (JSON integers 0=Sun..6=Sat) for frequency='custom'
ALTER TABLE user_preferences ADD COLUMN custom_days_json TEXT NOT NULL DEFAULT '[]';
