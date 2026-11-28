import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { PrivacyService } from '../../src/server/services/privacy_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 7: Privacy Anonymization & Transactional Data Preservation (TH31, NT23, KT34)', () => {
  let db: D1DatabaseLocal;
  let privacyService: PrivacyService;

  beforeEach(() => {
    db = createTestDb();
    privacyService = new PrivacyService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      -- Customer with past order (completed and warranty expired)
      INSERT INTO partners (id, partner_code, name, phone, address, notes, is_customer)
      VALUES (1, 'KH-001', 'Trần Bảo Mật', '0912999888', '45 Hai Bà Trưng, Q1', 'Khách hay hỏi kỹ thuật', 1);

      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, remaining_debt, created_by)
      VALUES (1, 'DH-PAST-01', 1, 'SALE', 'DELIVERED', '2025-01-01', 15000000, 15000000, 0, 1);
    `);
  });

  it('TH31 & NT23 & KT34: Anonymizes customer PII while completely preserving sales history and revenue totals', async () => {
    // Verify eligibility
    const evalResult = await privacyService.evaluatePartner(1);
    expect(evalResult.isEligible).toBe(true);

    // Anonymize
    await privacyService.anonymizeCustomer(1, 1, 'Hết mục đích lưu trữ theo yêu cầu của khách');

    // 1. Verify partner record is anonymized
    const partner = db.prepare('SELECT * FROM partners WHERE id = 1').first<{
      id: number;
      partner_code: string;
      name: string;
      phone: string | null;
      address: string | null;
      is_anonymized: number;
    }>();

    expect(partner?.name).toBe('KHÁCH ĐÃ KHỬ NHẬN DẠNG #1');
    expect(partner?.phone).toBeNull();
    expect(partner?.address).toBeNull();
    expect(partner?.is_anonymized).toBe(1);
    expect(partner?.partner_code).toBe('KH-001'); // Immutable code preserved

    // 2. Invariant KT34: Sales orders and financial revenue remain completely intact
    const order = db.prepare('SELECT partner_id, total_amount, status FROM orders WHERE id = 1')
      .first<{ partner_id: number; total_amount: number; status: string }>();

    expect(order?.partner_id).toBe(1);
    expect(order?.total_amount).toBe(15000000);
    expect(order?.status).toBe('DELIVERED');

    // 3. Privacy audit log recorded
    const privLog = db.prepare('SELECT fields_anonymized, reason FROM privacy_audit_log WHERE partner_id = 1')
      .first<{ fields_anonymized: string; reason: string }>();

    expect(privLog?.fields_anonymized).toContain('name,phone,address,notes');
    expect(privLog?.reason).toContain('Hết mục đích lưu trữ');
  });
});

