import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { AuthService } from '../../src/server/auth/auth_service';
import { initializeProductionAdmins } from '../../scripts/init_admins';
import { runSeed } from '../../scripts/seed';

describe('Giai đoạn 2: Production Admins Initialization, Session Revocation & Brute-force Guard', () => {
  let db: D1DatabaseLocal;
  let authService: AuthService;

  beforeEach(() => {
    db = new D1DatabaseLocal(':memory:');
    runMigrations(db);
    authService = new AuthService(db);
  });

  afterEach(() => {
    db.close();
  });

  it('1. Initializes exactly 3 production admins and preserves them on re-run', async () => {
    const initResults = await initializeProductionAdmins(db, {
      admin1: 'StrongPass1@TKC2026',
      admin2: 'StrongPass2@TKC2026',
      admin3: 'StrongPass3@TKC2026',
    });

    expect(initResults.length).toBe(3);
    expect(initResults.every((r) => r.status === 'CREATED')).toBe(true);

    const admins = await authService.getAdmins();
    expect(admins.length).toBe(3);
    expect(admins.map((a) => a.username)).toEqual(['admin1', 'admin2', 'admin3']);

    // Can log in with custom password
    const loginRes = await authService.login('admin1', 'StrongPass1@TKC2026');
    expect(loginRes.user.username).toBe('admin1');

    // Re-running initialization with different passwords must PRESERVE existing accounts
    const rerunResults = await initializeProductionAdmins(db, {
      admin1: 'DifferentPass123456',
    });
    expect(rerunResults[0].status).toBe('PRESERVED');

    // Original password still works
    const loginRes2 = await authService.login('admin1', 'StrongPass1@TKC2026');
    expect(loginRes2.user.username).toBe('admin1');
  });

  it('2. Seed script strictly rejects running in production environment', async () => {
    const originalEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      await expect(runSeed(db)).rejects.toThrow(/LỖI BẢO VỆ/);
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  it('3. Password change revokes all active sessions for that user while keeping other admins active', async () => {
    await initializeProductionAdmins(db, {
      admin1: 'InitAdmin1@Pass2026',
      admin2: 'InitAdmin2@Pass2026',
      admin3: 'InitAdmin3@Pass2026',
    });

    // Admin1 logs in on device 1 (Desktop)
    const session1 = await authService.login('admin1', 'InitAdmin1@Pass2026', '1.1.1.1', 'Desktop Chrome');
    // Admin1 logs in on device 2 (Mobile)
    const session2 = await authService.login('admin1', 'InitAdmin1@Pass2026', '1.1.1.2', 'Mobile Safari');
    // Admin2 logs in (Separate user)
    const sessionAdmin2 = await authService.login('admin2', 'InitAdmin2@Pass2026', '2.2.2.2', 'Desktop Firefox');

    // Both Admin1 sessions and Admin2 session are initially valid
    expect(await authService.validateSession(session1.token)).not.toBeNull();
    expect(await authService.validateSession(session2.token)).not.toBeNull();
    expect(await authService.validateSession(sessionAdmin2.token)).not.toBeNull();

    // Admin1 changes password
    await authService.changePassword(session1.user.id, 'InitAdmin1@Pass2026', 'NewStrongAdmin1@Pass2026');

    // BOTH previous sessions of Admin1 must now be revoked immediately (401 / null)
    expect(await authService.validateSession(session1.token)).toBeNull();
    expect(await authService.validateSession(session2.token)).toBeNull();

    // Admin2 session must NOT be affected
    expect(await authService.validateSession(sessionAdmin2.token)).not.toBeNull();

    // Admin1 can now log in with the new password
    const newSession1 = await authService.login('admin1', 'NewStrongAdmin1@Pass2026');
    expect(newSession1.user.username).toBe('admin1');
    expect(await authService.validateSession(newSession1.token)).not.toBeNull();

    // Old password fails
    await expect(authService.login('admin1', 'InitAdmin1@Pass2026')).rejects.toThrow(/INVALID_CREDENTIALS/);
  });

  it('4. Enforces brute-force protection after 5 consecutive failed login attempts', async () => {
    await initializeProductionAdmins(db, {
      admin1: 'CorrectPassword@2026',
    });

    const ip = '192.168.1.100';

    // 4 failed attempts
    for (let i = 0; i < 4; i++) {
      await expect(authService.login('admin1', 'WrongPassword', ip)).rejects.toThrow(/INVALID_CREDENTIALS/);
    }

    // 5th failed attempt triggers rate limit
    await expect(authService.login('admin1', 'WrongPassword', ip)).rejects.toThrow(/INVALID_CREDENTIALS/);

    // 6th attempt (even with correct password!) is blocked by rate limiter
    await expect(authService.login('admin1', 'CorrectPassword@2026', ip)).rejects.toThrow(/RATE_LIMITED/);
  });
});
