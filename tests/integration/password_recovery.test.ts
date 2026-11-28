import fs from 'node:fs';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { generateRandomHex, hashToken } from '../../src/server/auth/crypto';
import { ISSUE_RECOVERY_SQL } from '../../src/server/auth/password_recovery';
import { createApp } from '../../src/server/app';

let db: ReturnType<typeof createTestDb>;
let api: ReturnType<typeof createApp>;
let code: string;
beforeEach(async () => {
  db = createTestDb();
  db.getRawDb().exec(fs.readFileSync('migrations/0009_admin_password_resets.sql', 'utf8'));
  api = createApp(db);
  await api.authService.initializeDefaultAdmins();
  code = generateRandomHex(16);
  db.prepare(ISSUE_RECOVERY_SQL).bind(await hashToken(code), 'admin1').run();
});
afterEach(() => db.close());
function reset(username = 'admin1', newPassword = 'New-Password-For-Test') {
  return api.app.request('/api/auth/reset-password', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, code, newPassword }) });
}
it('accepts only one concurrent redemption, changes credentials and invalidates prior sessions', async () => {
  const session = await api.authService.login('admin1', 'TkcTech@Admin1_2026');
  expect((await reset('admin2')).status).toBe(400);
  expect((await reset('admin1', 'abc')).status).toBe(400);
  const results = await Promise.all([reset(), reset()]);
  expect(results.map(r => r.status).sort()).toEqual([200, 400]);
  expect(await api.authService.validateSession(session.token)).toBeNull();
  await expect(api.authService.login('admin1', 'TkcTech@Admin1_2026')).rejects.toThrow();
  expect((await api.authService.login('admin1', 'New-Password-For-Test')).user.username).toBe('admin1');
  expect(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='RESET_PASSWORD'").first<{ n: number }>()?.n).toBe(1);
});
it('rejects superseded, expired, stale or locked-account codes', async () => {
  const original = code;
  const replacement = generateRandomHex(16);
  db.prepare(ISSUE_RECOVERY_SQL).bind(await hashToken(replacement), 'admin1').run();
  expect((await reset()).status).toBe(400);
  code = replacement;
  db.prepare('UPDATE admin_password_resets SET expires_at=unixepoch()-1').run();
  expect((await reset()).status).toBe(400);
  code = original;
  db.prepare(ISSUE_RECOVERY_SQL).bind(await hashToken(code), 'admin1').run();
  db.prepare('UPDATE admin_users SET credential_version=credential_version+1').run();
  expect((await reset()).status).toBe(400);
  db.prepare(ISSUE_RECOVERY_SQL).bind(await hashToken(code), 'admin1').run();
  db.prepare("UPDATE admin_users SET status='LOCKED'").run();
  expect((await reset()).status).toBe(400);
});
