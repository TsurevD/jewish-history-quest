-- ============================================================================
-- Migration 0003: JHQ Admin Command Center Foundation (RBAC & Enhanced Audit)
-- Dialect: SQLite 3 / Cloudflare D1 (strictly additive)
-- Existing 30 tables and all production rows are preserved untouched.
-- Do NOT wrap in BEGIN/COMMIT — Cloudflare D1 wraps each migration atomically.
-- ============================================================================

CREATE TABLE IF NOT EXISTS admin_roles (
  role_slug TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 1 CHECK (is_system IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_permissions (
  permission_slug TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_role_permissions (
  role_slug TEXT NOT NULL REFERENCES admin_roles(role_slug) ON DELETE CASCADE,
  permission_slug TEXT NOT NULL REFERENCES admin_permissions(permission_slug) ON DELETE CASCADE,
  PRIMARY KEY (role_slug, permission_slug)
);

CREATE TABLE IF NOT EXISTS admin_user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_slug TEXT NOT NULL REFERENCES admin_roles(role_slug) ON DELETE CASCADE,
  assigned_by TEXT,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_admin_user_roles_pair
  ON admin_user_roles(user_id, role_slug);
CREATE INDEX IF NOT EXISTS idx_admin_user_roles_user
  ON admin_user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_admin_user_roles_role
  ON admin_user_roles(role_slug);

-- Additive governance columns on users (preserve all existing rows)
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended'));
ALTER TABLE users ADD COLUMN last_active_at TEXT;

-- Additive diff/actor columns on content_audit_logs (preserve all existing rows)
ALTER TABLE content_audit_logs ADD COLUMN actor_user_id TEXT;
ALTER TABLE content_audit_logs ADD COLUMN before_json TEXT;
ALTER TABLE content_audit_logs ADD COLUMN after_json TEXT;
ALTER TABLE content_audit_logs ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_audit_entity ON content_audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON content_audit_logs(actor);
CREATE INDEX IF NOT EXISTS idx_audit_action ON content_audit_logs(action);
