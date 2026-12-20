-- Migration 0009: Saved Report Configurations & System Health Events (PR 9)
-- Additive Cloudflare D1-compatible migration. No BEGIN/COMMIT wrappers.
-- NEVER store secrets, tokens, or raw connection strings in system_health_events.

CREATE TABLE IF NOT EXISTS saved_report_configs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  report_type TEXT NOT NULL,            -- users | games | content | moderation | learning | retention | epochs
  export_format TEXT NOT NULL DEFAULT 'csv', -- csv | excel_csv
  filters_json TEXT NOT NULL DEFAULT '{}',
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_saved_reports_type
  ON saved_report_configs(report_type, updated_at);

CREATE TABLE IF NOT EXISTS system_health_events (
  id TEXT PRIMARY KEY,
  component TEXT NOT NULL,              -- api | db | game_engine | ai_generation | validation | daily_challenge | notifications
  severity TEXT NOT NULL DEFAULT 'info', -- info | warning | error | critical
  code TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sys_health_comp_created
  ON system_health_events(component, created_at);
CREATE INDEX IF NOT EXISTS idx_sys_health_severity
  ON system_health_events(severity, created_at);
