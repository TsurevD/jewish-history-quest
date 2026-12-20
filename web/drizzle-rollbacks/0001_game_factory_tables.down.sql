-- ============================================================================
-- Migration 0001 ROLLBACK (DESTRUCTIVE — drops all Game Factory tables only)
-- NEVER run against a database containing valuable production data without
-- explicit approval and a verified backup / Cloudflare D1 Time Travel point.
-- Existing 24 core tables hold zero FKs to these tables and stay untouched.
-- ============================================================================

DROP TABLE IF EXISTS game_publications;
DROP TABLE IF EXISTS game_validation_results;
DROP TABLE IF EXISTS game_generation_candidates;
DROP TABLE IF EXISTS game_generation_runs;
DROP TABLE IF EXISTS game_generator_registry;
