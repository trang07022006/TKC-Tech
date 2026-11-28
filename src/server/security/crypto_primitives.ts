import crypto from 'node:crypto';
import { promisify } from 'node:util';

const pbkdf2Async = promisify(crypto.pbkdf2);

export const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_KEY_LENGTH = 32; // 256-bit

export interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

export const DEFAULT_SCRYPT_PARAMS: Readonly<ScryptParams> = Object.freeze({
  N: 32768, // 2^15 (~32 MB RAM)
  r: 8,
  p: 1,
});

export const LEGACY_SCRYPT_PARAMS: Readonly<ScryptParams> = Object.freeze({
  N: 16384, // Node.js scryptSync default (2^14)
  r: 8,
  p: 1,
});

const MAX_SCRYPT_N = 131072; // 2^17 cap to prevent memory DoS from untrusted parameters
const MAX_SCRYPT_R = 16;
const MAX_SCRYPT_P = 4;

/**
 * Generates a cryptographically secure random hex string using Node CSPRNG.
 */
export function generateRandomHex(byteCount = 16): string {
  if (!Number.isInteger(byteCount) || byteCount <= 0 || byteCount > 1024) {
    throw new Error('INVALID_BYTE_COUNT: Số byte ngẫu nhiên phải là số nguyên từ 1 đến 1024');
  }
  return crypto.randomBytes(byteCount).toString('hex');
}

/**
 * Generates a URL-safe base64url cryptographically secure token.
 */
export function generateSecureToken(byteCount = 32): string {
  if (!Number.isInteger(byteCount) || byteCount <= 0 || byteCount > 1024) {
    throw new Error('INVALID_BYTE_COUNT: Số byte token phải là số nguyên từ 1 đến 1024');
  }
  return crypto.randomBytes(byteCount).toString('base64url');
}

/**
 * Computes lowercase hexadecimal SHA-256 digest.
 */
export function sha256Hex(input: string | Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/**
 * Constant-time string comparison resistant to both content and length timing leaks.
 */
export function timingSafeCompare(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  const digestA = crypto.createHash('sha256').update(bufA).digest();
  const digestB = crypto.createHash('sha256').update(bufB).digest();
  const hashesMatch = crypto.timingSafeEqual(digestA, digestB);
  return hashesMatch && bufA.length === bufB.length;
}

/**
 * Derives a domain-separated subkey using RFC 5869 HKDF-SHA256.
 */
export function deriveKeyHkdf(
  masterSecret: string | Buffer,
  salt: string | Buffer,
  info: string,
  keyLength = 32
): Buffer {
  const ikm = typeof masterSecret === 'string' ? Buffer.from(masterSecret, 'utf-8') : masterSecret;
  if (ikm.length === 0) {
    throw new Error('EMPTY_MASTER_SECRET: Khóa gốc HKDF không được để trống');
  }
  if (!Number.isInteger(keyLength) || keyLength < 16 || keyLength > 64) {
    throw new Error('INVALID_KEY_LENGTH: Độ dài khóa dẫn xuất phải từ 16 đến 64 bytes');
  }
  const saltBuf = typeof salt === 'string' ? Buffer.from(salt, 'utf-8') : salt;
  const infoBuf = Buffer.from(info, 'utf-8');
  return Buffer.from(crypto.hkdfSync('sha256', ikm, saltBuf, infoBuf, keyLength));
}

/**
 * Derives a memory-hard symmetric key from a human passphrase using scrypt.
 * Validates cost bounds to prevent untrusted KDF parameters from exhausting RAM.
 */
export function deriveKeyScrypt(
  passphrase: string,
  salt: Buffer,
  keyLength = 32,
  params: Partial<ScryptParams> = DEFAULT_SCRYPT_PARAMS
): Buffer {
  const N = params.N ?? DEFAULT_SCRYPT_PARAMS.N;
  const r = params.r ?? DEFAULT_SCRYPT_PARAMS.r;
  const p = params.p ?? DEFAULT_SCRYPT_PARAMS.p;

  const isPowerOfTwo = N >= 1024 && (N & (N - 1)) === 0;
  if (!isPowerOfTwo || N > MAX_SCRYPT_N || r < 1 || r > MAX_SCRYPT_R || p < 1 || p > MAX_SCRYPT_P) {
    throw new Error('INVALID_SCRYPT_PARAMS: Tham số KDF scrypt không hợp lệ hoặc vượt ngưỡng an toàn');
  }
  if (!Buffer.isBuffer(salt) || salt.length < 8) {
    throw new Error('INVALID_SCRYPT_SALT: Salt scrypt tối thiểu 8 bytes');
  }

  const maxmem = Math.max(64 * 1024 * 1024, 256 * N * r);
  return crypto.scryptSync(passphrase, salt, keyLength, { N, r, p, maxmem });
}

/**
 * Signs a payload using HMAC-SHA256 and returns lowercase hex signature.
 */
export function signHmacSha256(payload: string | Buffer, secret: string | Buffer): string {
  if (!secret || (typeof secret === 'string' && secret.length === 0) || (Buffer.isBuffer(secret) && secret.length === 0)) {
    throw new Error('EMPTY_HMAC_SECRET: Khóa ký HMAC không được để trống');
  }
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

/**
 * Verifies an HMAC-SHA256 hex signature in constant time.
 */
export function verifyHmacSha256(
  payload: string | Buffer,
  signatureHex: string,
  secret: string | Buffer
): boolean {
  if (!signatureHex || typeof signatureHex !== 'string') return false;
  try {
    const expected = signHmacSha256(payload, secret);
    return timingSafeCompare(expected, signatureHex.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Hashes a password with PBKDF2-HMAC-SHA256 (100,000 iterations, 256-bit output).
 * Bit-for-bit compatible with existing TKC Tech stored admin password hashes.
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const derived = await pbkdf2Async(
    Buffer.from(password, 'utf-8'),
    Buffer.from(salt, 'utf-8'),
    PBKDF2_ITERATIONS,
    PBKDF2_KEY_LENGTH,
    'sha256'
  );
  return derived.toString('hex');
}

/**
 * Produces a self-describing memory-hard scrypt password hash (`scrypt$v1$N$r$p$saltHex$hashHex`).
 */
export function hashPasswordScrypt(
  password: string,
  saltHex = generateRandomHex(16),
  params: ScryptParams = DEFAULT_SCRYPT_PARAMS
): string {
  const saltBuf = Buffer.from(saltHex, 'hex');
  const derived = deriveKeyScrypt(password, saltBuf, 32, params);
  return `scrypt$v1$${params.N}$${params.r}$${params.p}$${saltHex}$${derived.toString('hex')}`;
}

/**
 * Verifies a password against either a versioned `scrypt$v1$...` hash
 * or a legacy PBKDF2-SHA256 hex hash using constant-time comparison.
 */
export async function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  if (typeof password !== 'string' || typeof expectedHash !== 'string' || !expectedHash) {
    return false;
  }

  if (expectedHash.startsWith('scrypt$v1$')) {
    const parts = expectedHash.split('$');
    if (parts.length !== 7) return false;
    const N = Number(parts[2]);
    const r = Number(parts[3]);
    const p = Number(parts[4]);
    const embeddedSaltHex = parts[5];
    const storedHex = parts[6];
    try {
      const derived = deriveKeyScrypt(password, Buffer.from(embeddedSaltHex, 'hex'), 32, { N, r, p });
      return timingSafeCompare(derived.toString('hex'), storedHex);
    } catch {
      return false;
    }
  }

  const computedHash = await hashPassword(password, salt);
  return timingSafeCompare(computedHash, expectedHash);
}

/**
 * Hashes a session token, CSRF derivation input, or lookup token with SHA-256.
 */
export async function hashToken(token: string): Promise<string> {
  return sha256Hex(token);
}
