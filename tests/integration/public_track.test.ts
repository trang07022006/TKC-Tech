import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { createApp } from '../../src/server/app';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { hashToken } from '../../src/server/auth/crypto';
import { resetRateLimits } from '../../src/server/routes/public_routes';

describe('Public Customer Tracking: Synchronized Phone & QR Tracking Isolation', () => {
  let db: D1DatabaseLocal;
  let app: ReturnType<typeof createApp>['app'];

  beforeEach(async () => {
    resetRateLimits();
    db = createTestDb();
    const server = createApp(db);
    app = server.app;

    // Seed test fixtures
    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      -- Customer 1: Has 1 warranty entitlement & 1 repair ticket
      INSERT INTO partners (id, partner_code, name, phone, address, notes)
      VALUES (1, 'KH-001', 'Nguyễn Văn Một Phiếu', '0988111222', 'Số 10 Lê Lợi', 'Ghi chú nội bộ nhạy cảm VIP 1');

      -- Customer 2: Has MULTIPLE warranties & MULTIPLE repair tickets (one in-progress, one delivered)
      INSERT INTO partners (id, partner_code, name, phone, address, notes)
      VALUES (2, 'KH-002', 'Lê Thị Nhiều Máy', '0988333444', 'Số 20 Hai Bà Trưng', 'Ghi chú nội bộ nhạy cảm VIP 2');

      -- Customer 3: Has NO warranty entitlements and NO repair tickets
      INSERT INTO partners (id, partner_code, name, phone, address, notes)
      VALUES (3, 'KH-003', 'Trần Văn Không Phiếu', '0988555666', 'Số 30 Nguyễn Huệ', 'Khách chưa từng mua hoặc sửa máy');

      -- Devices
      INSERT INTO devices (id, device_code, brand, model_name, imei1, unit_cost, appearance_grade, ownership, current_location, status, color, capacity)
      VALUES 
        (1, 'DEV-IP13-001', 'Apple', 'iPhone 13', '356789123456789', 9500000, '99%', 'STORE', 'MAIN_STORE', 'SOLD', 'Trắng', '128GB'),
        (2, 'DEV-IP14P-001', 'Apple', 'iPhone 14 Pro', '356789999888777', 18000000, 'NEW_SEAL', 'STORE', 'MAIN_STORE', 'SOLD', 'Tím đậm', '256GB'),
        (3, 'DEV-S23-001', 'Samsung', 'Galaxy S23', '356789111222333', 12000000, '99%', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR', 'Xanh Olive', '128GB'),
        (4, 'DEV-IP12-001', 'Apple', 'iPhone 12', '356789444555666', 8000000, '95%', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR', 'Đen', '64GB');

      -- Sales Order for Customer 1 (0988111222)
      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, remaining_debt, created_by)
      VALUES (1, 'DH-2026-0001', 1, 'SALE', 'DELIVERED', '2026-11-01', 14500000, 14500000, 0, 1);

      -- Sales Order for Customer 2 (0988333444)
      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, remaining_debt, created_by)
      VALUES (2, 'DH-2026-0002', 2, 'SALE', 'DELIVERED', '2026-10-15', 24500000, 24500000, 0, 1);

      -- Repair Ticket for Customer 1: 1 ticket (DELIVERED)
      INSERT INTO repair_tickets (id, ticket_code, customer_id, device_id, customer_reported_fault, agreed_check_fee, promise_date, status, tracking_code_hash, created_by, created_at)
      VALUES (1, 'SC-2026-0001', 1, 1, 'Màn hình chớp nháy sọc xanh', 50000, '2026-11-05', 'DELIVERED', 'hash_rep_token_1', 1, '2026-11-01T09:00:00+07:00');

      -- Repair Tickets for Customer 2 (0988333444): 2 tickets
      -- Ticket 2: DELIVERED (older completed ticket)
      INSERT INTO repair_tickets (id, ticket_code, customer_id, device_id, customer_reported_fault, agreed_check_fee, promise_date, status, tracking_code_hash, created_by, created_at)
      VALUES (2, 'SC-2026-0002', 2, 3, 'Thay mặt kính lưng', 50000, '2026-11-08', 'DELIVERED', 'hash_rep_token_2', 1, '2026-11-06T10:00:00+07:00');

      -- Ticket 3: REPAIRING (currently IN-PROGRESS ticket - must be prioritized first!)
      INSERT INTO repair_tickets (id, ticket_code, customer_id, device_id, customer_reported_fault, agreed_check_fee, promise_date, status, tracking_code_hash, created_by, created_at)
      VALUES (3, 'SC-2026-0003', 2, 4, 'Thay pin mới sập nguồn', 50000, '2026-11-18', 'REPAIRING', 'hash_rep_token_3', 1, '2026-11-15T14:30:00+07:00');

      -- Warranty 1 for Customer 1: 1 item (Thân máy)
      INSERT INTO warranty_entitlements (id, entitlement_code, order_id, repair_ticket_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash, notes)
      VALUES (1, 'BH-DH-2026-001', 1, NULL, 1, 'Thân máy & Bo mạch chủ', '2026-11-01', '2027-11-01', '2027-11-01', 'ACTIVE', 'hash_bh_1', 'Ghi chú kỹ thuật bí mật 1');

      -- Warranty 2, 3, 4 for Customer 2: 3 items
      INSERT INTO warranty_entitlements (id, entitlement_code, order_id, repair_ticket_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash, notes)
      VALUES 
        (2, 'BH-DH-2026-002', 2, NULL, 2, 'Thân máy & Màn hình', '2026-10-15', '2027-10-15', '2027-10-15', 'ACTIVE', 'hash_bh_2', 'Ghi chú kỹ thuật bí mật 2'),
        (3, 'BH-DH-2026-003', 2, NULL, 2, 'Pin Deji bảo hành 12 tháng', '2026-10-15', '2027-10-15', '2027-10-15', 'ACTIVE', 'hash_bh_3', 'Ghi chú kỹ thuật bí mật 3'),
        (4, 'BH-SC-2026-001', NULL, 2, 3, 'Kính lưng chính hãng (Sửa chữa)', '2026-11-06', '2027-02-06', '2027-02-06', 'ACTIVE', 'hash_bh_4', 'Ghi chú kỹ thuật bí mật 4');
    `);

    // Create a secret QR token for complementary lookup
    const rawRepairToken = 'rep_secret_token_123456';
    const repHash = await hashToken(rawRepairToken);
    const expiresFuture = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    db.getRawDb().prepare(`
      INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, is_revoked, expires_at)
      VALUES (?, 'REP-1234', 'REPAIR', 3, 0, ?)
    `).run(repHash, expiresFuture);
  });

  const postPhone = (endpoint: string, phone: string, extraHeaders: Record<string, string> = {}) =>
    app.request(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify({ phone }),
    });

  // =========================================================================
  // PHẦN 1: TRA CỨU BẢO HÀNH BẰNG SĐT (POST JSON, chặn GET lộ SĐT trên URL)
  // =========================================================================
  it('1. Tra cứu bảo hành: SĐT có 1 phiếu bảo hành -> trả về đúng 1 phiếu, che PII', async () => {
    const getBlocked = await app.request('/api/public/warranty/phone?phone=0988111222');
    expect(getBlocked.status).toBe(405);

    const res = await postPhone('/api/public/warranty/phone', '0988111222');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(1);
    expect(data.phone_searched).toBe('0988***222');

    const item = data.warranties[0];
    expect(item.entitlement_code).toBe('BH-DH-2026-001');
    expect(item.device).toContain('Apple iPhone 13');
    expect(item.component).toBe('Thân máy & Bo mạch chủ');
    expect(item.start_date).toBe('2026-11-01');
    expect(item.end_date).toBe('2027-11-01');
    expect(item.status).toBe('ACTIVE');
    expect(item.status_label).toBe('Còn hiệu lực');

    // Không lộ tên khách, IMEI đầy đủ, ghi chú, tiền bạc
    const rawJson = JSON.stringify(data);
    expect(rawJson).not.toContain('Nguyễn Văn Một Phiếu');
    expect(rawJson).not.toContain('356789123456789');
    expect(rawJson).not.toContain('Ghi chú kỹ thuật bí mật 1');
    expect(rawJson).not.toContain('14500000');
  });

  it('2. Tra cứu bảo hành: SĐT có nhiều phiếu bảo hành -> trả về đầy đủ danh sách', async () => {
    const res = await postPhone('/api/public/warranty/phone', '0988333444');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(3);
    expect(data.warranties.length).toBe(3);
  });

  it('3. Tra cứu bảo hành: Chuẩn hóa SĐT dạng +84 và khoảng trắng (ví dụ: +84 988 111 222)', async () => {
    const res = await postPhone('/api/public/warranty/phone', '+84 988 111 222');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(1);
    expect(data.warranties[0].entitlement_code).toBe('BH-DH-2026-001');
  });

  it('4. Tra cứu bảo hành: SĐT không có hồ sơ -> trả về count = 0, không crash', async () => {
    const res = await postPhone('/api/public/warranty/phone', '0988555666');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(0);
    expect(data.warranties).toEqual([]);
  });

  it('5. Tra cứu bảo hành: Nhập sai định dạng -> trả về 400', async () => {
    const res = await postPhone('/api/public/warranty/phone', 'abc098');
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toContain('INVALID_PHONE');
  });

  // =========================================================================
  // PHẦN 2: THEO DÕI SỬA CHỮA BẰNG SĐT
  // =========================================================================
  it('6. Theo dõi sửa chữa: SĐT có 1 phiếu sửa -> trả về thiết bị, ngày tiếp nhận, tiến độ, ngày hẹn', async () => {
    const res = await postPhone('/api/public/repair/phone', '0988111222');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(1);
    expect(data.phone_searched).toBe('0988***222');

    const ticket = data.tickets[0];
    expect(ticket.ticket_code).toBe('SC-2026-0001');
    expect(ticket.device).toContain('Apple iPhone 13');
    expect(ticket.received_date).toBe('2026-11-01');
    expect(ticket.promise_date).toBe('2026-11-05');
    expect(ticket.status).toBe('DELIVERED');
    expect(ticket.status_label).toBe('Đã bàn giao máy');
    expect(ticket.progress_step).toBe(4);

    // Không lộ họ tên, IMEI, ghi chú nội bộ
    const rawJson = JSON.stringify(data);
    expect(rawJson).not.toContain('Nguyễn Văn Một Phiếu');
    expect(rawJson).not.toContain('356789123456789');
    expect(rawJson).not.toContain('Ghi chú nội bộ');
  });

  it('7. Theo dõi sửa chữa: Một SĐT có nhiều máy sửa -> danh sách ưu tiên phiếu ĐANG XỬ LÝ lên đầu!', async () => {
    // Customer 2 (0988333444) có 2 phiếu: SC-2026-0002 (DELIVERED) và SC-2026-0003 (REPAIRING)
    const res = await postPhone('/api/public/repair/phone', '0988333444');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(2);
    expect(data.tickets.length).toBe(2);

    // Bất biến ưu tiên: Phiếu đang xử lý (SC-2026-0003 - REPAIRING) PHẢI đứng trước phiếu đã giao (SC-2026-0002)!
    expect(data.tickets[0].ticket_code).toBe('SC-2026-0003');
    expect(data.tickets[0].is_in_progress).toBe(true);
    expect(data.tickets[0].status).toBe('REPAIRING');
    expect(data.tickets[0].status_label).toBe('Đang tiến hành sửa');

    expect(data.tickets[1].ticket_code).toBe('SC-2026-0002');
    expect(data.tickets[1].is_in_progress).toBe(false);
    expect(data.tickets[1].status).toBe('DELIVERED');
  });

  it('8. Theo dõi sửa chữa: Chuẩn hóa SĐT dạng +84 và xử lý khoảng trắng (ví dụ: +84 988 333 444)', async () => {
    const res = await postPhone('/api/public/repair/phone', '+84 988 333 444');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(2);
    expect(data.tickets[0].ticket_code).toBe('SC-2026-0003');
  });

  it('9. Theo dõi sửa chữa: Không tìm gần đúng hoặc trả hồ sơ của số khác (Exact Match)', async () => {
    // SĐT nhập: 0988333445 (chỉ khác số cuối so với 0988333444) -> PHẢI trả về 0 kết quả
    const res = await postPhone('/api/public/repair/phone', '0988333445');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(0);
    expect(data.tickets).toEqual([]);
  });

  it('10. Theo dõi sửa chữa: SĐT không có hồ sơ sửa máy -> trả về count = 0, không báo lỗi', async () => {
    const res = await postPhone('/api/public/repair/phone', '0988555666');
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(0);
    expect(data.tickets).toEqual([]);
  });

  it('11. Theo dõi sửa chữa: Nhập sai định dạng -> báo lỗi 400 INVALID_PHONE', async () => {
    const res = await postPhone('/api/public/repair/phone', '12345');
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toContain('INVALID_PHONE');
  });

  it('12. Tra cứu bằng SĐT chỉ cho phép xem tiến độ; KHÔNG cho sửa hồ sơ hoặc duyệt báo giá', async () => {
    // Endpoint tra cứu công khai bằng SĐT chỉ trả về tiến độ đọc
    const res = await postPhone('/api/public/repair/phone', '0988333444');
    const data = await res.json();

    expect(data.notice).toContain('Tra cứu bằng số điện thoại ở chế độ chỉ đọc tiến độ');
    // Không có trường token để duyệt hoặc endpoint duyệt công khai
    expect(JSON.stringify(data)).not.toContain('approve_url');
    expect(JSON.stringify(data)).not.toContain('token_hash');
  });

  it('13. Giới hạn lượt tra cứu (Rate limiting): Trả về 429 khi tra cứu liên tục vượt quá 10 lần/phút', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await postPhone('/api/public/repair/phone', '0988111222', {
        'cf-connecting-ip': '203.0.113.199',
      });
      expect(res.status).toBe(200);
    }

    const blockedRes = await postPhone('/api/public/repair/phone', '0988111222', {
      'cf-connecting-ip': '203.0.113.199',
    });
    expect(blockedRes.status).toBe(429);
    const blockedData = await blockedRes.json();
    expect(blockedData.error).toContain('RATE_LIMIT_EXCEEDED');
  });

  it('14. QR / Mã tra cứu vẫn là phương án bổ sung hoạt động bình thường trên cả 2 màn hình', async () => {
    const rawRepairToken = 'rep_secret_token_123456';
    const res = await app.request(`/api/public/track/${rawRepairToken}`);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.type).toBe('REPAIR');
    expect(data.ticket.ticket_code).toBe('SC-2026-0003');
    expect(data.ticket.device).toContain('iPhone 12');
  });
});
