-- TKC Tech Local SQLite Migration 0008
-- Parity with migrations_d1/0002_worker_d1_runtime.sql:
-- Adds devices.lock_token for atomic D1 batch OCC and rate_limit_buckets for multi-Worker rate limiting.

ALTER TABLE devices ADD COLUMN lock_token TEXT;

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start_ms INTEGER NOT NULL,
  locked_until_ms INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_window
  ON rate_limit_buckets(window_start_ms);
