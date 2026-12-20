-- ============================================================================
-- Migration 0006: Game Analytics Indexes & Session Activity Heartbeat (PR 4)
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Zero destructive changes. Do NOT wrap in BEGIN/COMMIT — D1 wraps atomically.
-- ============================================================================

-- Additive heartbeat column for abandoned/in-progress session duration tracking
ALTER TABLE game_sessions ADD COLUMN last_activity_at TEXT;

-- Additive covering indexes for Game Analytics & Outlier queries
CREATE INDEX IF NOT EXISTS idx_game_sessions_mode_status
  ON game_sessions(mode, status);
CREATE INDEX IF NOT EXISTS idx_rubric_attempt_slug
  ON rubric_attempts(rubric_slug, is_correct);
CREATE INDEX IF NOT EXISTS idx_game_answers_qid
  ON game_answers(question_id, is_correct);
CREATE INDEX IF NOT EXISTS idx_analytics_mode_event
  ON analytics_events(mode, event_name, created_at);
