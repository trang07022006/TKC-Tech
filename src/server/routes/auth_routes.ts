import { Hono } from 'hono';
import { AuthService, SESSION_TTL_SECONDS } from '../auth/auth_service';
import type { AppDatabase } from '../db/app_database';
import { readEnvString, isProductionRuntime, type RuntimeEnv } from '../runtime_env';
import { D1RateLimiter, formatSafeApiError, validatePasswordPolicy } from '../security';
import { redeemRecoveryCode } from '../auth/password_recovery';
import { getTrustedClientIp } from '../utils/request_ip';

export const SESSION_COOKIE_NAME = 'tkc_session';

export function extractSessionCookie(cookieHeader?: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${SESSION_COOKIE_NAME}=`)) {
      const val = trimmed.slice(SESSION_COOKIE_NAME.length + 1).trim();
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

function shouldUseSecureCookie(c: any, env?: RuntimeEnv): boolean {
  const trustProxy =
    readEnvString(env, 'TRUST_PROXY') === 'true' || readEnvString(env, 'CF_WORKER') === 'true';
  return (
    c.req.url.startsWith('https://') ||
    (trustProxy && c.req.header('x-forwarded-proto') === 'https') ||
    readEnvString(env, 'COOKIE_SECURE') === 'true'
  );
}

export function buildSessionCookie(c: any, token: string, env?: RuntimeEnv): string {
  const isSecure = shouldUseSecureCookie(c, env);
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${SESSION_TTL_SECONDS}; SameSite=Strict${isSecure ? '; Secure' : ''}`;
}

export function buildClearSessionCookie(c: any, env?: RuntimeEnv): string {
  const isSecure = shouldUseSecureCookie(c, env);
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict${isSecure ? '; Secure' : ''}`;
}

export function createAuthRoutes(db: AppDatabase, authService: AuthService, env?: RuntimeEnv) {
  const router = new Hono<{
    Variables: { user?: any; userId?: number; authSource?: string; csrfToken?: string };
  }>();

  router.post('/login', async (c) => {
    try {
      const body = await c.req.json();
      const { username, password } = body;
      if (!username || !password) {
        return c.json({ error: 'Username and password required' }, 400);
      }

      const ip = getTrustedClientIp(c, env);
      const userAgent = c.req.header('user-agent') || 'Unknown';

      const result = await authService.login(username, password, ip, userAgent);

      c.header('Set-Cookie', buildSessionCookie(c, result.token, env));
      c.header('Cache-Control', 'no-store');

      return c.json({
        token: result.token,
        csrfToken: result.csrfToken,
        expiresInSeconds: SESSION_TTL_SECONDS,
        user: {
          id: result.user.id,
          username: result.user.username,
          full_name: result.user.full_name,
          status: result.user.status,
        },
      });
    } catch (err: any) {
      const rawMsg = String(err?.message || 'Login failed');
      const isDbFault = /D1_|SQLITE_/i.test(rawMsg);
      const msg = isDbFault ? formatSafeApiError(err, isProductionRuntime(env)) : rawMsg;
      c.header('Cache-Control', 'no-store');
      return c.json({ error: msg }, isDbFault ? 500 : 401);
    }
  });

  const recoveryLimit = new D1RateLimiter(db, { maxAttempts: 10, windowMs: 15 * 60_000 });
  router.post('/reset-password', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (!await recoveryLimit.consume('recover:' + getTrustedClientIp(c, env))) {
      return c.json({ error: 'RATE_LIMITED' }, 429);
    }
    const body = await c.req.json().catch(() => null);
    const { username, code, newPassword } = body ?? {};
    if (!validatePasswordPolicy(newPassword).valid) return c.json({ error: 'PASSWORD_POLICY' }, 400);
    if (typeof username !== 'string' || !username.trim() || username.length > 128 ||
        typeof code !== 'string' || !/^[a-f0-9]{32}$/i.test(code)) {
      return c.json({ error: 'INVALID_RECOVERY' }, 400);
    }
    try {
      const ok = await redeemRecoveryCode(db, username.trim(), code.toLowerCase(), newPassword);
      if (!ok) return c.json({ error: 'INVALID_RECOVERY' }, 400);
      await recoveryLimit.reset('login:' + username.trim().toLowerCase() + '_' + getTrustedClientIp(c, env));
      c.header('Set-Cookie', buildClearSessionCookie(c, env));
      return c.json({ success: true });
    } catch {
      return c.json({ error: 'SERVICE_UNAVAILABLE' }, 503);
    }
  });

  router.post('/logout', async (c) => {
    const authHeader = c.req.header('Authorization');
    const bearerToken = authHeader?.replace(/^Bearer\s+/i, '').trim();
    const cookieToken = extractSessionCookie(c.req.header('Cookie'));

    if (bearerToken) {
      await authService.revokeSession(bearerToken);
    }
    if (cookieToken && cookieToken !== bearerToken) {
      await authService.revokeSession(cookieToken);
    }

    c.header('Set-Cookie', buildClearSessionCookie(c, env));
    c.header('Cache-Control', 'no-store');
    return c.json({ success: true, message: 'Logged out successfully' });
  });

  router.get('/me', async (c) => {
    const user = c.get('user');
    if (!user) {
      c.header('Cache-Control', 'no-store');
      return c.json({ error: 'Unauthorized' }, 401);
    }
    c.header('Cache-Control', 'no-store');
    return c.json({
      csrfToken: c.get('csrfToken') || undefined,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        status: user.status,
      },
    });
  });

  router.post('/change-password', async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    try {
      const body = await c.req.json();
      const oldPassword = body.oldPassword ?? body.old_password;
      const newPassword = body.newPassword ?? body.new_password;
      await authService.changePassword(user.id, oldPassword, newPassword);
      c.header('Set-Cookie', buildClearSessionCookie(c, env));
      c.header('Cache-Control', 'no-store');
      return c.json({ success: true, message: 'Đổi mật khẩu thành công' });
    } catch (err: any) {
      return c.json({ error: err.message }, 400);
    }
  });

  router.post('/users/:id/lock', async (c) => {
    const caller = c.get('user');
    if (!caller) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const targetId = parseInt(c.req.param('id'), 10);
    try {
      await authService.lockAdminUser(targetId, caller.id);
      return c.json({ success: true, message: 'Đã khóa tài khoản thành công' });
    } catch (err: any) {
      return c.json({ error: err.message }, 400);
    }
  });

  return router;
}
