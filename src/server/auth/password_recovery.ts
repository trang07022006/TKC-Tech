import { generateRandomHex, hashPassword, hashToken } from './crypto';
import { type AppDatabase, getResultChanges, sqlStmt } from '../db/app_database';

export const RECOVERY_MINUTES = 15;

// Issued only by the store operator with database access. A newer code replaces the previous one.
export const ISSUE_RECOVERY_SQL = `
  INSERT INTO admin_password_resets (user_id, token_hash, expires_at, credential_version)
  SELECT id, ?, unixepoch() + ${RECOVERY_MINUTES * 60}, COALESCE(credential_version, 1)
    FROM admin_users WHERE username = ? AND status = 'ACTIVE'
  ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash,
    expires_at = excluded.expires_at, credential_version = excluded.credential_version`;

export async function redeemRecoveryCode(db: AppDatabase, username: string, code: string, password: string) {
  const digest = await hashToken(code);
  const validGrant = `SELECT u.id FROM admin_users u JOIN admin_password_resets r ON r.user_id = u.id
    WHERE u.username = ? AND r.token_hash = ? AND r.expires_at > unixepoch()
      AND u.status = 'ACTIVE' AND r.credential_version = COALESCE(u.credential_version, 1)`;
  const user = await sqlStmt(db, validGrant, username, digest).first<{ id: number }>();
  if (!user) return false;

  const salt = generateRandomHex(16);
  const hash = await hashPassword(password, salt);
  // Recheck the grant inside the atomic write. Only the winning redemption has this fresh salt.
  const updatedUser = 'SELECT id FROM admin_users WHERE id = ? AND password_salt = ?';
  const results = await db.batch([
    sqlStmt(db, `UPDATE admin_users SET password_hash = ?, password_salt = ?, updated_at = datetime('now'),
      credential_version = COALESCE(credential_version, 1) + 1 WHERE id IN (${validGrant})`, hash, salt, username, digest),
    sqlStmt(db, `DELETE FROM admin_password_resets WHERE user_id IN (${updatedUser})`, user.id, salt),
    sqlStmt(db, `UPDATE admin_sessions SET revoked_at = datetime('now') WHERE revoked_at IS NULL
      AND user_id IN (${updatedUser})`, user.id, salt),
    sqlStmt(db, `INSERT INTO audit_logs (user_id, action, entity_type, entity_id)
      SELECT id, 'RESET_PASSWORD', 'admin_users', CAST(id AS TEXT) FROM admin_users
      WHERE id = ? AND password_salt = ?`, user.id, salt),
  ]);
  return getResultChanges(results[0]) === 1;
}
