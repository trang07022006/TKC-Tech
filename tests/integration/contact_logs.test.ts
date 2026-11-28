import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { WarrantyService } from '../../src/server/services/warranty_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 5: Manual Contact Templates & Contact Logs (KT32, NT17)', () => {
  let db: D1DatabaseLocal;
  let warrantyService: WarrantyService;

  beforeEach(() => {
    db = createTestDb();
    warrantyService = new WarrantyService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES 
        (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE'),
        (2, 'admin2', 's2', 'h2', 'Quản trị viên 2', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-001', 'Phan Văn Liên Lạc', '0912345678', 1);

      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status)
      VALUES (1, 'DEV-IP11-LOG', 'Apple', 'iPhone 11', '99%', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR');

      INSERT INTO repair_tickets (id, ticket_code, customer_id, device_id, customer_reported_fault, tracking_code_hash, created_by)
      VALUES (1, 'SC-2026-0005', 1, 1, 'Lỗi loa', 'hash_tk', 1);

      INSERT INTO repair_quotes (id, ticket_id, version, quote_date, items_detail_json, estimated_fee, status)
      VALUES (1, 1, 1, '2026-11-14', '[{"item":"Loa","price":300000}]', 300000, 'SENT');
    `);
  });

  it('KT32 & NT17: Copying template does not automatically log contact; logging contact does not approve quote', async () => {
    // 1. Generate text template for Zalo
    const template = warrantyService.generateContactTemplate('QUOTE', {
      customerName: 'Phan Văn Liên Lạc',
      ticketCode: 'SC-2026-0005',
      trackingUrl: 'http://localhost:5173/track/token123',
      promiseDate: '16/11/2026',
    });

    expect(template).toContain('TKC Tech gửi báo giá phiếu [SC-2026-0005]');
    expect(template).toContain('Phan Văn Liên Lạc');
    expect(template).toContain('http://localhost:5173/track/token123');

    // Invariant KT32: Simply generating or copying template does NOT write contact log
    const contactCountBefore = db.prepare('SELECT COUNT(*) as cnt FROM contact_logs').first<{ cnt: number }>();
    expect(contactCountBefore?.cnt).toBe(0);

    // 2. Admin 2 pastes and sends message via Zalo, then clicks "Đã liên hệ"
    await warrantyService.recordContactLog({
      partnerId: 1,
      ticketId: 1,
      channel: 'ZALO',
      contactType: 'QUOTE',
      contactResult: 'CONNECTED',
      userId: 2, // Admin 2
      notes: 'Đã gửi báo giá qua Zalo và khách đã đọc tin nhắn',
    });

    // Verify contact log recorded with exact caller, channel, timestamp
    const log = db.prepare('SELECT channel, contact_type, contact_result, contacted_by FROM contact_logs WHERE ticket_id = 1')
      .first<{ channel: string; contact_type: string; contact_result: string; contacted_by: number }>();

    expect(log?.channel).toBe('ZALO');
    expect(log?.contact_type).toBe('QUOTE');
    expect(log?.contact_result).toBe('CONNECTED');
    expect(log?.contacted_by).toBe(2); // Admin 2

    // Invariant KT32: Contacting customer does NOT automatically approve the quote!
    const quoteStatus = db.prepare('SELECT status FROM repair_quotes WHERE id = 1').first<{ status: string }>();
    expect(quoteStatus?.status).toBe('SENT'); // Still SENT, not APPROVED!
  });
});
