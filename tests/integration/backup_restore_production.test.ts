import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { runSeed } from '../../scripts/seed';
import { exportBackupToFile } from '../../scripts/backup';
import { restoreBackupFromFile } from '../../scripts/restore';
import { verifyRestoredDatabase } from '../../scripts/verify_restore';
import { resolveDatabasePath, checkDatabaseStatus } from '../../src/server/db/db_config';

describe('Giai đoạn 1: Database Resolution, Consistent Backup & Encrypted Restore Drill', () => {
  const testDir = path.resolve(process.cwd(), 'data/test_backup_suite');
  const sourceDbPath = path.join(testDir, 'source_live.db');
  const backupEncPath = path.join(testDir, 'backup.enc.json');
  const targetDbPath = path.join(testDir, 'target_restored.db');
  const secretKey = 'SecretPassphrase@TKC2026_Test';

  beforeEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('1. Unified DB config resolves environment correctly and detects uninitialized DBs', async () => {
    const devPath = resolveDatabasePath();
    expect(devPath).toContain('tkc_tech_dev.db');

    const explicit = resolveDatabasePath('custom/path.db');
    expect(explicit).toContain(path.normalize('custom/path.db'));

    const uninit = checkDatabaseStatus(path.join(testDir, 'non_existent.db'));
    expect(uninit.exists).toBe(false);
    expect(uninit.isInitialized).toBe(false);

    // Attempting backup on non-existent database must halt immediately
    await expect(
      exportBackupToFile(path.join(testDir, 'non_existent.db'), backupEncPath, {
        encryptionKey: secretKey,
      })
    ).rejects.toThrow(/LỖI SAO LƯU/);
  });

  it('2. Consistent Point-in-time Snapshot & AES-256-GCM Encryption with SHA-256 Checksum', async () => {
    // Setup a rich live database with seed data
    const liveDb = new D1DatabaseLocal(sourceDbPath);
    runMigrations(liveDb);
    await runSeed(liveDb);
    liveDb.close();

    const summary = await exportBackupToFile(sourceDbPath, backupEncPath, {
      encryptionKey: secretKey,
    });

    expect(summary.isEncrypted).toBe(true);
    expect(summary.tableCount).toBeGreaterThanOrEqual(25);
    expect(summary.totalRows).toBeGreaterThan(50);
    expect(fs.existsSync(backupEncPath)).toBe(true);

    const rawEnc = JSON.parse(fs.readFileSync(backupEncPath, 'utf-8'));
    expect(rawEnc.format).toBe('TKC_ENCRYPTED_BACKUP_V1');
    expect(rawEnc.cipher).toBe('aes-256-gcm');
    expect(rawEnc.ciphertext).toBeDefined();
    expect(rawEnc.sha256).toBeDefined();
    expect(rawEnc.tag).toBeDefined();
  });

  it('3. Tamper detection: Modifying ciphertext fails decryption with integrity error', async () => {
    const liveDb = new D1DatabaseLocal(sourceDbPath);
    runMigrations(liveDb);
    await runSeed(liveDb);
    liveDb.close();

    await exportBackupToFile(sourceDbPath, backupEncPath, {
      encryptionKey: secretKey,
    });

    // Tamper with the ciphertext by mutating a character
    const rawEnc = JSON.parse(fs.readFileSync(backupEncPath, 'utf-8'));
    const originalCiphertext = rawEnc.ciphertext;
    const tampered = originalCiphertext.slice(0, -4) + 'AAAA';
    rawEnc.ciphertext = tampered;
    fs.writeFileSync(backupEncPath, JSON.stringify(rawEnc), 'utf-8');

    await expect(
      restoreBackupFromFile(backupEncPath, targetDbPath, undefined, {
        decryptionKey: secretKey,
      })
    ).rejects.toThrow(/LỖI TOÀN VẸN/);
  });

  it('4. Full Disaster Recovery Drill: Restores encrypted backup to clean DB and verifies 100% parity', async () => {
    // 1. Create source database with rich business transactions
    const liveDb = new D1DatabaseLocal(sourceDbPath);
    runMigrations(liveDb);
    await runSeed(liveDb);
    liveDb.close();

    // 2. Export encrypted backup
    const startTime = Date.now();
    await exportBackupToFile(sourceDbPath, backupEncPath, {
      encryptionKey: secretKey,
    });

    // 3. Restore to target database (simulating brand-new clean machine)
    const restoreResult = await restoreBackupFromFile(backupEncPath, targetDbPath, undefined, {
      decryptionKey: secretKey,
    });
    const recoveryDurationMs = Date.now() - startTime;

    expect(restoreResult.orderCount).toBeGreaterThan(0);
    expect(restoreResult.deviceCount).toBeGreaterThan(0);
    expect(recoveryDurationMs).toBeLessThan(5000); // RTO well below 5 seconds for local database

    // 4. Run automated parity audit across all 14 business and financial indexes
    const parityResult = await verifyRestoredDatabase(sourceDbPath, targetDbPath);
    expect(parityResult.fkErrorsCount).toBe(0);
    expect(parityResult.isMatch).toBe(true);

    // Verify key financial figures
    expect(parityResult.details['admin_users'].src).toBe(parityResult.details['admin_users'].dst);
    expect(parityResult.details['cash_balance'].src).toBe(parityResult.details['cash_balance'].dst);
    expect(parityResult.details['devices'].src).toBe(parityResult.details['devices'].dst);
    expect(parityResult.details['orders_total_rev'].src).toBe(parityResult.details['orders_total_rev'].dst);
  });

  it('5. Overwrite Protection: Protects existing non-empty database unless --force is specified', async () => {
    const liveDb = new D1DatabaseLocal(sourceDbPath);
    runMigrations(liveDb);
    await runSeed(liveDb);
    liveDb.close();

    await exportBackupToFile(sourceDbPath, backupEncPath, {
      encryptionKey: secretKey,
    });

    // Create an existing non-empty file at targetDbPath
    fs.writeFileSync(targetDbPath, 'existing active database content', 'utf-8');

    // Without force -> must throw protection error
    await expect(
      restoreBackupFromFile(backupEncPath, targetDbPath, undefined, {
        decryptionKey: secretKey,
        forceOverwrite: false,
      })
    ).rejects.toThrow(/LỖI BẢO VỆ/);

    // With force -> succeeds
    const res = await restoreBackupFromFile(backupEncPath, targetDbPath, undefined, {
      decryptionKey: secretKey,
      forceOverwrite: true,
    });
    expect(res.orderCount).toBeGreaterThan(0);
  });
});
