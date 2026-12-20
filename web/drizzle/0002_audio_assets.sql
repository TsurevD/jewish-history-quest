-- ============================================================================
-- Migration 0002: Audio Assets Rights & Provenance Table (Tier 4 / Music Quiz)
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Blocks unauthorized audio distribution/generation until rights are verified.
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

CREATE TABLE IF NOT EXISTS audio_assets (
  asset_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  duration_sec REAL CHECK (duration_sec IS NULL OR duration_sec >= 0),
  rights_holder TEXT NOT NULL,
  license_slug TEXT NOT NULL,
  commercial_use_allowed INTEGER CHECK (commercial_use_allowed IS NULL OR commercial_use_allowed IN (0, 1)),
  reproduction_allowed INTEGER NOT NULL DEFAULT 0 CHECK (reproduction_allowed IN (0, 1)),
  territory_restrictions TEXT,
  source_url TEXT,
  provenance_notes TEXT,
  verification_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (
    verification_status IN ('verified', 'editorial_reviewed', 'needs_review', 'restricted', 'rejected')
  ),
  publication_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    publication_status IN ('draft', 'published', 'archived', 'unpublished')
  ),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audio_assets_license ON audio_assets(license_slug);
CREATE INDEX IF NOT EXISTS idx_audio_assets_verification ON audio_assets(verification_status);
CREATE INDEX IF NOT EXISTS idx_audio_assets_publication ON audio_assets(publication_status);
