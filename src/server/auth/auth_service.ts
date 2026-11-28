import { type AppDatabase, getResultChanges, sqlStmt } from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { generateRandomHex, hashPassword, verifyPassword, hashToken } from './crypto';
import { D1RateLimiter, validatePasswordPolicy } from '../security';
import { AdminUser } from '../../domain/types';

export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export class AuthService {
  private db: AppDatabase;
  private loginLimiter: D1RateLimiter;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
    this.loginLimiter = new D1RateLimiter(this.db, {
      maxAttempts: 5,
      windowMs: 15 * 60 * 1000,
      lockoutMs: 15 * 60 * 1000,
    });
  }

  async deriveCsrfToken(sessionToken: string): Promise<string> {
    const tokenHash = await hashToken(sessionToken);
    return hashToken(`csrf:${tokenHash}`);
  }

  /**
   * Initializes the 3 equal-privilege admin users if they don't already exist.
   * Re-running never overwrites existing passwords.
   */
  async initializeDefaultAdmins(
    passwords: Record<string, string> = {
      admin1: 'TkcTech@Admin1_2026',
      admin2: 'TkcTech@Admin2_2026',
      admin3: 'TkcTech@Admin3_2026',
    }
  ): Promise<void> {
    ensureRuntimeSchema(this.db);
    const defaultUsers = [
      { username: 'admin1', full_name: 'Quản trị viên 1' },
      { username: 'admin2', full_name: 'Quản trị viên 2' },
      { username: 'admin3', full_name: 'Quản trị viên 3' },
    ];

    for (const u of defaultUsers) {
      const existing = await this.db
        .prepare('SELECT id FROM admin_users WHERE username = ?')
        .bind(u.username)
        .first<{ id: number }>();

      if (!existing) {
        const password = passwords[u.username] || 'TkcTech@AdminDefault_2026';
        const salt = generateRandomHex(16);
        const hash = await hashPassword(password, salt);

        await sqlStmt(
          this.db,
          `INSERT OR IGNORE INTO admin_users (username, password_salt, password_hash, full_name, status, credential_version)
           VALUES (?, ?, ?, ?, 'ACTIVE', 1)`,
          u.username,
          salt,
          hash,
          u.full_name
        ).run();
      }
    }
  }

  /**
   * Logs in an admin and creates an 8-hour session bound to the user's current credential_version.
   * Atomically re-verifies ACTIVE status + password_hash + credential_version in the INSERT ... SELECT
   * so concurrent password changes or account locks on Cloudflare D1 can never leave an orphan valid session.
   */
  async login(
    username: string,
    password: string,
    ip = '127.0.0.1',
    userAgent = 'Unknown'
  ): Promise<{ token: string; csrfToken: string; user: AdminUser }> {
    ensureRuntimeSchema(this.db);
    const cleanUsername = (username || '').trim();
    const attemptKey = `login:${cleanUsername.toLowerCase()}_${ip}`;
    const now = Date.now();
    const retryAfterMs = await this.loginLimiter.getRetryAfterMs(attemptKey, now);

    if (retryAfterMs > 0) {
      const waitMinutes = Math.ceil(retryAfterMs / 60000);
      throw new Error(`RATE_LIMITED: Đã thử sai quá nhiều lần. Vui lòng thử lại sau ${waitMinutes} phút.`);
    }

    const user = await this.db
      .prepare(
        `SELECT id, username, password_salt, password_hash, full_name, status,
                COALESCE(credential_version, 1) as credential_version, created_at, updated_at
         FROM admin_users
         WHERE username = ?`
      )
      .bind(cleanUsername)
      .first<AdminUser>();

    if (!user) {
      await this.loginLimiter.recordFailure(attemptKey, now);
      throw new Error('INVALID_CREDENTIALS: Sai tên đăng nhập hoặc mật khẩu');
    }

    if (user.status === 'LOCKED') {
      throw new Error('ACCOUNT_LOCKED: Tài khoản này đã bị khóa');
    }

    const isValid = await verifyPassword(password, user.password_salt, user.password_hash);
    if (!isValid) {
      await this.loginLimiter.recordFailure(attemptKey, now);
      throw new Error('INVALID_CREDENTIALS: Sai tên đăng nhập hoặc mật khẩu');
    }

    await this.loginLimiter.reset(attemptKey);

    const token = generateRandomHex(32);
    const tokenHash = await hashToken(token);
    const csrfToken = await hashToken(`csrf:${tokenHash}`);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    const expectedCredVersion = user.credential_version ?? 1;

    // Single atomic guarded INSERT — works identically on Cloudflare D1 and Local SQLite
    const insertRes = await sqlStmt(
      this.db,
      `INSERT INTO admin_sessions (token_hash, user_id, credential_version, expires_at, ip_address, user_agent)
       SELECT ?, u.id, COALESCE(u.credential_version, 1), ?, ?, ?
       FROM admin_users u
       WHERE u.id = ?
         AND u.status = 'ACTIVE'
         AND u.password_hash = ?
         AND COALESCE(u.credential_version, 1) = ?`,
      tokenHash,
      expiresAt,
      ip,
      userAgent,
      user.id,
      user.password_hash,
      expectedCredVersion
    ).run();

    if (getResultChanges(insertRes) === 0) {
      const fresh = await this.db
        .prepare('SELECT status FROM admin_users WHERE id = ?')
        .bind(user.id)
        .first<{ status: string }>();

      if (!fresh || fresh.status !== 'ACTIVE') {
        throw new Error('ACCOUNT_LOCKED: Tài khoản này đã bị khóa');
      }
      throw new Error(
        'CREDENTIALS_CHANGED: Mật khẩu vừa được thay đổi trong lúc đăng nhập. Vui lòng đăng nhập lại.'
      );
    }

    return { token, csrfToken, user };
  }

  /**
   * Validates a session token and returns the authenticated user only if
   * the session is unrevoked, unexpired, user is ACTIVE, and credential_version matches.
   */
  async validateSession(token: string): Promise<AdminUser | null> {
    if (!token) return null;
    ensureRuntimeSchema(this.db);
    const tokenHash = await hashToken(token);
    const nowISO = new Date().toISOString();

    const session = await this.db
      .prepare(
        `SELECT s.id as session_id, s.expires_at, s.revoked_at,
                COALESCE(s.credential_version, 1) as session_cred_version,
                u.id, u.username, u.password_salt, u.password_hash, u.full_name, u.status,
                COALESCE(u.credential_version, 1) as user_cred_version,
                u.created_at, u.updated_at
         FROM admin_sessions s
         JOIN admin_users u ON s.user_id = u.id
         WHERE s.token_hash = ?
           AND s.revoked_at IS NULL
           AND s.expires_at > ?`
      )
      .bind(tokenHash, nowISO)
      .first<
        AdminUser & {
          session_id: number;
          expires_at: string;
          revoked_at: string | null;
          session_cred_version: number;
          user_cred_version: number;
        }
      >();

    if (!session || session.status === 'LOCKED' || session.session_cred_version !== session.user_cred_version) {
      return null;
    }

    return {
      id: session.id,
      username: session.username,
      password_salt: session.password_salt,
      password_hash: session.password_hash,
      full_name: session.full_name,
      status: session.status,
      credential_version: session.user_cred_version,
      created_at: session.created_at,
      updated_at: session.updated_at,
    };
  }

  async revokeSession(token: string): Promise<boolean> {
    if (!token) return false;
    const tokenHash = await hashToken(token);
    const nowISO = new Date().toISOString();

    const result = await sqlStmt(
      this.db,
      `UPDATE admin_sessions
       SET revoked_at = ?
       WHERE token_hash = ? AND revoked_at IS NULL`,
      nowISO,
      tokenHash
    ).run();

    return getResultChanges(result) > 0;
  }

  /**
   * Locks an admin account atomically via D1 batch.
   * INVARIANT KT01: Cannot lock the last remaining ACTIVE admin account!
   */
  async lockAdminUser(targetUserId: number, callerUserId: number): Promise<void> {
    ensureRuntimeSchema(this.db);
    const nowISO = new Date().toISOString();

    const target = await this.db
      .prepare('SELECT id, status FROM admin_users WHERE id = ?')
      .bind(targetUserId)
      .first<{ id: number; status: string }>();

    if (!target) {
      throw new Error('USER_NOT_FOUND');
    }
    if (target.status === 'LOCKED') {
      return;
    }

    const batchResults = await this.db.batch([
      sqlStmt(
        this.db,
        `UPDATE admin_users
         SET status = 'LOCKED',
             credential_version = COALESCE(credential_version, 1) + 1,
             updated_at = ?
         WHERE id = ?
           AND status = 'ACTIVE'
           AND (SELECT COUNT(*) FROM admin_users WHERE status = 'ACTIVE') > 1`,
        nowISO,
        targetUserId
      ),
      sqlStmt(
        this.db,
        `UPDATE admin_sessions
         SET revoked_at = ?
         WHERE user_id = ?
           AND revoked_at IS NULL
           AND EXISTS (SELECT 1 FROM admin_users WHERE id = ? AND status = 'LOCKED')`,
        nowISO,
        targetUserId,
        targetUserId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         SELECT ?, 'LOCK_ADMIN_USER', 'admin_users', ?, 'status=LOCKED'
         WHERE EXISTS (SELECT 1 FROM admin_users WHERE id = ? AND status = 'LOCKED')`,
        callerUserId,
        String(targetUserId),
        targetUserId
      ),
    ]);

    if (getResultChanges(batchResults[0]) === 0) {
      throw new Error('CANNOT_LOCK_LAST_ADMIN: Không thể khóa tài khoản quản trị viên hoạt động cuối cùng');
    }
  }

  /**
   * Changes an admin password, increments credential_version, and revokes all active sessions atomically.
   */
  async changePassword(userId: number, oldPass: string, newPass: string): Promise<void> {
    ensureRuntimeSchema(this.db);
    const user = await this.db
      .prepare('SELECT * FROM admin_users WHERE id = ?')
      .bind(userId)
      .first<AdminUser>();

    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    const isValid = await verifyPassword(oldPass || '', user.password_salt, user.password_hash);
    if (!isValid) {
      throw new Error('INCORRECT_OLD_PASSWORD: Mật khẩu cũ không chính xác');
    }

    const policy = validatePasswordPolicy(newPass);
    if (!policy.valid) {
      throw new Error(policy.error || 'PASSWORD_TOO_SHORT: Mật khẩu mới tối thiểu 8 ký tự');
    }

    const newSalt = generateRandomHex(16);
    const newHash = await hashPassword(newPass, newSalt);
    const nowISO = new Date().toISOString();

    await this.db.batch([
      sqlStmt(
        this.db,
        `UPDATE admin_users
         SET password_salt = ?,
             password_hash = ?,
             credential_version = COALESCE(credential_version, 1) + 1,
             updated_at = ?
         WHERE id = ?`,
        newSalt,
        newHash,
        nowISO,
        userId
      ),
      sqlStmt(
        this.db,
        'UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
        nowISO,
        userId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'CHANGE_PASSWORD', 'admin_users', ?, 'sessions_revoked=true')`,
        userId,
        String(userId)
      ),
    ]);
  }

  async revokeAllUserSessions(userId: number): Promise<number> {
    const nowISO = new Date().toISOString();
    const result = await sqlStmt(
      this.db,
      'UPDATE admin_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL',
      nowISO,
      userId
    ).run();
    return getResultChanges(result);
  }

  async unlockAdminUser(targetUserId: number, callerUserId: number): Promise<void> {
    const target = await this.db
      .prepare('SELECT id, status FROM admin_users WHERE id = ?')
      .bind(targetUserId)
      .first<{ id: number; status: string }>();

    if (!target) throw new Error('USER_NOT_FOUND');
    const nowISO = new Date().toISOString();

    await this.db.batch([
      sqlStmt(
        this.db,
        "UPDATE admin_users SET status = 'ACTIVE', updated_at = ? WHERE id = ?",
        nowISO,
        targetUserId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'UNLOCK_ADMIN_USER', 'admin_users', ?, 'status=ACTIVE')`,
        callerUserId,
        String(targetUserId)
      ),
    ]);
  }

  async getAdmins(): Promise<
    Array<{
      id: number;
      username: string;
      full_name: string;
      status: string;
      created_at: string;
      updated_at?: string;
    }>
  > {
    const res = await this.db
      .prepare('SELECT id, username, full_name, status, created_at, updated_at FROM admin_users ORDER BY id ASC')
      .all<any>();
    return res.results;
  }
}
