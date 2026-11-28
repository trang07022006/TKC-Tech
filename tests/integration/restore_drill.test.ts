import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { BackupService } from '../../src/server/services/backup_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 7: Backup & Restore Drill to Independent Database (TH32, NT24, NT25, KT34, KT35)', () => {
  let sourceDb: D1DatabaseLocal;
  let targetDb: D1DatabaseLocal;
  let backupService: BackupService;

  beforeEach(() => {
    sourceDb = createTestDb();
    targetDb = createTestDb();
    backupService = new BackupService(sourceDb);

    // Seed complex database state
    sourceDb.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES 
        (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE'),
        (2, 'admin2', 's2', 'h2', 'Quản trị viên 2', 'ACTIVE'),
        (3, 'admin3', 's3', 'h3', 'Quản trị viên 3', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, address, is_customer, is_anonymized)
      VALUES 
        (1, 'KH-001', 'Nguyễn Khôi Phục', '0911222333', 'Hà Nội', 1, 0),
        (2, 'KH-002', 'KHÁCH ĐÃ KHỬ NHẬN DẠNG #2', NULL, NULL, 1, 1);

      INSERT INTO privacy_audit_log (partner_id, request_date, anonymized_by, fields_anonymized, reason)
      VALUES (2, '2026-11-10', 1, 'name,phone,address', 'Yêu cầu bảo mật');

      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES 
        (1, 'DEV-IP13-DRILL-01', 'Apple', 'iPhone 13', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 12000000),
        (2, 'DEV-IP14-DRILL-02', 'Apple', 'iPhone 14', '99%', 'STORE', 'MAIN_STORE', 'SOLD', 16000000);

      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'V-INIT-01', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES 
        (1, '2026-11-01', 1, 'MAIN_STORE', 1, 12000000, 1),
        (1, '2026-11-01', 2, 'MAIN_STORE', 1, 16000000, 2);

      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, created_by)
      VALUES (1, 'DH-DRILL-01', 1, 'SALE', 'DELIVERED', '2026-11-14', 18000000, 18000000, 1);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 18000000);

      INSERT INTO cash_transactions (id, tx_code, tx_type, account_id, partner_id, amount, tx_date, status, created_by)
      VALUES (1, 'TX-DRILL-01', 'IN_SALE', 1, 1, 18000000, '2026-11-14', 'RECONCILED', 1);

      INSERT INTO accounting_periods (period_name, start_date, end_date, status)
      VALUES ('2026-10', '2026-10-01', '2026-10-31', 'LOCKED');
    `);
  });

  it('TH32 & NT24 & NT25 & KT35: Creates backup, restores to separate DB, re-applies privacy restrictions, achieves 100% parity', async () => {
    // 1. Export backup manifest (NT24)
    const backup = await backupService.createBackup();
    expect(backup.tables['admin_users']).toHaveLength(3);
    expect(backup.tables['devices']).toHaveLength(2);
    expect(backup.tables['orders']).toHaveLength(1);

    // 2. Restore into targetDb (NT25, KT35)
    await backupService.restoreToTargetDatabase(backup, targetDb);

    // 3. Verify parity across all key indicators
    const parity = await backupService.verifyParity(targetDb);
    expect(parity.isMatch).toBe(true);
    expect(parity.details['admin_users'].src).toBe(3);
    expect(parity.details['admin_users'].dst).toBe(3);
    expect(parity.details['devices'].dst).toBe(2);
    expect(parity.details['orders'].dst).toBe(1);
    expect(parity.details['orders_total_rev'].dst).toBe(18000000);
    expect(parity.details['cash_balance'].dst).toBe(18000000);

    // 4. Invariant KT34: Anonymized customer on restored DB remains anonymized (no privacy leak)
    const anonymizedPartner = targetDb.prepare('SELECT name, phone, is_anonymized FROM partners WHERE id = 2')
      .first<{ name: string; phone: string | null; is_anonymized: number }>();

    expect(anonymizedPartner?.is_anonymized).toBe(1);
    expect(anonymizedPartner?.name).toContain('KHÁCH ĐÃ KHỬ NHẬN DẠNG #2');
    expect(anonymizedPartner?.phone).toBeNull();
  });
});

