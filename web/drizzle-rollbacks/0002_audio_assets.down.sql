-- ============================================================================
-- Migration 0002 ROLLBACK (DESTRUCTIVE — drops audio_assets only)
-- NEVER run against production data without verified backup & approval.
-- ============================================================================

DROP TABLE IF EXISTS audio_assets;
