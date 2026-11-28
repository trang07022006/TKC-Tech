-- TKC Tech D1 Runtime Migration 0002
-- Adds atomic device lock token (for D1 batch OCC without BEGIN IMMEDIATE)
-- and D1-backed distributed rate-limit buckets (works across multiple Cloudflare Workers).

ALTER TABLE devices ADD COLUMN lock_token TEXT;

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start_ms INTEGER NOT NULL,
  locked_until_ms INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_window
  ON rate_limit_buckets(window_start_ms);
