import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { createApp } from '../../src/server/app';
import { PrivacyService } from '../../src/server/services/privacy_service';
import { BackupService } from '../../src/server/services/backup_service';
import { exportBackupToFile } from '../../scripts/backup';
import { restoreBackupFromFile } from '../../scripts/restore';

describe('Giai đoạn 3: POST Phone Lookups, Deep Links & Comprehensive De-identification', () => {
  let db: D1DatabaseLocal;
  let app: any;
  let privacyService: PrivacyService;
  const testDir = path.resolve(process.cwd(), 'data/test_privacy_suite');
  const liveDbPath = path.join(testDir, 'live.db');
  const backupPath = path.join(testDir, 'pre_anonymize_backup.json');
  const restoredDbPath = path.join(testDir, 'restored.db');

  beforeEach(() => {
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
    fs.mkdirSync(testDir, { recursive: true });

    db = new D1DatabaseLocal(liveDbPath);
    runMigrations(db);

    // Setup default admin user
    db.getRawDb().prepare(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 'salt', 'hash', 'Quản trị viên 1', 'ACTIVE')
    `).run();

    const created = createApp(db);
    app = created.app;
    privacyService = new PrivacyService(db);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('1. POST phone lookups normalize format and return only summarized public fields', async () => {
    // Setup customer with repair ticket
    db.getRawDb().prepare(`
      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (100, 'KH-100', 'Nguyễn Văn Minh', '0912345678', 1)
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, status, current_location)
      VALUES (100, 'DEV-100', 'Apple', 'iPhone 13', '123456789012345', 'UNDER_REPAIR', 'MAIN_STORE')
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO repair_tickets (
        id, ticket_code, customer_id, device_id, customer_reported_fault, notes,
        status, agreed_check_fee, contact_phone, contact_name, tracking_code_hash, created_by, created_at
      ) VALUES (
        100, 'SC-2026-0100', 100, 100, 'Màn hình sọc xanh và cảm ứng đơ mép phải',
        'Ghi chú nội bộ: Nghi ngờ lỗi cáp màn hình do máy từng rơi nước',
        'REPAIRING', 50000, '+84 912 345 678', 'Nguyễn Văn Minh', 'trackhash100', 1, '2026-11-20 10:00:00'
      )
    `).run();

    // Query via POST with +84 format
    const res = await app.request('/api/public/repair/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+84912345678' }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.count).toBe(1);

    const ticket = body.tickets[0];
    expect(ticket.ticket_code).toBe('SC-2026-0100');
    expect(ticket.device).toContain('iPhone 13');
    expect(ticket.status).toBe('REPAIRING');

    // Public summary MUST NOT expose detailed customer reported fault, internal notes or check fee!
    expect(ticket.fault).toBeUndefined();
    expect(ticket.internal_notes).toBeUndefined();
    expect(ticket.agreed_check_fee).toBeUndefined();
  });

  it('2. Comprehensive PII anonymization clears contact info across ALL tables and persists tombstones', async () => {
    // Setup customer with completed repair and expired warranty
    db.getRawDb().prepare(`
      INSERT INTO partners (id, partner_code, name, phone, address, is_customer)
      VALUES (200, 'KH-200', 'Trần Thị Mai', '0988776655', '456 Lê Lợi, TP.HCM', 1)
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, status, current_location)
      VALUES (200, 'DEV-200', 'Samsung', 'Samsung Galaxy S22', '987654321098765', 'RETURNED_TO_CUSTOMER', 'RETURNED_CUSTOMER')
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO repair_tickets (
        id, ticket_code, customer_id, device_id, customer_reported_fault,
        status, agreed_check_fee, contact_phone, contact_name, tracking_code_hash, created_by, created_at
      ) VALUES (
        200, 'SC-2026-0200', 200, 200, 'Thay pin chính hãng',
        'DELIVERED', 0, '0988776655', 'Trần Thị Mai', 'trackhash200', 1, '2026-01-10 10:00:00'
      )
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        id, entitlement_code, repair_ticket_id, device_id, component_name,
        start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES (
        200, 'BH-2026-0200', 200, 200, 'Pin',
        '2026-01-10', '2026-04-10', '2026-04-10', 'EXPIRED', 'entitlementhash200'
      )
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO warranty_claims (
        id, claim_code, entitlement_id, device_id, claim_date, received_date, contact_phone, reported_fault, status, created_by
      ) VALUES (
        200, 'YC-2026-0200', 200, 200, '2026-04-01', '2026-04-01', '0988776655', 'Pin chai sau 3 tháng', 'COMPLETED', 1
      )
    `).run();

    db.getRawDb().prepare(`
      INSERT INTO contact_logs (
        id, partner_id, ticket_id, channel, contact_type, contact_result, notes, contacted_by
      ) VALUES (
        200, 200, 200, 'ZALO', 'READY', 'CONNECTED', 'Ghi chú liên hệ khách', 1
      )
    `).run();

    // 1. Export backup BEFORE anonymization to simulate older snapshot
    exportBackupToFile(liveDbPath, backupPath, { unencrypted: true });

    // 2. Customer requests data deletion -> verify eligibility
    const eligibility = privacyService.evaluatePartner(200);
    expect(eligibility.isEligible).toBe(true);

    // 3. Execute anonymization
    await privacyService.anonymizeCustomer(200, 1, 'Khách hàng hoàn tất bảo hành và yêu cầu xóa thông tin');

    // Verify partners table
    const p = db.prepare('SELECT * FROM partners WHERE id = 200').first<any>();
    expect(p.is_anonymized).toBe(1);
    expect(p.phone).toBeNull();
    expect(p.address).toBeNull();
    expect(p.name).toContain('KHÁCH ĐÃ KHỬ NHẬN DẠNG');

    // Verify repair_tickets table contact_phone is cleared
    const ticket = db.prepare('SELECT * FROM repair_tickets WHERE id = 200').first<any>();
    expect(ticket.contact_phone).toBeNull();
    expect(ticket.contact_name).toContain('KHÁCH ĐÃ KHỬ NHẬN DẠNG');

    // Verify warranty_claims table contact_phone is cleared
    const claim = db.prepare('SELECT * FROM warranty_claims WHERE id = 200').first<any>();
    expect(claim.contact_phone).toBeNull();

    // Verify contact_logs table content is masked
    const log = db.prepare('SELECT * FROM contact_logs WHERE id = 200').first<any>();
    expect(log.notes).toContain('[ĐÃ KHỬ NHẬN DẠNG');

    // Public lookup by old phone returns 0 records!
    const lookupRes = await app.request('/api/public/repair/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0988776655' }),
    });
    const lookupBody = await lookupRes.json();
    expect(lookupBody.count).toBe(0);

    // 4. Restore the OLDER backup into a fresh target DB
    // The restore must re-apply the anonymization from the tombstone so the old phone cannot resurrect!
    restoreBackupFromFile(backupPath, restoredDbPath, liveDbPath);

    const restoredDb = new D1DatabaseLocal(restoredDbPath);
    try {
      const restoredPartner = restoredDb.prepare('SELECT * FROM partners WHERE id = 200').first<any>();
      expect(restoredPartner.is_anonymized).toBe(1);
      expect(restoredPartner.phone).toBeNull();

      const restoredTicket = restoredDb.prepare('SELECT * FROM repair_tickets WHERE id = 200').first<any>();
      expect(restoredTicket.contact_phone).toBeNull();

      const restoredClaim = restoredDb.prepare('SELECT * FROM warranty_claims WHERE id = 200').first<any>();
      expect(restoredClaim.contact_phone).toBeNull();
    } finally {
      restoredDb.close();
    }
  });
});
