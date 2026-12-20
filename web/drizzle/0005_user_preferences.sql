-- ============================================================================
-- Migration 0005: User Preferences Foundation (My Daily Quest PR 8A prep)
--                 + Indexed Learning & Profile Query Indexes (PR 3)
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Zero destructive changes. Do NOT wrap in BEGIN/COMMIT — D1 wraps atomically.
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferred_formats_json TEXT NOT NULL DEFAULT '[]',
  preferred_epochs_json TEXT NOT NULL DEFAULT '[]',
  preferred_categories_json TEXT NOT NULL DEFAULT '[]',
  preferred_topics_json TEXT NOT NULL DEFAULT '[]',
  daily_task_volume INTEGER NOT NULL DEFAULT 10 CHECK (daily_task_volume IN (5, 10, 15, 20)),
  difficulty_preference INTEGER CHECK (difficulty_preference IS NULL OR difficulty_preference BETWEEN 1 AND 5),
  preferred_language TEXT NOT NULL DEFAULT 'ru' CHECK (preferred_language IN ('ru', 'en', 'he')),
  frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekdays', 'weekends', 'weekly', 'custom')),
  delivery_time_utc TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  repeat_mode TEXT NOT NULL DEFAULT 'no_repeats' CHECK (repeat_mode IN ('no_repeats', 'allow_review', 'spaced_repetition')),
  notification_channels_json TEXT NOT NULL DEFAULT '[]',
  subscription_status TEXT NOT NULL DEFAULT 'not_configured' CHECK (subscription_status IN ('not_configured', 'active', 'paused', 'cancelled')),
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_pref_status
  ON user_preferences(subscription_status);

-- Additive covering indexes for Users & Intelligence (zero full-table scans)
CREATE INDEX IF NOT EXISTS idx_game_answers_person_id
  ON game_answers(person_id);
CREATE INDEX IF NOT EXISTS idx_game_answers_session_correct
  ON game_answers(session_id, is_correct);
CREATE INDEX IF NOT EXISTS idx_game_sessions_user_started
  ON game_sessions(user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_user_collection_user_id
  ON user_collection(user_id);
