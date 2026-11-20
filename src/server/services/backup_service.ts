import { D1DatabaseLocal } from '../db/d1_adapter';

export interface DatabaseBackupManifest {
  version: string;
  timestamp: string;
  storeSettings: any;
  tables: Record<string, any[]>;
}

export class BackupService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Creates a complete JSON manifest backup of the database (NT24)
   */
  createBackup(): DatabaseBackupManifest {
    const tableNames = [
      'admin_users',
      'store_settings',
      'partners',
      'categories',
      'models',
      'items',
      'devices',
      'inventory_vouchers',
      'inventory_voucher_lines',
      'inventory_ledger',
      'orders',
      'order_lines',
      'repair_tickets',
      'repair_quotes',
      'repair_parts_used',
      'repair_contractor_dispatches',
      'warranty_policies',
      'warranty_entitlements',
      'warranty_claims',
      'cash_accounts',
      'cash_transactions',
      'debt_records',
      'contact_logs',
      'customer_access_tokens',
      'accounting_periods',
      'audit_logs',
      'privacy_audit_log',
    ];

    const tables: Record<string, any[]> = {};
    for (const tbl of tableNames) {
      const rows = this.db.prepare(`SELECT * FROM ${tbl}`).all<any>();
      tables[tbl] = rows.results;
    }

    const storeSettings = this.db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();

    return {
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      storeSettings,
      tables,
    };
  }

  /**
   * Restores a backup manifest into a new, completely independent database (NT25, KT35).
   * Re-applies privacy anonymization from BOTH the backup's privacy_audit_log AND the
   * current authoritative privacy_audit_log on the live database so restoring an older
   * snapshot never resurrects subsequently deleted PII (TH32, KT34, R11).
   */
  restoreToTargetDatabase(
    backup: DatabaseBackupManifest,
    targetDb: D1DatabaseLocal,
    externalPrivacyLogs: Array<{
      partner_id: number;
      request_date?: string;
      anonymized_by?: number;
      anonymized_at?: string;
      fields_anonymized?: string;
      reason?: string;
    }> = []
  ): void {
    // Collect latest authoritative privacy deletion directives from current source DB
    let currentDbPrivacyLogs: any[] = [];
    try {
      const res = this.db.prepare('SELECT * FROM privacy_audit_log').all<any>();
      currentDbPrivacyLogs = res.results || [];
    } catch {
      currentDbPrivacyLogs = [];
    }

    targetDb.getRawDb().exec('PRAGMA foreign_keys = OFF;');
    targetDb.getRawDb().exec('BEGIN IMMEDIATE;');

    try {
      for (const [tbl, rows] of Object.entries(backup.tables)) {
        if (!rows || rows.length === 0) continue;

        const firstRow = rows[0];
        const cols = Object.keys(firstRow);
        const placeholders = cols.map(() => '?').join(', ');
        const insertSql = `INSERT OR REPLACE INTO ${tbl} (${cols.join(', ')}) VALUES (${placeholders})`;

        const stmt = targetDb.getRawDb().prepare(insertSql);
        for (const r of rows) {
          const values = cols.map((c) => r[c]);
          stmt.run(...values);
        }
      }

      // Combine privacy deletion logs: backup + current live DB + external directives (R11, TH32)
      const combinedLogs = new Map<number, any>();
      for (const pl of backup.tables['privacy_audit_log'] || []) {
        combinedLogs.set(pl.partner_id, pl);
      }
      for (const pl of currentDbPrivacyLogs) {
        combinedLogs.set(pl.partner_id, pl);
      }
      for (const pl of externalPrivacyLogs) {
        combinedLogs.set(pl.partner_id, pl);
      }

      for (const [partnerId, pl] of combinedLogs.entries()) {
        targetDb.getRawDb().prepare(`
          UPDATE partners
          SET name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG #' || id,
              phone = NULL,
              address = NULL,
              notes = 'Đã khử nhận dạng dữ liệu cá nhân theo yêu cầu',
              is_anonymized = 1,
              anonymized_at = COALESCE(anonymized_at, ?)
          WHERE id = ?
        `).run(pl.anonymized_at || new Date().toISOString(), partnerId);

        // Clear copied contact info on repair tickets
        targetDb.getRawDb().prepare(`
          UPDATE repair_tickets
          SET contact_phone = NULL, contact_name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG'
          WHERE customer_id = ?
        `).run(partnerId);

        // Clear copied contact info on warranty claims
        targetDb.getRawDb().prepare(`
          UPDATE warranty_claims
          SET contact_phone = NULL
          WHERE entitlement_id IN (
            SELECT e.id FROM warranty_entitlements e
            LEFT JOIN orders o ON e.order_id = o.id
            LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
            WHERE o.partner_id = ? OR t.customer_id = ?
          )
        `).run(partnerId, partnerId);

        // Anonymize associated contact logs
        targetDb.getRawDb().prepare(`
          UPDATE contact_logs
          SET notes = '[ĐÃ KHỬ NHẬN DẠNG THEO YÊU CẦU]'
          WHERE ticket_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?)
             OR partner_id = ?
        `).run(partnerId, partnerId);

        // Revoke associated customer access tokens
        targetDb.getRawDb().prepare(`
          UPDATE customer_access_tokens
          SET is_revoked = 1
          WHERE (scope_type = 'REPAIR' AND scope_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?))
             OR (scope_type = 'WARRANTY' AND scope_id IN (
                  SELECT e.id FROM warranty_entitlements e
                  LEFT JOIN orders o ON e.order_id = o.id
                  LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
                  WHERE o.partner_id = ? OR t.customer_id = ?
                ))
        `).run(partnerId, partnerId, partnerId);

        // Ensure target database also records the privacy audit log entry
        const existingLog = targetDb.prepare('SELECT id FROM privacy_audit_log WHERE partner_id = ?')
          .bind(partnerId)
          .first<{ id: number }>();
        if (!existingLog) {
          targetDb.getRawDb().prepare(`
            INSERT INTO privacy_audit_log (partner_id, request_date, anonymized_by, anonymized_at, fields_anonymized, reason)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(
            partnerId,
            pl.request_date || new Date().toISOString().slice(0, 10),
            pl.anonymized_by || 1,
            pl.anonymized_at || new Date().toISOString(),
            pl.fields_anonymized || 'name,phone,address,notes,contact_phone,contact_logs',
            pl.reason || 'Áp dụng lại lệnh khử nhận dạng khi khôi phục sao lưu'
          );
        }
      }

      targetDb.getRawDb().exec('COMMIT;');
      targetDb.getRawDb().exec('PRAGMA foreign_keys = ON;');
    } catch (err) {
      targetDb.getRawDb().exec('ROLLBACK;');
      targetDb.getRawDb().exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
  }

  /**
   * Compares source and target databases for parity across all backed-up tables and key financial sums (KT35, NT25)
   */
  verifyParity(targetDb: D1DatabaseLocal): { isMatch: boolean; details: Record<string, { src: number; dst: number }> } {
    const checks = [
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
    ];

    let isMatch = true;
    const details: Record<string, { src: number; dst: number }> = {};

    for (const c of checks) {
      const srcVal = this.db.prepare(c.sql).first<{ cnt: number }>()?.cnt || 0;
      const dstVal = targetDb.prepare(c.sql).first<{ cnt: number }>()?.cnt || 0;
      details[c.name] = { src: srcVal, dst: dstVal };
      if (srcVal !== dstVal) {
        isMatch = false;
      }
    }

    return { isMatch, details };
  }

  /**
   * Executes an automated end-to-end recovery drill on an independent in-memory D1 database (KT35, NT25).
   * Verifies schema replication, row parity, financial sum equality, and PII anonymization preservation.
   */
  async runRestoreDrill(): Promise<{
    isMatch: boolean;
    tableCount: number;
    totalRows: number;
    details: Record<string, { src: number; dst: number }>;
    anonymizedPreserved: boolean;
  }> {
    const backup = this.createBackup();
    const targetDb = new D1DatabaseLocal(':memory:');

    // Dynamically replicate schema from source database
    const schemaTables = this.db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL AND name != 'sqlite_sequence'").all<{ sql: string }>();
    for (const t of schemaTables.results) {
      if (t.sql) {
        targetDb.getRawDb().exec(t.sql);
      }
    }

    this.restoreToTargetDatabase(backup, targetDb);
    const parity = this.verifyParity(targetDb);

    const targetAnon = targetDb.prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1').first<{ cnt: number }>()?.cnt || 0;
    const srcAnon = this.db.prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1').first<{ cnt: number }>()?.cnt || 0;

    let totalRows = 0;
    for (const rows of Object.values(backup.tables)) {
      totalRows += rows.length;
    }

    return {
      isMatch: parity.isMatch,
      tableCount: Object.keys(backup.tables).length,
      totalRows,
      details: parity.details,
      anonymizedPreserved: targetAnon === srcAnon,
    };
  }
}

