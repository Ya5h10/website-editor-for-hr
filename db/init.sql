-- Fresh-volume bootstrap. Runtime migrations in db/migrations/ are authoritative
-- for upgrades; this file keeps empty Docker volumes usable on first boot.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
