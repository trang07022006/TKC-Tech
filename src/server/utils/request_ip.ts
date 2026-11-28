import { readEnvString, type RuntimeEnv } from '../runtime_env';

/**
 * Extracts client IP safely.
 * On Cloudflare Workers (CF_WORKER=true) or when TRUST_PROXY=true is explicitly set,
 * trusts Cloudflare's edge-authenticated CF-Connecting-IP (or X-Forwarded-For).
 */
export function getTrustedClientIp(c: any, env?: RuntimeEnv): string {
  const trustProxy =
    readEnvString(env, 'TRUST_PROXY') === 'true' || readEnvString(env, 'CF_WORKER') === 'true';

  if (trustProxy) {
    const cfIp = c.req.header('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;
    const xff = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (xff) return xff;
  }

  const socketIp =
    (c.env as any)?.incoming?.socket?.remoteAddress ||
    (c.env as any)?.remoteAddress ||
    '127.0.0.1';
  return String(socketIp).replace(/^::ffff:/, '');
}
