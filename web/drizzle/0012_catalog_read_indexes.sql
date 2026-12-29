-- ============================================================================
-- Migration 0012: Catalog / publication read indexes for D1 rows-read reduction
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_persons_pub_era
  ON persons(publication_status, era);
CREATE INDEX IF NOT EXISTS idx_persons_pub_category
  ON persons(publication_status, primary_category);
CREATE INDEX IF NOT EXISTS idx_persons_pub_difficulty
  ON persons(publication_status, quiz_difficulty);
CREATE INDEX IF NOT EXISTS idx_persons_pub_name
  ON persons(publication_status, full_name);

CREATE INDEX IF NOT EXISTS idx_meta_era_sort
  ON person_game_metadata(era_sort_year, person_id);
CREATE INDEX IF NOT EXISTS idx_meta_rarity
  ON person_game_metadata(card_rarity);

CREATE INDEX IF NOT EXISTS idx_riddles_pub_person
  ON riddles(publication_status, person_id);

CREATE INDEX IF NOT EXISTS idx_visual_pub_status
  ON visual_assets(publication_status);
CREATE INDEX IF NOT EXISTS idx_visual_pub_ready
  ON visual_assets(publication_status, readiness_status);
