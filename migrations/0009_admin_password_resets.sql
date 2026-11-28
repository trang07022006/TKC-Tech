CREATE TABLE IF NOT EXISTS admin_password_resets (
  user_id INTEGER PRIMARY KEY REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  credential_version INTEGER NOT NULL
);
