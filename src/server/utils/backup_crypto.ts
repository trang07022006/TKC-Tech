import crypto from 'node:crypto';
import { promisify } from 'node:util';
import {
  DEFAULT_SCRYPT_PARAMS,
  LEGACY_SCRYPT_PARAMS,
  PBKDF2_ITERATIONS,
  deriveKeyScrypt,
  sha256Hex,
  timingSafeCompare,
  type ScryptParams,
} from '../security/crypto_primitives';

const pbkdf2Async = promisify(crypto.pbkdf2);
const BACKUP_GCM_AAD_SCRYPT = 'TKC_ENCRYPTED_BACKUP_V1:aes-256-gcm:scrypt';
const BACKUP_GCM_AAD_PBKDF2 = 'TKC_ENCRYPTED_BACKUP_V1:aes-256-gcm:pbkdf2-sha256';

export interface EncryptedBackupPackage {
  format: 'TKC_ENCRYPTED_BACKUP_V1';
  cipher: 'aes-256-gcm';
  kdf: 'scrypt' | 'pbkdf2-sha256';
  kdfParams?: ScryptParams | { iterations: number; digest: 'sha256' };
  aad?: string;
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
  sha256: string;
  createdAt: string;
}

export function isEncryptedPackage(data: any): data is EncryptedBackupPackage {
  return (
    Boolean(data) &&
    typeof data === 'object' &&
    data.format === 'TKC_ENCRYPTED_BACKUP_V1' &&
    typeof data.ciphertext === 'string' &&
    typeof data.salt === 'string' &&
    typeof data.iv === 'string' &&
    typeof data.tag === 'string' &&
    typeof data.sha256 === 'string'
  );
}

/**
 * Encrypts a plaintext JSON string with AES-256-GCM + hardened scrypt (N=32768, r=8, p=1)
 * and binds format metadata as GCM Additional Authenticated Data (AAD). (Node local CLI/tests)
 */
export function encryptBackupData(plaintextJson: string, passphrase: string): EncryptedBackupPackage {
  if (!passphrase || passphrase.trim().length < 8) {
    throw new Error('INVALID_BACKUP_PASSPHRASE: Khóa mã hóa sao lưu phải có tối thiểu 8 ký tự.');
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const kdfParams: ScryptParams = { ...DEFAULT_SCRYPT_PARAMS };
  const derivedKey = deriveKeyScrypt(passphrase, salt, 32, kdfParams);

  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
  cipher.setAAD(Buffer.from(BACKUP_GCM_AAD_SCRYPT, 'utf-8'));

  const encrypted = Buffer.concat([cipher.update(plaintextJson, 'utf-8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const sha256 = sha256Hex(encrypted);

  return {
    format: 'TKC_ENCRYPTED_BACKUP_V1',
    cipher: 'aes-256-gcm',
    kdf: 'scrypt',
    kdfParams,
    aad: BACKUP_GCM_AAD_SCRYPT,
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('base64'),
    sha256,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Worker-safe async encryption using PBKDF2-HMAC-SHA256 (100,000 iters, native BoringSSL/WebCrypto)
 * to stay comfortably inside Cloudflare Workers Free 10ms CPU budget while preserving AES-256-GCM + AAD.
 */
export async function encryptBackupDataWorkerSafe(
  plaintextJson: string,
  passphrase: string
): Promise<EncryptedBackupPackage> {
  if (!passphrase || passphrase.trim().length < 8) {
    throw new Error('INVALID_BACKUP_PASSPHRASE: Khóa mã hóa sao lưu phải có tối thiểu 8 ký tự.');
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const derivedKey = await pbkdf2Async(
    Buffer.from(passphrase, 'utf-8'),
    salt,
    PBKDF2_ITERATIONS,
    32,
    'sha256'
  );

  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
  cipher.setAAD(Buffer.from(BACKUP_GCM_AAD_PBKDF2, 'utf-8'));

  const encrypted = Buffer.concat([cipher.update(plaintextJson, 'utf-8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const sha256 = sha256Hex(encrypted);

  return {
    format: 'TKC_ENCRYPTED_BACKUP_V1',
    cipher: 'aes-256-gcm',
    kdf: 'pbkdf2-sha256',
    kdfParams: { iterations: PBKDF2_ITERATIONS, digest: 'sha256' },
    aad: BACKUP_GCM_AAD_PBKDF2,
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('base64'),
    sha256,
    createdAt: new Date().toISOString(),
  };
}

function verifyPackageEnvelope(pkg: EncryptedBackupPackage): {
  encryptedBuffer: Buffer;
  salt: Buffer;
  iv: Buffer;
  tag: Buffer;
} {
  if (!isEncryptedPackage(pkg)) {
    throw new Error('LỖI ĐỊNH DẠNG: Gói sao lưu mã hóa không hợp lệ.');
  }
  const encryptedBuffer = Buffer.from(pkg.ciphertext, 'base64');
  const calculatedSha256 = sha256Hex(encryptedBuffer);
  if (!timingSafeCompare(calculatedSha256, pkg.sha256.toLowerCase())) {
    throw new Error('LỖI TOÀN VẸN: Mã băm SHA-256 của tệp sao lưu không khớp (dữ liệu có dấu hiệu bị sửa đổi).');
  }
  const salt = Buffer.from(pkg.salt, 'hex');
  const iv = Buffer.from(pkg.iv, 'hex');
  const tag = Buffer.from(pkg.tag, 'hex');
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('LỖI ĐỊNH DẠNG: Tham số mã hóa (IV/Tag) của gói sao lưu không hợp lệ.');
  }
  return { encryptedBuffer, salt, iv, tag };
}

function decryptWithDerivedKey(
  derivedKey: Buffer,
  iv: Buffer,
  tag: Buffer,
  encryptedBuffer: Buffer,
  aad?: string
): string {
  const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
  if (aad) {
    decipher.setAAD(Buffer.from(aad, 'utf-8'));
  }
  decipher.setAuthTag(tag);
  try {
    const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
    return decrypted.toString('utf-8');
  } catch {
    throw new Error('LỖI GIẢI MÃ: Khóa giải mã không đúng hoặc xác thực toàn vẹn AES-GCM thất bại.');
  }
}

/**
 * Synchronously decrypts scrypt or pbkdf2-sha256 encrypted backup packages (backward-compatible V1/V2).
 */
export function decryptBackupData(pkg: EncryptedBackupPackage, passphrase: string): string {
  const { encryptedBuffer, salt, iv, tag } = verifyPackageEnvelope(pkg);
  let derivedKey: Buffer;
  if (pkg.kdf === 'pbkdf2-sha256') {
    const iterations = Number((pkg.kdfParams as any)?.iterations || PBKDF2_ITERATIONS);
    derivedKey = crypto.pbkdf2Sync(Buffer.from(passphrase, 'utf-8'), salt, iterations, 32, 'sha256');
  } else {
    const kdfParams = (pkg.kdfParams as ScryptParams | undefined) ?? LEGACY_SCRYPT_PARAMS;
    derivedKey = deriveKeyScrypt(passphrase, salt, 32, kdfParams);
  }
  return decryptWithDerivedKey(derivedKey, iv, tag, encryptedBuffer, pkg.aad);
}

/**
 * Async decrypt helper safe for both Workers (pbkdf2-sha256) and Node (scrypt + pbkdf2-sha256).
 */
export async function decryptBackupDataAsync(pkg: EncryptedBackupPackage, passphrase: string): Promise<string> {
  const { encryptedBuffer, salt, iv, tag } = verifyPackageEnvelope(pkg);
  let derivedKey: Buffer;
  if (pkg.kdf === 'pbkdf2-sha256') {
    const iterations = Number((pkg.kdfParams as any)?.iterations || PBKDF2_ITERATIONS);
    derivedKey = await pbkdf2Async(Buffer.from(passphrase, 'utf-8'), salt, iterations, 32, 'sha256');
  } else {
    const kdfParams = (pkg.kdfParams as ScryptParams | undefined) ?? LEGACY_SCRYPT_PARAMS;
    derivedKey = deriveKeyScrypt(passphrase, salt, 32, kdfParams);
  }
  return decryptWithDerivedKey(derivedKey, iv, tag, encryptedBuffer, pkg.aad);
}
