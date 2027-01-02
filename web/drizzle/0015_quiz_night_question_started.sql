-- ============================================================================
-- Migration 0015: Quiz Night question start time and team marks
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Do NOT apply this migration to the live D1 database until Dan asks.
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

ALTER TABLE quiz_night_rooms ADD COLUMN question_started_at TEXT;
ALTER TABLE quiz_night_teams ADD COLUMN color TEXT;
ALTER TABLE quiz_night_teams ADD COLUMN emblem TEXT;
