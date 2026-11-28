import { signHmacSha256, verifyHmacSha256 } from './crypto_primitives';

export interface SlidingRateLimiterOptions {
  maxAttempts: number;
  windowMs: number;
  lockoutMs?: number;
  maxKeys?: number;
}

interface RateBucket {
  count: number;
  windowStart: number;
  lockedUntil: number;
}

export interface SlidingRateLimiter {
  /** Atomically consumes 1 hit if under limit; returns false when rate-limited */
  consume(key: string, now?: number, override?: { maxAttempts?: number; windowMs?: number }): boolean;
  /** Checks whether key is currently locked/rate-limited without consuming an attempt */
  isBlocked(key: string, now?: number): boolean;
  /** Returns remaining block/window duration in milliseconds (0 if not blocked) */
  getRetryAfterMs(key: string, now?: number): number;
  /** Records a failed attempt and locks when maxAttempts is reached (for login brute-force) */
  recordFailure(key: string, now?: number): { failures: number; lockedUntil: number };
  /** Clears a single key or all keys */
  reset(key?: string): void;
  size(): number;
}

/**
 * Creates a bounded in-memory sliding-window / lockout rate limiter immune to Map memory exhaustion.
 */
export function createSlidingRateLimiter(opts: SlidingRateLimiterOptions): SlidingRateLimiter {
  const maxKeys = opts.maxKeys ?? 5000;
  const lockoutMs = opts.lockoutMs ?? opts.windowMs;
  const buckets = new Map<string, RateBucket>();

  const prune = (now: number) => {
    if (buckets.size < maxKeys) return;
    for (const [k, b] of buckets.entries()) {
      const expiredLock = b.lockedUntil > 0 && b.lockedUntil <= now;
      const expiredWindow = b.lockedUntil === 0 && now - b.windowStart > opts.windowMs;
      if (expiredLock || expiredWindow) {
        buckets.delete(k);
      }
    }
    while (buckets.size >= maxKeys) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  };

  return {
    consume(key: string, now = Date.now(), override?: { maxAttempts?: number; windowMs?: number }): boolean {
      const limit = override?.maxAttempts ?? opts.maxAttempts;
      const winMs = override?.windowMs ?? opts.windowMs;
      const b = buckets.get(key);
      if (!b || now - b.windowStart > winMs) {
        prune(now);
        buckets.set(key, { count: 1, windowStart: now, lockedUntil: 0 });
        return true;
      }
      if (b.count >= limit) {
        return false;
      }
      b.count += 1;
      return true;
    },

    isBlocked(key: string, now = Date.now()): boolean {
      const b = buckets.get(key);
      if (!b) return false;
      if (b.lockedUntil > now) return true;
      return b.lockedUntil === 0 && now - b.windowStart <= opts.windowMs && b.count >= opts.maxAttempts;
    },

    getRetryAfterMs(key: string, now = Date.now()): number {
      const b = buckets.get(key);
      if (!b) return 0;
      if (b.lockedUntil > now) return b.lockedUntil - now;
      if (b.count >= opts.maxAttempts && now - b.windowStart <= opts.windowMs) {
        return opts.windowMs - (now - b.windowStart);
      }
      return 0;
    },

    recordFailure(key: string, now = Date.now()) {
      prune(now);
      const current = buckets.get(key) || { count: 0, windowStart: now, lockedUntil: 0 };
      if (now - current.windowStart > opts.windowMs && current.lockedUntil <= now) {
        current.count = 0;
        current.windowStart = now;
        current.lockedUntil = 0;
      }
      current.count += 1;
      if (current.count >= opts.maxAttempts) {
        current.lockedUntil = now + lockoutMs;
      }
      buckets.set(key, current);
      return { failures: current.count, lockedUntil: current.lockedUntil };
    },

    reset(key?: string) {
      if (key === undefined) buckets.clear();
      else buckets.delete(key);
    },

    size() {
      return buckets.size;
    },
  };
}

const SENSITIVE_KEY_PATTERN =
  /(password|passphrase|secret|api[_-]?key|token|authorization|cookie|encryption[_-]?key|bank_account_no|contact_phone|^phone$)/i;
const VN_PHONE_PATTERN = /(?:\+84|84|0)(?:3|5|7|8|9)\d{8}\b/g;

/**
 * Recursively scrubs credentials, API keys, tokens, bank account numbers, and Vietnamese phone numbers
 * before writing structured objects into immutable audit_logs or diagnostic logs.
 */
export function sanitizeAuditPayload<T>(input: T, depth = 0): T {
  if (depth > 8 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    return input.replace(VN_PHONE_PATTERN, '[REDACTED_PHONE]') as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeAuditPayload(item, depth + 1)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeAuditPayload(v, depth + 1);
      }
    }
    return out as T;
  }
  return input;
}

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '00000000',
  '11111111',
  'password',
  'password123',
  'admin123',
  'admin1234',
  'qwerty123',
  'tkctech123',
]);

/**
 * Validates admin password strength and bounds (prevents trivial credentials and hashing DoS).
 */
export function validatePasswordPolicy(password: string): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'PASSWORD_TOO_SHORT: Mật khẩu mới tối thiểu 8 ký tự' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'PASSWORD_TOO_LONG: Mật khẩu không được vượt quá 128 ký tự' };
  }
  if (password.trim().length < 8) {
    return { valid: false, error: 'PASSWORD_WHITESPACE: Mật khẩu không được chỉ gồm khoảng trắng' };
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return { valid: false, error: 'PASSWORD_TOO_WEAK: Mật khẩu quá phổ biến, vui lòng chọn mật khẩu mạnh hơn' };
  }
  return { valid: true };
}

/**
 * Strips null bytes and unsafe ASCII control characters while preserving tabs/newlines.
 */
export function sanitizePlainText(input: unknown, maxLength = 500): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Strictly validates an ISO calendar date string `YYYY-MM-DD`.
 */
export function validateIsoDate(dateStr: string): boolean {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Creates a tamper-evident, time-limited HMAC-SHA256 signed token (`v1.<payload_b64url>.<sig_hex>`).
 */
export function createSignedExpiringToken(
  payload: Record<string, unknown>,
  secret: string,
  ttlSeconds = 900,
  nowMs = Date.now()
): string {
  if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
    throw new Error('INVALID_TTL: Thời hạn token phải lớn hơn 0 giây');
  }
  const body = {
    ...payload,
    iat: Math.floor(nowMs / 1000),
    exp: Math.floor(nowMs / 1000) + Math.floor(ttlSeconds),
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf-8').toString('base64url');
  const signingInput = `v1.${encoded}`;
  const sig = signHmacSha256(signingInput, secret);
  return `${signingInput}.${sig}`;
}

/**
 * Verifies a signed expiring token's HMAC-SHA256 signature and expiration time.
 * Returns decoded payload on success or `null` on invalid/tampered/expired tokens.
 */
export function verifySignedExpiringToken<T extends Record<string, unknown> = Record<string, unknown>>(
  token: string,
  secret: string,
  nowMs = Date.now()
): (T & { iat: number; exp: number }) | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  const [version, encoded, sig] = parts;
  if (!verifyHmacSha256(`${version}.${encoded}`, sig, secret)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as T & {
      iat?: number;
      exp?: number;
    };
    if (!parsed || typeof parsed.exp !== 'number') return null;
    if (Math.floor(nowMs / 1000) >= parsed.exp) return null;
    return parsed as T & { iat: number; exp: number };
  } catch {
    return null;
  }
}

const DOMAIN_ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{2,}:/;
const INTERNAL_ENGINE_ERROR_PATTERN =
  /^(?:SQLITE_|D1_|ERR_|ENOENT:|EACCES:|EPERM:|EBUSY:|EISDIR:|ECONN)|(?:no such table|no such column|syntax error|constraint failed)/i;

/**
 * Prevents leaking raw SQLite/D1/Node stack messages in production 500 responses
 * while keeping structured domain error codes intact.
 */
export function formatSafeApiError(
  err: unknown,
  isProduction = (typeof process !== 'undefined' && process?.env?.NODE_ENV === 'production') || false
): string {
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!rawMessage) {
    return 'INTERNAL_SERVER_ERROR: Lỗi máy chủ nội bộ';
  }
  if (!isProduction) {
    return rawMessage;
  }
  if (INTERNAL_ENGINE_ERROR_PATTERN.test(rawMessage)) {
    return 'INTERNAL_SERVER_ERROR: Đã xảy ra lỗi máy chủ nội bộ. Vui lòng thử lại hoặc liên hệ quản trị viên.';
  }
  if (DOMAIN_ERROR_CODE_PATTERN.test(rawMessage)) {
    return rawMessage;
  }
  return 'INTERNAL_SERVER_ERROR: Đã xảy ra lỗi máy chủ nội bộ. Vui lòng thử lại hoặc liên hệ quản trị viên.';
}
