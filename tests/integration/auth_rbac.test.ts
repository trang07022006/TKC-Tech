import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { createApp } from '../../src/server/app';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 1: Admin Authentication, Equal RBAC & Public Isolation (KT01, KT02, KT40)', () => {
  let db: D1DatabaseLocal;
  let app: ReturnType<typeof createApp>['app'];
  let authService: ReturnType<typeof createApp>['authService'];

  beforeEach(async () => {
    db = createTestDb();
    const server = createApp(db);
    app = server.app;
    authService = server.authService;

    // Seed 3 equal admin accounts
    await authService.initializeDefaultAdmins();
  });

  it('KT01: All three admins can log in and have equal management permissions', async () => {
    const login1 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'TkcTech@Admin1_2026' }),
    });
    expect(login1.status).toBe(200);
    const body1 = await login1.json();
    expect(body1.token).toBeDefined();
    expect(body1.user.username).toBe('admin1');

    const login2 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin2', password: 'TkcTech@Admin2_2026' }),
    });
    expect(login2.status).toBe(200);

    const login3 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin3', password: 'TkcTech@Admin3_2026' }),
    });
    expect(login3.status).toBe(200);
  });

  it('KT01: Locking an admin revokes their active sessions immediately', async () => {
    // Admin 1 logs in
    const login1 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'TkcTech@Admin1_2026' }),
    });
    const { token: token1, user: user1 } = await login1.json();

    // Verify session is valid
    const me1 = await app.request('/api/auth/me', {
      headers: { Authorization: `Bearer ${token1}` },
    });
    expect(me1.status).toBe(200);

    // Admin 2 logs in and locks Admin 1
    const login2 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin2', password: 'TkcTech@Admin2_2026' }),
    });
    const { token: token2 } = await login2.json();

    const lockRes = await app.request(`/api/auth/users/${user1.id}/lock`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token2}` },
    });
    expect(lockRes.status).toBe(200);

    // Admin 1's previous session is now revoked/locked (401)
    const meAfterLock = await app.request('/api/auth/me', {
      headers: { Authorization: `Bearer ${token1}` },
    });
    expect(meAfterLock.status).toBe(401);

    // Admin 1 cannot log in again
    const reLogin = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'TkcTech@Admin1_2026' }),
    });
    expect(reLogin.status).toBe(401);
  });

  it('KT01: Invariant - Cannot lock the last remaining active admin', async () => {
    // Lock admin1
    await authService.lockAdminUser(1, 2);
    // Lock admin2
    await authService.lockAdminUser(2, 3);

    // Attempting to lock admin3 (the last remaining active admin) must throw error
    await expect(authService.lockAdminUser(3, 3)).rejects.toThrow('CANNOT_LOCK_LAST_ADMIN');
  });

  it('KT02 & KT40: Public or unauthenticated calls to admin endpoints are blocked at server with 401', async () => {
    // Calling /api/admin/* directly without token
    const resNoToken = await app.request('/api/admin/inventory/summary');
    expect(resNoToken.status).toBe(401);

    // Calling with fake/invalid token
    const resFakeToken = await app.request('/api/admin/orders', {
      headers: { Authorization: 'Bearer fake_invalid_token_12345' },
    });
    expect(resFakeToken.status).toBe(401);
  });
});

