import { D1DatabaseLocal } from '../db/d1_adapter';
import { generateRandomHex, hashPassword, verifyPassword, hashToken } from './crypto';
import { AdminUser } from '../../domain/types';

export class AuthService {
  private db: D1DatabaseLocal;
  private loginAttempts = new Map<string, { failures: number; firstFailedAt: number; lockedUntil: number }>();

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Initializes the 3 equal-privilege admin users if they don't already exist.
   */
  async initializeDefaultAdmins(passwords: Record<string, string> = {
    admin1: 'TkcTech@Admin1_2026',
    admin2: 'TkcTech@Admin2_2026',
    admin3: 'TkcTech@Admin3_2026',
  }): Promise<void> {
    const defaultUsers = [
      { username: 'admin1', full_name: 'Quản trị viên 1' },
      { username: 'admin2', full_name: 'Quản trị viên 2' },
      { username: 'admin3', full_name: 'Quản trị viên 3' },
    ];

    for (const u of defaultUsers) {
      const existing = this.db.prepare('SELECT id FROM admin_users WHERE username = ?')
        .bind(u.username)
        .first<{ id: number }>();

      if (!existing) {
        const password = passwords[u.username] || 'TkcTech@AdminDefault_2026';
        const salt = generateRandomHex(16);
        const hash = await hashPassword(password, salt);

        this.db.getRawDb().prepare(`
          INSERT INTO admin_users (username, password_salt, password_hash, full_name, status)
          VALUES (?, ?, ?, ?, 'ACTIVE')
        `).run(u.username, salt, hash, u.full_name);
      }
    }
  }

  /**
   * Logs in an admin and creates a session
   */
  async login(
    username: string,
    password: string,
    ip = '127.0.0.1',
    userAgent = 'Unknown'
  ): Promise<{ token: string; user: AdminUser }> {
    const attemptKey = `${(username || '').trim().toLowerCase()}_${ip}`;
    const now = Date.now();
    const attempt = this.loginAttempts.get(attemptKey);

    if (attempt && attempt.lockedUntil > now) {
      const waitMinutes = Math.ceil((attempt.lockedUntil - now) / 60000);
      throw new Error(`RATE_LIMITED: Đã thử sai quá nhiều lần. Vui lòng thử lại sau ${waitMinutes} phút.`);
    }

    const user = this.db.prepare(`
      SELECT id, username, password_salt, password_hash, full_name, status, created_at, updated_at
      FROM admin_users 
      WHERE username = ?
    `).bind(username).first<AdminUser>();

    const recordFailure = () => {
      const current = this.loginAttempts.get(attemptKey) || { failures: 0, firstFailedAt: now, lockedUntil: 0 };
      current.failures += 1;
      if (current.failures >= 5) {
        current.lockedUntil = now + 15 * 60 * 1000; // 15 mins lock
      }
      this.loginAttempts.set(attemptKey, current);
    };

    if (!user) {
      recordFailure();
      throw new Error('INVALID_CREDENTIALS: Sai tên đăng nhập hoặc mật khẩu');
    }

    if (user.status === 'LOCKED') {
      throw new Error('ACCOUNT_LOCKED: Tài khoản này đã bị khóa');
    }

    const isValid = await verifyPassword(password, user.password_salt, user.password_hash);
    if (!isValid) {
      recordFailure();
      throw new Error('INVALID_CREDENTIALS: Sai tên đăng nhập hoặc mật khẩu');
    }

    // Login successful: reset failed attempt counter
    this.loginAttempts.delete(attemptKey);

    // Generate random session token
    const token = generateRandomHex(32);
    const tokenHash = await hashToken(token);

    // 7 days expiration
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    this.db.getRawDb().prepare(`
      INSERT INTO admin_sessions (token_hash, user_id, expires_at, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?)
    `).run(tokenHash, user.id, expiresAt, ip, userAgent);

    return { token, user };
  }

  /**
   * Validates a session token and returns the authenticated user
   */
  async validateSession(token: string): Promise<AdminUser | null> {
    if (!token) return null;
    const tokenHash = await hashToken(token);
    const nowISO = new Date().toISOString();

    const session = this.db.prepare(`
      SELECT s.id as session_id, s.expires_at, s.revoked_at,
             u.id, u.username, u.password_salt, u.password_hash, u.full_name, u.status, u.created_at, u.updated_at
      FROM admin_sessions s
      JOIN admin_users u ON s.user_id = u.id
      WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?
    `).bind(tokenHash, nowISO).first<AdminUser & { session_id: number; expires_at: string; revoked_at: string | null }>();

    if (!session || session.status === 'LOCKED') {
      return null;
    }

    return {
      id: session.id,
      username: session.username,
      password_salt: session.password_salt,
      password_hash: session.password_hash,
      full_name: session.full_name,
      status: session.status,
      created_at: session.created_at,
      updated_at: session.updated_at,
    };
  }

  /**
   * Revokes a session token (Logout)
   */
  async revokeSession(token: string): Promise<boolean> {
    const tokenHash = await hashToken(token);
    const nowISO = new Date().toISOString();

    const result = this.db.getRawDb().prepare(`
      UPDATE admin_sessions
      SET revoked_at = ?
      WHERE token_hash = ? AND revoked_at IS NULL
    `).run(nowISO, tokenHash);

    return Number(result.changes) > 0;
  }

  /**
   * Locks an admin account.
   * INVARIANT KT01: Cannot lock the last remaining ACTIVE admin account!
   */
  async lockAdminUser(targetUserId: number, callerUserId: number): Promise<void> {
    // Check target status
    const target = this.db.prepare('SELECT id, status FROM admin_users WHERE id = ?')
      .bind(targetUserId)
      .first<{ id: number; status: string }>();

    if (!target) {
      throw new Error('USER_NOT_FOUND');
    }
    if (target.status === 'LOCKED') {
      return; // Already locked
    }

    // Count how many ACTIVE admins exist
    const activeCountRow = this.db.prepare("SELECT COUNT(*) as count FROM admin_users WHERE status = 'ACTIVE'")
      .first<{ count: number }>();
    const activeCount = activeCountRow?.count ?? 0;

    if (activeCount <= 1) {
      throw new Error('CANNOT_LOCK_LAST_ADMIN: Không thể khóa tài khoản quản trị viên hoạt động cuối cùng');
    }

    const nowISO = new Date().toISOString();

    // Lock user and immediately revoke all their active sessions
    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE admin_users SET status = 'LOCKED', updated_at = ? WHERE id = ?
      `).run(nowISO, targetUserId);

      this.db.getRawDb().prepare(`
        UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
      `).run(nowISO, targetUserId);

      // Audit log
      this.db.getRawDb().prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
        VALUES (?, 'LOCK_ADMIN_USER', 'admin_users', ?, 'status=LOCKED')
      `).run(callerUserId, String(targetUserId));

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Changes an admin password
   */
  async changePassword(userId: number, oldPass: string, newPass: string): Promise<void> {
    const user = this.db.prepare('SELECT * FROM admin_users WHERE id = ?')
      .bind(userId)
      .first<AdminUser>();

    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    const isValid = await verifyPassword(oldPass, user.password_salt, user.password_hash);
    if (!isValid) {
      throw new Error('INCORRECT_OLD_PASSWORD: Mật khẩu cũ không chính xác');
    }

    if (newPass.length < 8) {
      throw new Error('PASSWORD_TOO_SHORT: Mật khẩu mới tối thiểu 8 ký tự');
    }

    const newSalt = generateRandomHex(16);
    const newHash = await hashPassword(newPass, newSalt);
    const nowISO = new Date().toISOString();

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE admin_users 
        SET password_salt = ?, password_hash = ?, updated_at = ? 
        WHERE id = ?
      `).run(newSalt, newHash, nowISO, userId);

      // Invalidate all active sessions for this user upon password change (Session Revocation)
      this.db.getRawDb().prepare(`
        UPDATE admin_sessions 
        SET revoked_at = ? 
        WHERE user_id = ? AND revoked_at IS NULL
      `).run(nowISO, userId);

      // Record audit log (without sensitive password data)
      this.db.getRawDb().prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
        VALUES (?, 'CHANGE_PASSWORD', 'admin_users', ?, 'sessions_revoked=true')
      `).run(userId, String(userId));

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Revokes all active sessions for a user (useful for lost devices or security incidents)
   */
  async revokeAllUserSessions(userId: number): Promise<number> {
    const nowISO = new Date().toISOString();
    const result = this.db.getRawDb().prepare(`
      UPDATE admin_sessions
      SET revoked_at = ?
      WHERE user_id = ? AND revoked_at IS NULL
    `).run(nowISO, userId);
    return Number(result.changes);
  }

  /**
   * Unlocks an admin account.
   */
  async unlockAdminUser(targetUserId: number, callerUserId: number): Promise<void> {
    const target = this.db.prepare('SELECT id, status FROM admin_users WHERE id = ?')
      .bind(targetUserId)
      .first<{ id: number; status: string }>();

    if (!target) throw new Error('USER_NOT_FOUND');
    const nowISO = new Date().toISOString();
    this.db.getRawDb().prepare("UPDATE admin_users SET status = 'ACTIVE', updated_at = ? WHERE id = ?")
      .run(nowISO, targetUserId);

    this.db.getRawDb().prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
      VALUES (?, 'UNLOCK_ADMIN_USER', 'admin_users', ?, 'status=ACTIVE')
    `).run(callerUserId, String(targetUserId));
  }

  /**
   * Returns list of admin users for management screen
   */
  getAdmins(): Array<{ id: number; username: string; full_name: string; status: string; created_at: string; updated_at?: string }> {
    return this.db.prepare('SELECT id, username, full_name, status, created_at, updated_at FROM admin_users ORDER BY id ASC').all<any>().results;
  }
}
