import { Hono } from 'hono';
import { AuthService } from '../auth/auth_service';
import { D1DatabaseLocal } from '../db/d1_adapter';

export function createAuthRoutes(_db: D1DatabaseLocal, authService: AuthService) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();

  // POST /api/auth/login
  router.post('/login', async (c) => {
    try {
      const body = await c.req.json();
      const { username, password } = body;
      if (!username || !password) {
        return c.json({ error: 'Username and password required' }, 400);
      }

      const ip = c.req.header('x-forwarded-for') || '127.0.0.1';
      const userAgent = c.req.header('user-agent') || 'Unknown';

      const result = await authService.login(username, password, ip, userAgent);

      return c.json({
        token: result.token,
        user: {
          id: result.user.id,
          username: result.user.username,
          full_name: result.user.full_name,
          status: result.user.status,
        },
      });
    } catch (err: any) {
      const msg = err.message || 'Login failed';
      return c.json({ error: msg }, 401);
    }
  });

  // POST /api/auth/logout
  router.post('/logout', async (c) => {
    const authHeader = c.req.header('Authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '');
    if (token) {
      await authService.revokeSession(token);
    }
    return c.json({ success: true, message: 'Logged out successfully' });
  });

  // GET /api/auth/me
  router.get('/me', async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }
    return c.json({
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        status: user.status,
      },
    });
  });

  // POST /api/auth/change-password
  router.post('/change-password', async (c) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    try {
      const body = await c.req.json();
      const { oldPassword, newPassword } = body;
      await authService.changePassword(user.id, oldPassword, newPassword);
      return c.json({ success: true, message: 'Đổi mật khẩu thành công' });
    } catch (err: any) {
      return c.json({ error: err.message }, 400);
    }
  });

  // POST /api/auth/users/:id/lock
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
