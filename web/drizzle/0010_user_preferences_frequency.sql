-- ============================================================================
-- Migration 0010: Align user_preferences.frequency CHECK constraint (H1 P0)
-- Dialect: SQLite 3 / Cloudflare D1 (forward-only, preserves all existing rows)
-- Do NOT edit 0005_user_preferences.sql (assumed potentially applied).
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
--
-- Canonical frequency vocabulary:
--   'daily'    — every day
--   'weekdays' — Mon-Fri
--   'weekends' — Sat-Sun
--   '3x_week'  — 3 times per week (distinct from once-weekly!)
--   'weekly'   — once per week (preserved from 0005)
--   'custom'   — custom schedule (preserved from 0005)
--
-- SQLite cannot alter a CHECK constraint in place; rebuild table safely.
-- Verified zero other tables hold foreign keys referencing user_preferences.
-- ============================================================================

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
  user_id,
  preferred_formats_json,
  preferred_epochs_json,
  preferred_categories_json,
  preferred_topics_json,
  daily_task_volume,
  difficulty_preference,
  preferred_language,
  frequency,
  delivery_time_utc,
  timezone,
  repeat_mode,
  notification_channels_json,
  subscription_status,
  updated_at
)
SELECT
  user_id,
  preferred_formats_json,
  preferred_epochs_json,
  preferred_categories_json,
  preferred_topics_json,
  daily_task_volume,
  difficulty_preference,
  preferred_language,
  frequency,
  delivery_time_utc,
  timezone,
  repeat_mode,
  notification_channels_json,
  subscription_status,
  updated_at
FROM user_preferences;

DROP TABLE user_preferences;

ALTER TABLE user_preferences_v2 RENAME TO user_preferences;

CREATE INDEX IF NOT EXISTS idx_user_pref_status
  ON user_preferences(subscription_status);
