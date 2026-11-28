import crypto from 'node:crypto';
import { deriveKeyHkdf } from './crypto_primitives';
import { readEnvString, type RuntimeEnv } from '../runtime_env';

const ENVELOPE_PREFIX = 'enc:v1:';
const FIELD_HKDF_SALT = 'tkc-tech-field-encryption-v1';
const IV_BYTES = 12; // Standard 96-bit GCM nonce
const TAG_BYTES = 16; // 128-bit GCM auth tag

export interface FieldCryptoOptions {
  /** Additional Authenticated Data binding ciphertext to its table/column/row context */
  aad?: string;
  /** Logical key identifier for seamless key rotation (alphanumeric, dash, underscore) */
  kid?: string;
}

/**
 * Returns true if the value is formatted as a TKC Tech AES-256-GCM encrypted field envelope.
 */
export function isEncryptedField(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

/**
 * Resolves the application field-encryption master secret from environment variables.
 * Prefers dedicated `APP_ENCRYPTION_KEY`, falling back to `BACKUP_KEY` / `BACKUP_ENCRYPTION_KEY`.
 * Returns empty string if no valid secret (>= 8 chars) is configured.
 */
export function resolveAppEncryptionKey(env?: RuntimeEnv): string {
  const candidate = readEnvString(env, 'APP_ENCRYPTION_KEY', 'BACKUP_KEY', 'BACKUP_ENCRYPTION_KEY');
  return candidate.length >= 8 ? candidate : '';
}

function validateMasterKey(masterKey: string): string {
  const trimmed = (masterKey || '').trim();
  if (trimmed.length < 8) {
    throw new Error('INVALID_FIELD_KEY: Khóa mã hóa trường dữ liệu phải có tối thiểu 8 ký tự.');
  }
  return trimmed;
}

function normalizeKid(kid?: string): string {
  const clean = (kid || 'k1').trim();
  if (!/^[a-zA-Z0-9_-]{1,24}$/.test(clean)) {
    throw new Error('INVALID_KEY_ID: Mã định danh khóa (kid) chỉ gồm chữ, số, gạch ngang hoặc gạch dưới.');
  }
  return clean;
}

function deriveFieldAesKey(masterKey: string, kid: string): Buffer {
  return deriveKeyHkdf(masterKey, FIELD_HKDF_SALT, `tkc-field-aes-256-gcm:${kid}`, 32);
}

/**
 * Encrypts a sensitive string value for storage at rest using AES-256-GCM + HKDF-SHA256 subkey.
 * Envelope format: `enc:v1:<kid>:<iv_hex>:<tag_hex>:<ciphertext_base64>`
 */
export function encryptField(
  plaintext: string,
  masterKey: string,
  options: FieldCryptoOptions = {}
): string {
  const key = validateMasterKey(masterKey);
  const kid = normalizeKid(options.kid);
  const aesKey = deriveFieldAesKey(key, kid);
  const iv = crypto.randomBytes(IV_BYTES);

  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
  if (options.aad) {
    cipher.setAAD(Buffer.from(options.aad, 'utf-8'));
  }

  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf-8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENVELOPE_PREFIX}${kid}:${iv.toString('hex')}:${tag.toString('hex')}:${ciphertext.toString('base64')}`;
}

/**
 * Authenticates and decrypts an `enc:v1:...` field envelope using AES-256-GCM.
 * Fails closed if the master key is wrong, ciphertext/tag was tampered, or AAD context mismatches.
 */
export function decryptField(
  encoded: string,
  masterKey: string,
  options: Pick<FieldCryptoOptions, 'aad'> = {}
): string {
  if (!isEncryptedField(encoded)) {
    throw new Error('INVALID_ENCRYPTED_FIELD: Chuỗi đầu vào không phải định dạng mã hóa enc:v1.');
  }
  const key = validateMasterKey(masterKey);
  const parts = encoded.split(':');
  // ['enc', 'v1', kid, ivHex, tagHex, ciphertextB64]
  if (parts.length !== 6) {
    throw new Error('CORRUPT_ENCRYPTED_FIELD: Cấu trúc gói mã hóa trường dữ liệu không hợp lệ.');
  }

  const [, , kid, ivHex, tagHex, ciphertextB64] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error('CORRUPT_ENCRYPTED_FIELD: Độ dài IV hoặc AuthTag không hợp lệ.');
  }

  const aesKey = deriveFieldAesKey(key, normalizeKid(kid));
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  if (options.aad) {
    decipher.setAAD(Buffer.from(options.aad, 'utf-8'));
  }
  decipher.setAuthTag(tag);

  try {
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(ciphertextB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf-8');
  } catch {
    throw new Error(
      'FIELD_DECRYPT_FAILED: Không thể giải mã trường bảo mật (sai khóa APP_ENCRYPTION_KEY/BACKUP_KEY hoặc dữ liệu bị thay đổi).'
    );
  }
}

/**
 * Transparently reads either a legacy plaintext column or an `enc:v1:...` encrypted column.
 */
export function decryptFieldWithFallback(
  storedValue: string,
  masterKey = resolveAppEncryptionKey(),
  options: Pick<FieldCryptoOptions, 'aad'> = {}
): string {
  if (!storedValue) return '';
  if (!isEncryptedField(storedValue)) {
    return storedValue;
  }
  return decryptField(storedValue, masterKey, options);
}

/**
 * Re-encrypts an existing encrypted field under a new master key and/or key ID.
 */
export function rotateFieldEncryption(
  encoded: string,
  oldMasterKey: string,
  newMasterKey: string,
  options: { aad?: string; newKid?: string } = {}
): string {
  const plaintext = isEncryptedField(encoded)
    ? decryptField(encoded, oldMasterKey, { aad: options.aad })
    : encoded;
  return encryptField(plaintext, newMasterKey, {
    aad: options.aad,
    kid: options.newKid || 'k2',
  });
}
