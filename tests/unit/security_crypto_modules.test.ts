import { describe, it, expect, afterEach } from 'vitest';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  generateRandomHex,
  generateSecureToken,
  sha256Hex,
  timingSafeCompare,
  deriveKeyHkdf,
  deriveKeyScrypt,
  signHmacSha256,
  verifyHmacSha256,
  hashPassword,
  hashPasswordScrypt,
  verifyPassword,
  hashToken,
  encryptField,
  decryptField,
  decryptFieldWithFallback,
  rotateFieldEncryption,
  isEncryptedField,
  createSlidingRateLimiter,
  sanitizeAuditPayload,
  validatePasswordPolicy,
  sanitizePlainText,
  validateIsoDate,
  createSignedExpiringToken,
  verifySignedExpiringToken,
  formatSafeApiError,
} from '../../src/server/security';
import {
  encryptBackupData,
  decryptBackupData,
  type EncryptedBackupPackage,
} from '../../src/server/utils/backup_crypto';
import { createTestDb } from '../helpers/test_db';
import { ExchangeRateService } from '../../src/server/services/exchange_rate_service';

describe('Core Security & Encryption Modules (src/server/security)', () => {
  const origAppKey = process.env.APP_ENCRYPTION_KEY;
  const origBackupKey = process.env.BACKUP_KEY;

  afterEach(() => {
    if (origAppKey === undefined) delete process.env.APP_ENCRYPTION_KEY;
    else process.env.APP_ENCRYPTION_KEY = origAppKey;
    if (origBackupKey === undefined) delete process.env.BACKUP_KEY;
    else process.env.BACKUP_KEY = origBackupKey;
  });

  it('1. crypto_primitives: CSPRNG, timingSafeCompare, HKDF domain separation, scrypt & HMAC-SHA256', async () => {
    const h1 = generateRandomHex(16);
    const h2 = generateRandomHex(16);
    expect(h1).toMatch(/^[a-f0-9]{32}$/);
    expect(h1).not.toBe(h2);

    const tok = generateSecureToken(32);
    expect(tok).toMatch(/^[A-Za-z0-9_-]{43}$/);

    expect(timingSafeCompare('secret-abc', 'secret-abc')).toBe(true);
    expect(timingSafeCompare('secret-abc', 'secret-abd')).toBe(false);
    expect(timingSafeCompare('short', 'much-longer-string')).toBe(false);

    // HKDF domain separation produces distinct 32-byte subkeys for different info strings
    const kField = deriveKeyHkdf('MasterKey_2026!', 'salt-v1', 'field:k1', 32);
    const kToken = deriveKeyHkdf('MasterKey_2026!', 'salt-v1', 'token:k1', 32);
    expect(kField.length).toBe(32);
    expect(kField.equals(kToken)).toBe(false);

    // scrypt rejects unsafe / DoS parameters
    const salt = crypto.randomBytes(16);
    const sk = deriveKeyScrypt('StrongPass#2026', salt, 32, { N: 16384, r: 8, p: 1 });
    expect(sk.length).toBe(32);
    expect(() => deriveKeyScrypt('StrongPass#2026', salt, 32, { N: 1024 * 1024, r: 8, p: 1 })).toThrow(
      /INVALID_SCRYPT_PARAMS/
    );

    // HMAC-SHA256 sign & verify
    const sig = signHmacSha256('order:42:paid', 'hmac-secret-key');
    expect(verifyHmacSha256('order:42:paid', sig, 'hmac-secret-key')).toBe(true);
    expect(verifyHmacSha256('order:42:paid', sig, 'wrong-secret')).toBe(false);
    expect(verifyHmacSha256('order:42:tampered', sig, 'hmac-secret-key')).toBe(false);

    // PBKDF2 hashPassword stays bit-for-bit compatible with Web Crypto PBKDF2-SHA256
    const pwHash = await hashPassword('TkcTech@Admin1_2026', '0123456789abcdef0123456789abcdef');
    expect(pwHash).toMatch(/^[a-f0-9]{64}$/);
    expect(await verifyPassword('TkcTech@Admin1_2026', '0123456789abcdef0123456789abcdef', pwHash)).toBe(true);
    expect(await verifyPassword('WrongPass@2026', '0123456789abcdef0123456789abcdef', pwHash)).toBe(false);

    // Versioned scrypt password hashing + verifyPassword auto-detection
    const scryptHash = hashPasswordScrypt('ModernPass#2026', undefined, { N: 16384, r: 8, p: 1 });
    expect(scryptHash.startsWith('scrypt$v1$16384$8$1$')).toBe(true);
    expect(await verifyPassword('ModernPass#2026', '', scryptHash)).toBe(true);
    expect(await verifyPassword('WrongPass#2026', '', scryptHash)).toBe(false);

    expect(await hashToken('abc')).toBe(sha256Hex('abc'));
  });

  it('2. field_crypto: AES-256-GCM envelope with unique IV, AAD context binding, tamper rejection & key rotation', () => {
    const key1 = 'AppMasterKey_Primary_2026!';
    const key2 = 'AppMasterKey_Rotated_2027!';
    const aad = 'store_settings:google_sheets_api_key:1';

    const encA = encryptField('AIzaSyDemoSecretKey12345', key1, { aad, kid: 'k1' });
    const encB = encryptField('AIzaSyDemoSecretKey12345', key1, { aad, kid: 'k1' });

    expect(isEncryptedField(encA)).toBe(true);
    expect(encA).not.toBe(encB); // Random 96-bit IV guarantees semantic security
    expect(encA).not.toContain('AIzaSyDemoSecretKey12345');

    // Correct decryption
    expect(decryptField(encA, key1, { aad })).toBe('AIzaSyDemoSecretKey12345');

    // Fails closed on wrong key, wrong AAD, or tampered ciphertext
    expect(() => decryptField(encA, key2, { aad })).toThrow(/FIELD_DECRYPT_FAILED/);
    expect(() => decryptField(encA, key1, { aad: 'store_settings:other_col:2' })).toThrow(/FIELD_DECRYPT_FAILED/);
    const parts = encA.split(':');
    parts[5] = Buffer.from('tampered-bytes').toString('base64');
    expect(() => decryptField(parts.join(':'), key1, { aad })).toThrow(/FIELD_DECRYPT_FAILED/);

    // Key rotation re-encrypts seamlessly under key2/k2
    const rotated = rotateFieldEncryption(encA, key1, key2, { aad, newKid: 'k2' });
    expect(rotated.startsWith('enc:v1:k2:')).toBe(true);
    expect(decryptField(rotated, key2, { aad })).toBe('AIzaSyDemoSecretKey12345');
    expect(() => decryptField(rotated, key1, { aad })).toThrow(/FIELD_DECRYPT_FAILED/);

    // Legacy plaintext fallback works transparently
    expect(decryptFieldWithFallback('legacy-plain-key', key1, { aad })).toBe('legacy-plain-key');
    expect(decryptFieldWithFallback(rotated, key2, { aad })).toBe('AIzaSyDemoSecretKey12345');
  });

  it('3. ExchangeRateService encrypts google_sheets_api_key at rest in SQLite when APP_ENCRYPTION_KEY is set', async () => {
    process.env.APP_ENCRYPTION_KEY = 'TKC_App_Field_Enc_Key_2026!';
    const db = createTestDb();
    try {
      const seenUrls: string[] = [];
      const mockFetch = (async (url: string) => {
        seenUrls.push(String(url));
        return new Response(
          JSON.stringify({
            values: [
              ['USD', 25450],
              ['TWD', 790],
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as unknown as typeof fetch;

      const svc = new ExchangeRateService(db, mockFetch);
      const settings = await svc.updateConfig({
        apiKey: 'AIzaSySecretKey_AtRest_9999',
        spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
        sheetRange: 'A1:B2',
      });

      // Masked response works properly and never leaks raw key
      expect(settings.hasApiKey).toBe(true);
      expect(settings.maskedApiKey).toBe('AIza••••••••9999');

      // Raw SQLite column MUST contain encrypted envelope, NEVER plaintext secret!
      const rawRow = db
        .prepare('SELECT google_sheets_api_key FROM store_settings WHERE id = 1')
        .first<{ google_sheets_api_key: string }>();
      expect(rawRow?.google_sheets_api_key).toMatch(/^enc:v1:k1:/);
      expect(rawRow?.google_sheets_api_key).not.toContain('AIzaSySecretKey_AtRest_9999');

      // Sync transparently decrypts the key to query Google Sheets API
      const rates = await svc.syncRates({ force: true, strictGoogle: true });
      expect(rates.source).toBe('GOOGLE_SHEETS_API');
      expect(rates.usdVnd).toBe(25450);
      expect(rates.twdVnd).toBe(790);
      expect(seenUrls[0]).toContain('key=AIzaSySecretKey_AtRest_9999');
    } finally {
      db.close();
    }
  });

  it('4. security_guards: bounded rate limiter, recursive audit sanitizer, password policy, signed expiring tokens & safe errors', () => {
    // Bounded sliding rate limiter with eviction
    const limiter = createSlidingRateLimiter({ maxAttempts: 2, windowMs: 1000, lockoutMs: 5000, maxKeys: 3 });
    expect(limiter.consume('ip:1', 100)).toBe(true);
    expect(limiter.consume('ip:1', 200)).toBe(true);
    expect(limiter.consume('ip:1', 300)).toBe(false);
    expect(limiter.consume('ip:1', 1200)).toBe(true); // Window reset

    // Evicts oldest keys past maxKeys
    limiter.consume('ip:2', 1200);
    limiter.consume('ip:3', 1200);
    limiter.consume('ip:4', 1200);
    expect(limiter.size()).toBeLessThanOrEqual(3);

    // Recursive audit payload sanitization scrubs secrets & raw VN phones
    const scrubbed = sanitizeAuditPayload({
      store_name: 'TKC Tech',
      apiKey: 'AIzaSecret123',
      password_hash: 'deadbeef',
      bank_account_no: '0123456789012',
      nested: {
        note: 'Khách gọi từ 0912345678 và +84987654321',
        token: 'raw-session-token',
      },
    });
    expect(scrubbed.apiKey).toBe('[REDACTED]');
    expect(scrubbed.password_hash).toBe('[REDACTED]');
    expect(scrubbed.bank_account_no).toBe('[REDACTED]');
    expect(scrubbed.nested.token).toBe('[REDACTED]');
    expect(scrubbed.nested.note).not.toContain('0912345678');
    expect(scrubbed.nested.note).not.toContain('+84987654321');
    expect(scrubbed.nested.note).toContain('[REDACTED_PHONE]');

    // Password policy
    expect(validatePasswordPolicy('short').valid).toBe(false);
    expect(validatePasswordPolicy('        ').valid).toBe(false);
    expect(validatePasswordPolicy('12345678').valid).toBe(false);
    expect(validatePasswordPolicy('TKC_Strong_Pass_2026!').valid).toBe(true);

    // Text sanitization & ISO date validation
    expect(sanitizePlainText('  Hello\u0000World\u0007  ', 20)).toBe('HelloWorld');
    expect(validateIsoDate('2026-02-28')).toBe(true);
    expect(validateIsoDate('2026-02-30')).toBe(false);
    expect(validateIsoDate('2026-13-01')).toBe(false);

    // Signed expiring tokens
    const now = 1_700_000_000_000;
    const signed = createSignedExpiringToken({ userId: 7, scope: 'reset' }, 'TokenSecret#99', 60, now);
    expect(verifySignedExpiringToken(signed, 'TokenSecret#99', now + 30_000)).toMatchObject({
      userId: 7,
      scope: 'reset',
    });
    expect(verifySignedExpiringToken(signed, 'TokenSecret#99', now + 61_000)).toBeNull(); // Expired
    expect(verifySignedExpiringToken(signed, 'WrongSecret', now + 10_000)).toBeNull(); // Bad key
    expect(verifySignedExpiringToken(`${signed.slice(0, -2)}00`, 'TokenSecret#99', now + 10_000)).toBeNull(); // Tampered

    // Safe API error redaction in production vs preserving domain codes
    expect(formatSafeApiError(new Error('SQLITE_ERROR: no such table: secret_tbl'), true)).toContain(
      'INTERNAL_SERVER_ERROR'
    );
    expect(formatSafeApiError(new Error('SQLITE_ERROR: no such table: secret_tbl'), true)).not.toContain('SQLITE_ERROR');
    expect(formatSafeApiError(new Error('ENOENT: no such file /var/data/tkc.db'), true)).toContain(
      'INTERNAL_SERVER_ERROR'
    );
    expect(formatSafeApiError(new Error('INVALID_PHONE: Sai định dạng SĐT'), true)).toBe(
      'INVALID_PHONE: Sai định dạng SĐT'
    );
  });

  it('5. backup_crypto: hardened scrypt+AAD encryption AND 100% backward compatibility with legacy V1 backups', () => {
    const samplePayload = JSON.stringify({ version: '1.1.0', tables: { partners: [] } });
    const pass = 'Backup_Strong_Key_2026!';

    // Upgraded V1 includes explicit kdfParams (N=32768) and AAD
    const upgradedPkg = encryptBackupData(samplePayload, pass);
    expect(upgradedPkg.kdfParams).toEqual({ N: 32768, r: 8, p: 1 });
    expect(upgradedPkg.aad).toBe('TKC_ENCRYPTED_BACKUP_V1:aes-256-gcm:scrypt');
    expect(decryptBackupData(upgradedPkg, pass)).toBe(samplePayload);

    // Tampering AAD fails authentication
    expect(() => decryptBackupData({ ...upgradedPkg, aad: 'TAMPERED_AAD' }, pass)).toThrow(/LỖI GIẢI MÃ/);

    // Simulate legacy V1 backup created before kdfParams/aad were added (default Node scrypt N=16384, no AAD)
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const legacyKey = crypto.scryptSync(pass, salt, 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', legacyKey, iv);
    const ct = Buffer.concat([cipher.update(samplePayload, 'utf-8'), cipher.final()]);
    const legacyPkg: EncryptedBackupPackage = {
      format: 'TKC_ENCRYPTED_BACKUP_V1',
      cipher: 'aes-256-gcm',
      kdf: 'scrypt',
      salt: salt.toString('hex'),
      iv: iv.toString('hex'),
      tag: cipher.getAuthTag().toString('hex'),
      ciphertext: ct.toString('base64'),
      sha256: sha256Hex(ct),
      createdAt: new Date().toISOString(),
    };
    expect(decryptBackupData(legacyPkg, pass)).toBe(samplePayload);
  });

  it('6. All handwritten security modules stay modular (< 500 lines each)', () => {
    const files = [
      'src/server/security/crypto_primitives.ts',
      'src/server/security/field_crypto.ts',
      'src/server/security/security_guards.ts',
      'src/server/security/index.ts',
      'src/server/auth/crypto.ts',
      'src/server/utils/backup_crypto.ts',
      'src/server/services/exchange_rate_service.ts',
    ];
    for (const rel of files) {
      const lines = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8').split(/\r?\n/).length;
      expect(lines, `${rel} (${lines} lines) must stay < 500 lines`).toBeLessThan(500);
    }
  });
});
