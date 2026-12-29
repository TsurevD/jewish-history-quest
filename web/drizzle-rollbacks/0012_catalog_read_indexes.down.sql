-- ============================================================================
-- Migration 0012 ROLLBACK — drop catalog read indexes only
-- ============================================================================

DROP INDEX IF EXISTS idx_persons_pub_era;
DROP INDEX IF EXISTS idx_persons_pub_category;
DROP INDEX IF EXISTS idx_persons_pub_difficulty;
DROP INDEX IF EXISTS idx_persons_pub_name;
DROP INDEX IF EXISTS idx_meta_era_sort;
DROP INDEX IF EXISTS idx_meta_rarity;
DROP INDEX IF EXISTS idx_riddles_pub_person;
DROP INDEX IF EXISTS idx_visual_pub_status;
DROP INDEX IF EXISTS idx_visual_pub_ready;
