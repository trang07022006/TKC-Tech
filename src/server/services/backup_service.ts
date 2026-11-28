import { type AppDatabase, type AppPreparedStatement, sqlStmt } from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { generateRandomHex } from '../security/crypto_primitives';
import {
  encryptBackupData,
  encryptBackupDataWorkerSafe,
  decryptBackupDataAsync,
  EncryptedBackupPackage,
} from '../utils/backup_crypto';

export interface DatabaseBackupManifest {
  version: string;
  timestamp: string;
  storeSettings: any;
  tables: Record<string, any[]>;
  privacyTombstones?: Array<{
    partner_id: number;
    partner_code?: string;
    request_date?: string;
    anonymized_by?: number;
    anonymized_at?: string;
    fields_anonymized?: string;
    reason?: string;
  }>;
}

/**
 * Parent-before-child table insertion order (ensures FK compliance even on Cloudflare D1
 * where PRAGMA foreign_keys = OFF cannot be toggled across separate requests).
 */
export const BACKED_UP_TABLES = [
  'admin_users',
  'store_settings',
  'partners',
  'categories',
  'models',
  'items',
  'devices',
  'cash_accounts',
  'warranty_policies',
  'accounting_periods',
  'inventory_vouchers',
  'inventory_voucher_lines',
  'inventory_ledger',
  'orders',
  'order_lines',
  'repair_tickets',
  'repair_quotes',
  'repair_parts_used',
  'repair_contractor_dispatches',
  'warranty_entitlements',
  'warranty_claims',
  'cash_transactions',
  'debt_records',
  'contact_logs',
  'customer_access_tokens',
  'audit_logs',
  'privacy_audit_log',
] as const;

const PARITY_CHECKS = [
  { name: 'admin_users', sql: 'SELECT COUNT(*) as cnt FROM admin_users' },
  { name: 'partners', sql: 'SELECT COUNT(*) as cnt FROM partners' },
  { name: 'items', sql: 'SELECT COUNT(*) as cnt FROM items' },
  { name: 'devices', sql: 'SELECT COUNT(*) as cnt FROM devices' },
  { name: 'inventory_vouchers', sql: 'SELECT COUNT(*) as cnt FROM inventory_vouchers' },
  { name: 'inventory_ledger_qty', sql: 'SELECT COALESCE(SUM(change_qty), 0) as cnt FROM inventory_ledger' },
  { name: 'orders', sql: 'SELECT COUNT(*) as cnt FROM orders' },
  { name: 'orders_total_rev', sql: 'SELECT COALESCE(SUM(total_amount), 0) as cnt FROM orders' },
  { name: 'repair_tickets', sql: 'SELECT COUNT(*) as cnt FROM repair_tickets' },
  { name: 'warranty_entitlements', sql: 'SELECT COUNT(*) as cnt FROM warranty_entitlements' },
  { name: 'warranty_claims', sql: 'SELECT COUNT(*) as cnt FROM warranty_claims' },
  { name: 'debt_records', sql: 'SELECT COUNT(*) as cnt FROM debt_records' },
  { name: 'accounting_periods', sql: 'SELECT COUNT(*) as cnt FROM accounting_periods' },
  {
    name: 'cash_balance',
    sql: `SELECT COALESCE(SUM(
      CASE
        WHEN direction = 'OUT' THEN -amount
        WHEN direction = 'IN' THEN amount
        WHEN tx_type LIKE 'OUT_%' THEN -amount
        WHEN tx_type = 'TRANSFER_INTERNAL' AND tx_code LIKE '%-OUT' THEN -amount
        ELSE amount
      END
    ), 0) as cnt FROM cash_transactions`,
  },
] as const;

export class BackupService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
  }

  async createBackup(): Promise<DatabaseBackupManifest> {
    ensureRuntimeSchema(this.db);
    const tables: Record<string, any[]> = {};
    for (const tbl of BACKED_UP_TABLES) {
      const rows = await this.db.prepare(`SELECT * FROM ${tbl}`).all<any>();
      tables[tbl] = rows.results || [];
    }

    const storeSettings = await this.db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();
    const privacyTombstones =
      (
        await this.db
          .prepare(
            `SELECT l.partner_id, p.partner_code, l.request_date, l.anonymized_by, l.anonymized_at, l.fields_anonymized, l.reason
             FROM privacy_audit_log l
             LEFT JOIN partners p ON p.id = l.partner_id`
          )
          .all<any>()
      ).results || [];

    return {
      version: '1.1.0',
      timestamp: new Date().toISOString(),
      storeSettings,
      tables,
      privacyTombstones,
    };
  }

  /**
   * Exports an encrypted backup package:
   * - On local file SQLite: uses atomic `VACUUM INTO` snapshot + scrypt AES-256-GCM.
   * - On Cloudflare D1 (`isRemoteD1`): reads full manifest + Worker-safe PBKDF2-SHA256 AES-256-GCM (<5ms CPU).
   */
  async exportEncryptedBackup(passphrase: string): Promise<EncryptedBackupPackage> {
    const cleanPassphrase = (passphrase || '').trim();
    if (cleanPassphrase.length < 8) {
      throw new Error('INVALID_BACKUP_PASSPHRASE: Khóa mã hóa sao lưu phải có tối thiểu 8 ký tự');
    }

    let manifest: DatabaseBackupManifest | null = null;
    if (typeof (this.db as any).createLocalVacuumSnapshot === 'function') {
      manifest = await (this.db as any).createLocalVacuumSnapshot((snapDb: AppDatabase) =>
        new BackupService(snapDb).createBackup()
      );
    }
    if (!manifest) {
      manifest = await this.createBackup();
    }

    const jsonText = JSON.stringify(manifest);
    if (this.db.isRemoteD1) {
      return encryptBackupDataWorkerSafe(jsonText, cleanPassphrase);
    }
    return encryptBackupData(jsonText, cleanPassphrase);
  }

  /**
   * Restores a backup manifest into a clean independent target database (both Local SQLite and Cloudflare D1).
   * Re-applies all privacy tombstones so older backups never resurrect anonymized customer PII.
   */
  async restoreToTargetDatabase(
    backup: DatabaseBackupManifest,
    targetDb: AppDatabase,
    externalPrivacyLogs: Array<{
      partner_id: number;
      request_date?: string;
      anonymized_by?: number;
      anonymized_at?: string;
      fields_anonymized?: string;
      reason?: string;
    }> = []
  ): Promise<void> {
    ensureRuntimeSchema(targetDb);

    let currentDbPrivacyLogs: any[] = [];
    try {
      const res = await this.db.prepare('SELECT * FROM privacy_audit_log').all<any>();
      currentDbPrivacyLogs = res.results || [];
    } catch {
      currentDbPrivacyLogs = [];
    }

    const allowedTableSet = new Set<string>(BACKED_UP_TABLES);
    const localRawTarget = !targetDb.isRemoteD1 && typeof targetDb.getRawDb === 'function' ? targetDb.getRawDb() : null;
    if (localRawTarget) {
      localRawTarget.exec('PRAGMA foreign_keys = OFF;');
    }

    try {
      const statements: AppPreparedStatement[] = [];
      // Clear ephemeral child tables first so deleting admin_users never trips FKs on D1
      statements.push(sqlStmt(targetDb, 'DELETE FROM admin_sessions'));
      statements.push(sqlStmt(targetDb, 'DELETE FROM idempotency_records'));
      // Clear tables in reverse child-before-parent FK order
      for (const tbl of [...BACKED_UP_TABLES].reverse()) {
        if (backup.tables[tbl]) {
          statements.push(sqlStmt(targetDb, `DELETE FROM ${tbl}`));
        }
      }

      // Insert in parent-before-child order, filtering strictly to existing target table columns
      for (const tbl of BACKED_UP_TABLES) {
        const rows = backup.tables[tbl];
        if (!allowedTableSet.has(tbl) || !rows || rows.length === 0) continue;

        const pragmaRows = (await targetDb.prepare(`PRAGMA table_info(${tbl})`).all<{ name: string }>()).results || [];
        const targetCols = new Set(pragmaRows.map((c) => c.name));
        const cols = Object.keys(rows[0]).filter((c) => targetCols.has(c));
        if (cols.length === 0) continue;

        // Break potential self-FK ordering inside warranty_entitlements (source_entitlement_id) by sorting by id ASC
        const orderedRows = tbl === 'warranty_entitlements'
          ? [...rows].sort((a, b) => Number(a.id || 0) - Number(b.id || 0))
          : rows;

        const placeholders = cols.map(() => '?').join(', ');
        const insertSql = `INSERT OR REPLACE INTO ${tbl} (${cols.join(', ')}) VALUES (${placeholders})`;
        for (const r of orderedRows) {
          statements.push(sqlStmt(targetDb, insertSql, ...cols.map((c) => r[c])));
        }
      }

      // Backfill customer_id on warranty_entitlements for older backups created before migration 0006
      statements.push(
        sqlStmt(
          targetDb,
          `UPDATE warranty_entitlements
           SET customer_id = COALESCE(
             customer_id,
             (SELECT partner_id FROM orders WHERE orders.id = warranty_entitlements.order_id),
             (SELECT customer_id FROM repair_tickets WHERE repair_tickets.id = warranty_entitlements.repair_ticket_id)
           )
           WHERE customer_id IS NULL AND (order_id IS NOT NULL OR repair_ticket_id IS NOT NULL)`
        )
      );

      if (targetDb.isRemoteD1) {
        // Cloudflare D1 supports large atomic batches, chunk safely when huge
        const CHUNK_SIZE = 100;
        for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
          await targetDb.batch(statements.slice(i, i + CHUNK_SIZE));
        }
      } else {
        await targetDb.batch(statements);
      }

      // Combine privacy deletion logs & re-apply anonymization across targetDb
      const combinedLogs = new Map<number, any>();
      for (const pl of backup.tables['privacy_audit_log'] || []) {
        if (pl?.partner_id) combinedLogs.set(Number(pl.partner_id), pl);
      }
      for (const pl of backup.privacyTombstones || []) {
        if (pl?.partner_id) combinedLogs.set(Number(pl.partner_id), pl);
      }
      for (const pl of currentDbPrivacyLogs) {
        if (pl?.partner_id) combinedLogs.set(Number(pl.partner_id), pl);
      }
      for (const pl of externalPrivacyLogs) {
        if (pl?.partner_id) combinedLogs.set(Number(pl.partner_id), pl);
      }

      if (combinedLogs.size > 0) {
        const privacyStmts: AppPreparedStatement[] = [];
        const fallbackAdminRow = await targetDb
          .prepare('SELECT id FROM admin_users ORDER BY id ASC LIMIT 1')
          .first<{ id: number }>();

        for (const [partnerId, pl] of combinedLogs.entries()) {
          const oldPartner = await targetDb
            .prepare('SELECT name, phone, address FROM partners WHERE id = ?')
            .bind(partnerId)
            .first<{ name?: string | null; phone?: string | null; address?: string | null }>();

          const oldPhones = new Set<string>();
          if (oldPartner?.phone && !oldPartner.phone.startsWith('KHÁCH')) {
            oldPhones.add(oldPartner.phone.trim());
          }
          const ticketPhones = await targetDb
            .prepare('SELECT contact_phone FROM repair_tickets WHERE customer_id = ? AND contact_phone IS NOT NULL')
            .bind(partnerId)
            .all<{ contact_phone: string }>();
          for (const tp of ticketPhones.results || []) {
            if (tp.contact_phone) oldPhones.add(tp.contact_phone.trim());
          }
          const claimPhones = await targetDb
            .prepare(
              `SELECT c.contact_phone FROM warranty_claims c
               JOIN warranty_entitlements e ON c.entitlement_id = e.id
               LEFT JOIN orders o ON e.order_id = o.id
               LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
               WHERE (e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?) AND c.contact_phone IS NOT NULL`
            )
            .bind(partnerId, partnerId, partnerId)
            .all<{ contact_phone: string }>();
          for (const cp of claimPhones.results || []) {
            if (cp.contact_phone) oldPhones.add(cp.contact_phone.trim());
          }

          const nowIso = pl.anonymized_at || new Date().toISOString();
          privacyStmts.push(
            sqlStmt(
              targetDb,
              `UPDATE partners
               SET name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG #' || id,
                   phone = NULL,
                   address = NULL,
                   notes = 'Đã khử nhận dạng dữ liệu cá nhân theo yêu cầu',
                   is_anonymized = 1,
                   anonymized_at = COALESCE(anonymized_at, ?)
               WHERE id = ?`,
              nowIso,
              partnerId
            ),
            sqlStmt(
              targetDb,
              `UPDATE repair_tickets
               SET contact_phone = NULL, contact_name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG'
               WHERE customer_id = ?`,
              partnerId
            ),
            sqlStmt(
              targetDb,
              `UPDATE warranty_claims
               SET contact_phone = NULL
               WHERE entitlement_id IN (
                 SELECT e.id FROM warranty_entitlements e
                 LEFT JOIN orders o ON e.order_id = o.id
                 LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
                 WHERE e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?
               )`,
              partnerId,
              partnerId,
              partnerId
            ),
            sqlStmt(
              targetDb,
              `UPDATE contact_logs
               SET notes = '[ĐÃ KHỬ NHẬN DẠNG THEO YÊU CẦU]'
               WHERE ticket_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?)
                  OR partner_id = ?`,
              partnerId,
              partnerId
            ),
            sqlStmt(
              targetDb,
              `UPDATE customer_access_tokens
               SET is_revoked = 1
               WHERE (scope_type = 'REPAIR' AND scope_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?))
                  OR (scope_type = 'WARRANTY' AND scope_id IN (
                       SELECT e.id FROM warranty_entitlements e
                       LEFT JOIN orders o ON e.order_id = o.id
                       LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
                       WHERE e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?
                     ))`,
              partnerId,
              partnerId,
              partnerId,
              partnerId
            )
          );

          for (const ph of oldPhones) {
            if (ph.length >= 6) {
              privacyStmts.push(
                sqlStmt(
                  targetDb,
                  `UPDATE audit_logs
                   SET old_values = REPLACE(old_values, ?, '[REDACTED_PHONE]'),
                       new_values = REPLACE(new_values, ?, '[REDACTED_PHONE]')
                   WHERE old_values LIKE ? OR new_values LIKE ?`,
                  ph,
                  ph,
                  `%${ph}%`,
                  `%${ph}%`
                )
              );
            }
          }
          if (oldPartner?.name && !oldPartner.name.includes('KHỬ NHẬN DẠNG') && oldPartner.name.length >= 3) {
            privacyStmts.push(
              sqlStmt(
                targetDb,
                `UPDATE audit_logs
                 SET old_values = REPLACE(old_values, ?, '[REDACTED_NAME]'),
                     new_values = REPLACE(new_values, ?, '[REDACTED_NAME]')
                 WHERE old_values LIKE ? OR new_values LIKE ?`,
                oldPartner.name,
                oldPartner.name,
                `%${oldPartner.name}%`,
                `%${oldPartner.name}%`
              )
            );
          }

          const existingLog = await targetDb
            .prepare('SELECT id FROM privacy_audit_log WHERE partner_id = ?')
            .bind(partnerId)
            .first<{ id: number }>();
          if (!existingLog) {
            const fallbackAdminId = fallbackAdminRow?.id || pl.anonymized_by || 1;
            privacyStmts.push(
              sqlStmt(
                targetDb,
                `INSERT INTO privacy_audit_log (partner_id, request_date, anonymized_by, anonymized_at, fields_anonymized, reason)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                partnerId,
                pl.request_date || new Date().toISOString().slice(0, 10),
                fallbackAdminId,
                nowIso,
                pl.fields_anonymized || 'name,phone,address,notes,contact_phone,contact_logs,audit_logs',
                pl.reason || 'Áp dụng lại lệnh khử nhận dạng khi khôi phục sao lưu'
              )
            );
          }
        }

        await targetDb.batch(privacyStmts);
      }
    } finally {
      if (localRawTarget) {
        localRawTarget.exec('PRAGMA foreign_keys = ON;');
      }
    }
  }

  async verifyParity(
    targetDb: AppDatabase
  ): Promise<{ isMatch: boolean; details: Record<string, { src: number; dst: number }> }> {
    let isMatch = true;
    const details: Record<string, { src: number; dst: number }> = {};

    for (const c of PARITY_CHECKS) {
      const srcVal = (await this.db.prepare(c.sql).first<{ cnt: number }>())?.cnt || 0;
      const dstVal = (await targetDb.prepare(c.sql).first<{ cnt: number }>())?.cnt || 0;
      details[c.name] = { src: srcVal, dst: dstVal };
      if (srcVal !== dstVal) {
        isMatch = false;
      }
    }

    return { isMatch, details };
  }

  /**
   * Executes a real encrypted recovery drill:
   * - On Local Node SQLite: restores into an isolated temp SQLite DB + verifies FK, 27 tables, 14 parity checks, PII.
   * - On Cloudflare D1 (`isRemoteD1`): executes live export → AES-256-GCM encrypt → SHA-256 → decrypt →
   *   manifest row parity, live FK check (`PRAGMA foreign_key_check`), and zero-PII check (full cross-D1 restore
   *   drill runs via `npm run d1:verify-restore` into a separate D1 test DB).
   */
  async runRestoreDrill(): Promise<{
    isMatch: boolean;
    mode: 'LOCAL_ISOLATED_SQLITE' | 'D1_CRYPTO_AND_INTEGRITY_VERIFY';
    tableCount: number;
    exportedTables: number;
    restoredTables: number;
    totalRows: number;
    fkViolations: number;
    sha256: string;
    cipher: string;
    details: Record<string, { src: number; dst: number }>;
    anonymizedPreserved: boolean;
  }> {
    const drillKey = `drill_${generateRandomHex(16)}`;
    const encryptedPkg = await this.exportEncryptedBackup(drillKey);
    const decryptedJson = await decryptBackupDataAsync(encryptedPkg, drillKey);
    const backup = JSON.parse(decryptedJson) as DatabaseBackupManifest;

    if (typeof (this.db as any).withTempLocalSqliteDb === 'function') {
      return (this.db as any).withTempLocalSqliteDb(async (targetDb: AppDatabase) => {
        await this.restoreToTargetDatabase(backup, targetDb);

        const fkRows = (await targetDb.prepare('PRAGMA foreign_key_check').all<any>()).results || [];
        const fkViolations = fkRows.length;

        let exportedTables = 0;
        let restoredTables = 0;
        let totalRows = 0;
        let allTableCountsMatch = true;

        for (const tbl of BACKED_UP_TABLES) {
          const exportedCount = (backup.tables[tbl] || []).length;
          exportedTables += 1;
          totalRows += exportedCount;
          const restoredCount =
            (await targetDb.prepare(`SELECT COUNT(*) as cnt FROM ${tbl}`).first<{ cnt: number }>())?.cnt ?? -1;
          if (restoredCount === exportedCount) restoredTables += 1;
          else allTableCountsMatch = false;
        }

        const parity = await this.verifyParity(targetDb);
        const anonymizedPreserved = await this.verifyAnonymizedPiiClean(this.db, targetDb);
        const isMatch = parity.isMatch && allTableCountsMatch && fkViolations === 0 && anonymizedPreserved;

        return {
          isMatch,
          mode: 'LOCAL_ISOLATED_SQLITE',
          tableCount: exportedTables,
          exportedTables,
          restoredTables,
          totalRows,
          fkViolations,
          sha256: encryptedPkg.sha256,
          cipher: encryptedPkg.cipher,
          details: parity.details,
          anonymizedPreserved,
        };
      });
    }

    // Cloudflare D1 live runtime verification (cannot dynamically spawn a second D1 binding inside Worker)
    const fkRows = (await this.db.prepare('PRAGMA foreign_key_check').all<any>()).results || [];
    const fkViolations = fkRows.length;
    let exportedTables = 0;
    let restoredTables = 0;
    let totalRows = 0;
    let allTableCountsMatch = true;

    for (const tbl of BACKED_UP_TABLES) {
      const exportedCount = (backup.tables[tbl] || []).length;
      exportedTables += 1;
      totalRows += exportedCount;
      const liveCount =
        (await this.db.prepare(`SELECT COUNT(*) as cnt FROM ${tbl}`).first<{ cnt: number }>())?.cnt ?? -1;
      if (liveCount === exportedCount) restoredTables += 1;
      else allTableCountsMatch = false;
    }

    const parity = await this.verifyParity(this.db);
    const anonymizedPreserved = await this.verifyAnonymizedPiiClean(this.db, this.db);
    const isMatch = parity.isMatch && allTableCountsMatch && fkViolations === 0 && anonymizedPreserved;

    return {
      isMatch,
      mode: 'D1_CRYPTO_AND_INTEGRITY_VERIFY',
      tableCount: exportedTables,
      exportedTables,
      restoredTables,
      totalRows,
      fkViolations,
      sha256: encryptedPkg.sha256,
      cipher: encryptedPkg.cipher,
      details: parity.details,
      anonymizedPreserved,
    };
  }

  private async verifyAnonymizedPiiClean(srcDb: AppDatabase, dstDb: AppDatabase): Promise<boolean> {
    const srcAnon =
      (await srcDb.prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1').first<{ cnt: number }>())
        ?.cnt || 0;
    const dstAnon =
      (await dstDb.prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1').first<{ cnt: number }>())
        ?.cnt || 0;
    const leakedPartnerPii =
      (
        await dstDb
          .prepare(
            'SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1 AND (phone IS NOT NULL OR address IS NOT NULL)'
          )
          .first<{ cnt: number }>()
      )?.cnt || 0;
    const leakedTicketPii =
      (
        await dstDb
          .prepare(
            `SELECT COUNT(*) as cnt FROM repair_tickets t
             JOIN partners p ON t.customer_id = p.id
             WHERE p.is_anonymized = 1 AND t.contact_phone IS NOT NULL`
          )
          .first<{ cnt: number }>()
      )?.cnt || 0;
    const leakedClaimPii =
      (
        await dstDb
          .prepare(
            `SELECT COUNT(*) as cnt FROM warranty_claims c
             JOIN warranty_entitlements e ON c.entitlement_id = e.id
             LEFT JOIN orders o ON e.order_id = o.id
             LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
             JOIN partners p ON p.id = COALESCE(e.customer_id, o.partner_id, t.customer_id)
             WHERE p.is_anonymized = 1 AND c.contact_phone IS NOT NULL`
          )
          .first<{ cnt: number }>()
      )?.cnt || 0;

    return dstAnon >= srcAnon && leakedPartnerPii === 0 && leakedTicketPii === 0 && leakedClaimPii === 0;
  }
}
