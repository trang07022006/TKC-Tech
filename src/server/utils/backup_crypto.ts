import crypto from 'node:crypto';

export interface EncryptedBackupPackage {
  format: 'TKC_ENCRYPTED_BACKUP_V1';
  cipher: 'aes-256-gcm';
  kdf: 'scrypt';
  salt: string;
  iv: string;
  tag: string;
  ciphertext: string;
  sha256: string;
  createdAt: string;
}

export function isEncryptedPackage(data: any): data is EncryptedBackupPackage {
  return (
    data &&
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
 * Encrypts a plaintext JSON string with AES-256-GCM and scrypt key derivation.
 */
export function encryptBackupData(plaintextJson: string, passphrase: string): EncryptedBackupPackage {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12); // Standard 96-bit IV for AES-GCM
  const derivedKey = crypto.scryptSync(passphrase, salt, 32);

  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
  const encrypted = Buffer.concat([cipher.update(plaintextJson, 'utf-8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  const sha256 = crypto.createHash('sha256').update(encrypted).digest('hex');

  return {
    format: 'TKC_ENCRYPTED_BACKUP_V1',
    cipher: 'aes-256-gcm',
    kdf: 'scrypt',
    salt: salt.toString('hex'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: encrypted.toString('base64'),
    sha256,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Decrypts and verifies an encrypted backup package with AES-256-GCM.
 * Validates SHA-256 checksum and GCM authentication tag before returning plaintext.
 */
export function decryptBackupData(pkg: EncryptedBackupPackage, passphrase: string): string {
  const encryptedBuffer = Buffer.from(pkg.ciphertext, 'base64');

  // 1. Verify SHA-256 integrity checksum
  const calculatedSha256 = crypto.createHash('sha256').update(encryptedBuffer).digest('hex');
  if (calculatedSha256 !== pkg.sha256) {
    throw new Error('LỖI TOÀN VẸN: Mã băm SHA-256 của tệp sao lưu không khớp (dữ liệu có dấu hiệu bị sửa đổi).');
  }

  // 2. Derive key and decrypt with GCM authentication
  const salt = Buffer.from(pkg.salt, 'hex');
  const iv = Buffer.from(pkg.iv, 'hex');
  const tag = Buffer.from(pkg.tag, 'hex');
  const derivedKey = crypto.scryptSync(passphrase, salt, 32);

  const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
  decipher.setAuthTag(tag);

  try {
    const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
    return decrypted.toString('utf-8');
  } catch (err: any) {
    throw new Error('LỖI GIẢI MÃ: Khóa giải mã không đúng hoặc xác thực toàn vẹn AES-GCM thất bại.');
  }
}
