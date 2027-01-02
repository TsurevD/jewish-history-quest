-- ============================================================================
-- Migration 0014: Pro and Quiz Night offer requests
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Do NOT apply this migration to the live D1 database until Dan asks.
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

CREATE TABLE IF NOT EXISTS offer_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('pro', 'quiz_night')),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  organization TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_offer_requests_created
  ON offer_requests(created_at);
CREATE INDEX IF NOT EXISTS idx_offer_requests_kind_created
  ON offer_requests(kind, created_at);
