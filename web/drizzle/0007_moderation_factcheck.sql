-- Migration 0007: Moderation & Historical Fact Checking (PR 7)
-- Additive Cloudflare D1-compatible migration. No BEGIN/COMMIT wrappers.
-- Separates human historical verification & primary sources from AI confidence
-- and automated solver checks.

CREATE TABLE IF NOT EXISTS content_reports (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,            -- person | riddle | visual | audio | game_candidate | crossword | quiz
  entity_id TEXT NOT NULL,
  reason TEXT NOT NULL,                 -- factual_error | typo | translation | broken_media | inappropriate | duplicate | other
  message TEXT NOT NULL,
  reporter_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open',  -- open | triaged | resolved | dismissed
  resolution_note TEXT,
  resolved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_content_reports_status_created
  ON content_reports(status, created_at);
CREATE INDEX IF NOT EXISTS idx_content_reports_entity
  ON content_reports(entity_type, entity_id);

CREATE TABLE IF NOT EXISTS moderation_reviews (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,            -- person | riddle | visual | audio | game_candidate | content_report
  entity_id TEXT NOT NULL,
  reviewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewer_name TEXT NOT NULL,
  decision TEXT NOT NULL,               -- approved | revision_requested | rejected | commented | error_flagged | post_pub_correction
  comment TEXT,
  review_duration_ms INTEGER,
  errors_detected_count INTEGER NOT NULL DEFAULT 0,
  is_post_publication INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mod_reviews_entity
  ON moderation_reviews(entity_type, entity_id, created_at);
CREATE INDEX IF NOT EXISTS idx_mod_reviews_reviewer
  ON moderation_reviews(reviewer_user_id, created_at);

CREATE TABLE IF NOT EXISTS historical_sources (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,            -- person | riddle | visual | audio | game_candidate | cultural_term
  entity_id TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'archive', -- archive | encyclopedia | primary_source | academic | museum | oral_history | web
  citation TEXT NOT NULL,
  url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending', -- pending | verified | disputed | rejected
  ai_confidence_note TEXT,              -- Informational ONLY; never grants verification
  added_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_by_name TEXT,
  verified_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hist_sources_entity
  ON historical_sources(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_hist_sources_status
  ON historical_sources(verification_status, updated_at);
