-- Migration 0008: Personal Game Director, Daily Quest Packages, Exclusions & Campaign Drafts (PR 8B/8C)
-- Additive Cloudflare D1-compatible migration. No BEGIN/COMMIT wrappers.
-- Stores server-only answer keys separately from public task items.
-- Notification drafts NEVER auto-send (`auto_send_enabled = 0`).

CREATE TABLE IF NOT EXISTS daily_quest_packages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_utc TEXT NOT NULL,                    -- YYYY-MM-DD
  status TEXT NOT NULL DEFAULT 'generated', -- generated | opened | in_progress | completed | expired
  config_snapshot_json TEXT NOT NULL DEFAULT '{}',
  items_json TEXT NOT NULL DEFAULT '[]',    -- Public items ONLY (no correct answers!)
  server_answer_key_json TEXT NOT NULL DEFAULT '{}', -- SERVER-ONLY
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
  channel TEXT NOT NULL,                    -- in_app | email | telegram | push
  status TEXT NOT NULL,                     -- recorded_in_app | skipped_no_consent | draft_only | failed
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dq_delivery_user
  ON daily_quest_delivery_logs(user_id, created_at);

CREATE TABLE IF NOT EXISTS daily_challenge_exclusions (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,                -- person | riddle | game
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
  campaign_type TEXT NOT NULL,              -- daily_challenge | weekly_summary | new_game | new_crossword | reactivation | personalized_learning
  channel TEXT NOT NULL DEFAULT 'in_app',   -- in_app | email | telegram | push
  target_segment TEXT,
  target_format TEXT,
  target_language TEXT,
  target_knowledge_level TEXT,
  target_interest TEXT,
  estimated_audience_count INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',     -- draft | awaiting_approval | approved_manual_only | cancelled
  respects_consent INTEGER NOT NULL DEFAULT 1,
  auto_send_enabled INTEGER NOT NULL DEFAULT 0, -- Safety invariant: always 0 until explicit delivery integration
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notif_drafts_status
  ON notification_drafts(status, updated_at);
