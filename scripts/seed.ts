import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { AuthService } from '../src/server/auth/auth_service';
import { runMigrations } from './migrate';

export async function runSeed(db: D1DatabaseLocal) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('LỖI BẢO VỆ: Không được phép nạp dữ liệu mẫu seed trong môi trường production!');
  }

  console.log('--- Starting Seed Process for TKC Tech (CHỈ DÙNG KIỂM THỬ) ---');

  const authService = new AuthService(db);

  // 1. Initial 3 Admins (Equal RBAC)
  await authService.initializeDefaultAdmins();
  console.log('✓ Seeded 3 Admin Users: admin1, admin2, admin3');

  // 2. Default Store Settings
  db.getRawDb().exec(`
    INSERT OR REPLACE INTO store_settings (
      id, store_name, tagline, phone, address, bank_name, bank_account_no, bank_account_name, vat_policy_notes
    ) VALUES (
      1, 'TKC Tech', 'Điện thoại • Sửa chữa • Bảo hành', '0901234567', '123 Đường Số 1, Quận 1, TP. Hồ Chí Minh',
      'Vietcombank', '0071000123456', 'TKC TECH CO LTD', 'Chính sách thuế: Giá đã bao gồm thuế GTGT theo quy định.'
    );
  `);
  console.log('✓ Seeded Store Settings (TKC Tech)');

  // 3. Initial Cash Accounts & Balanced Opening Capital Transactions
  db.getRawDb().exec(`
    INSERT OR REPLACE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
    VALUES 
      (1, 'QUY_TIEN_MAT', 'Quỹ tiền mặt tại quầy', 'CASH', 25000000),
      (2, 'NH_VIETCOMBANK', 'Tài khoản Vietcombank', 'BANK', 85000000);

    -- Opening Capital Vouchers matching account balances
    INSERT OR IGNORE INTO cash_transactions (
      id, tx_code, tx_type, account_id, partner_id, voucher_ref_type, amount, direction, tx_date, status, created_by
    ) VALUES
      (1, 'TX-INIT-01', 'IN_CAPITAL', 1, NULL, 'OPENING_BALANCE', 12500000, 'IN', '2026-09-01', 'RECONCILED', 1),
      (2, 'TX-INIT-02', 'IN_CAPITAL', 2, NULL, 'OPENING_BALANCE', 63500000, 'IN', '2026-09-01', 'RECONCILED', 1);
  `);
  console.log('✓ Seeded Cash Accounts & Opening Capital (Cash: 25M, Bank: 85M reconciled)');

  // 4. Categories & Models
  db.getRawDb().exec(`
    INSERT OR IGNORE INTO categories (id, code, name, type) VALUES
      (1, 'PHONE', 'Điện thoại di động', 'PHONE'),
      (2, 'PART', 'Linh kiện thay thế', 'PART'),
      (3, 'ACCESSORY', 'Phụ kiện', 'ACCESSORY'),
      (4, 'SERVICE', 'Dịch vụ sửa chữa', 'SERVICE');

    INSERT OR IGNORE INTO models (id, brand, model_name) VALUES
      (1, 'Apple', 'iPhone 11'),
      (2, 'Apple', 'iPhone 12'),
      (3, 'Apple', 'iPhone 13'),
      (4, 'Apple', 'iPhone 14 Pro'),
      (5, 'Samsung', 'Galaxy S23');
  `);

  // 5. Partners: 3 business partners + 15 customers
  db.getRawDb().exec(`
    INSERT OR IGNORE INTO partners (id, partner_code, name, phone, address, is_customer, is_supplier, is_contractor) VALUES
      (1, 'NCC-APPLE', 'Nhà phân phối Linh kiện Táo', '0911000001', '100 Nguyễn Trãi, Q5, HCM', 0, 1, 0),
      (2, 'THO-KINH', 'Thợ Ép Kính Minh Quân', '0911000002', '45 Hùng Vương, Q10, HCM', 0, 0, 1),
      (3, 'BAN-CU', 'Nguyễn Văn Bán Máy Cũ', '0911000003', '78 Lê Hồng Phong, HCM', 1, 1, 0),
      (4, 'KH-001', 'Phạm Hoàng Nam', '0901000001', '12 Cách Mạng Tháng 8, Q1', 1, 0, 0),
      (5, 'KH-002', 'Lê Thị Thu Thảo', '0901000002', '34 Nguyễn Thị Minh Khai, Q3', 1, 0, 0),
      (6, 'KH-003', 'Trần Đình Trọng', '0901000003', '56 Điện Biên Phủ, Bình Thạnh', 1, 0, 0),
      (7, 'KH-004', 'Vũ Minh Tuấn', '0901000004', '78 Hoàng Văn Thụ, Phú Nhuận', 1, 0, 0),
      (8, 'KH-005', 'Ngô Thanh Vân', '0901000005', '90 Lý Thường Kiệt, Tân Bình', 1, 0, 0),
      (9, 'KH-006', 'Đặng Quốc Huy', '0901000006', '102 Phan Đăng Lưu, Phú Nhuận', 1, 0, 0),
      (10, 'KH-007', 'Bùi Quỳnh Nga', '0901000007', '114 Võ Thị Sáu, Q3', 1, 0, 0),
      (11, 'KH-008', 'Dương Văn Khoa', '0901000008', '126 Trần Hưng Đạo, Q1', 1, 0, 0),
      (12, 'KH-009', 'Lý Hải My', '0901000009', '138 Hai Bà Trưng, Q1', 1, 0, 0),
      (13, 'KH-010', 'Hồ Quang Hiếu', '0901000010', '150 Nam Kỳ Khởi Nghĩa, Q3', 1, 0, 0),
      (14, 'KH-011', 'Phan Đăng Lưu', '0901000011', '162 Lê Duẩn, Q1', 1, 0, 0),
      (15, 'KH-012', 'Cao Thái Sơn', '0901000012', '174 Pasteur, Q3', 1, 0, 0),
      (16, 'KH-013', 'Đỗ Mỹ Linh', '0901000013', '186 Nguyễn Đình Chiểu, Q3', 1, 0, 0),
      (17, 'KH-014', 'Mai Phương Thúy', '0901000014', '198 Bà Huyện Thanh Quan, Q3', 1, 0, 0),
      (18, 'KH-015', 'Nguyễn Cao Kỳ', '0901000015', '210 Trương Định, Q3', 1, 0, 0);
  `);
  console.log('✓ Seeded 18 Partners (Suppliers, Contractors, Sellers & 15 Customers)');

  // 6. 20 Spare Parts & 6 Accessories (Items)
  const parts = [
    { code: 'PIN-IP11-NEW', name: 'Pin iPhone 11 Dung lượng cao (New)', q: 'NEW', min: 5, price: 350000 },
    { code: 'PIN-IP11-99', name: 'Pin iPhone 11 Zin bóc máy (99%)', q: 'GRADE_A', min: 3, price: 300000 },
    { code: 'PIN-IP12-NEW', name: 'Pin iPhone 12 Deji (New)', q: 'NEW', min: 5, price: 420000 },
    { code: 'PIN-IP13-NEW', name: 'Pin iPhone 13 Deji (New)', q: 'NEW', min: 5, price: 500000 },
    { code: 'PIN-IP14P-NEW', name: 'Pin iPhone 14 Pro (New)', q: 'NEW', min: 3, price: 650000 },
    { code: 'MAN-IP11-ZIN', name: 'Màn hình iPhone 11 Zin bóc máy', q: 'GRADE_A', min: 2, price: 1200000 },
    { code: 'MAN-IP11-GX', name: 'Màn hình iPhone 11 GX OLED', q: 'GRADE_B', min: 3, price: 850000 },
    { code: 'MAN-IP12-ZIN', name: 'Màn hình iPhone 12 Zin ép kính', q: 'GRADE_A', min: 2, price: 2100000 },
    { code: 'MAN-IP13-ZIN', name: 'Màn hình iPhone 13 Zin máy', q: 'GRADE_A', min: 2, price: 3200000 },
    { code: 'MAN-IP14P-ZIN', name: 'Màn hình iPhone 14 Pro Zin 120Hz', q: 'GRADE_A', min: 1, price: 6500000 },
    { code: 'CAM-IP11-ZIN', name: 'Cụm Camera sau iPhone 11', q: 'GRADE_A', min: 2, price: 750000 },
    { code: 'CAM-IP12-ZIN', name: 'Cụm Camera sau iPhone 12', q: 'GRADE_A', min: 2, price: 950000 },
    { code: 'CAM-IP13-ZIN', name: 'Cụm Camera sau iPhone 13', q: 'GRADE_A', min: 2, price: 1400000 },
    { code: 'SAC-IP11-CAP', name: 'Cáp chân sạc iPhone 11', q: 'GRADE_A', min: 3, price: 250000 },
    { code: 'SAC-IP12-CAP', name: 'Cáp chân sạc iPhone 12', q: 'GRADE_A', min: 3, price: 320000 },
    { code: 'SAC-IP13-CAP', name: 'Cáp chân sạc iPhone 13', q: 'GRADE_A', min: 3, price: 380000 },
    { code: 'LOA-IP11-TRUOC', name: 'Loa trong / Cảm biến iPhone 11', q: 'GRADE_A', min: 2, price: 200000 },
    { code: 'LOA-IP12-NGOAI', name: 'Cụm Loa chuông iPhone 12', q: 'GRADE_A', min: 2, price: 250000 },
    { code: 'RUNG-IP13-TAPTIC', name: 'Cục rung Taptic Engine iPhone 13', q: 'GRADE_A', min: 2, price: 220000 },
    { code: 'VO-IP12-BLUE', name: 'Vỏ sườn iPhone 12 Xanh Navy 99%', q: 'GRADE_B', min: 1, price: 600000 },
  ];

  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    db.getRawDb().prepare(`
      INSERT OR IGNORE INTO items (id, item_code, name, category_id, unit, quality_grade, min_stock, standard_price)
      VALUES (?, ?, ?, 2, 'Cái', ?, ?, ?)
    `).run(i + 1, p.code, p.name, p.q, p.min, p.price);
  }

  const accessories = [
    { code: 'PK-CAP-C-L', name: 'Cáp sạc Type-C sang Lightning 20W', price: 150000 },
    { code: 'PK-CU-20W', name: 'Củ sạc nhanh 20W chuẩn PD', price: 250000 },
    { code: 'PK-TAI-NGHE', name: 'Tai nghe EarPods Lightning chính hãng', price: 320000 },
    { code: 'PK-KINGKONG', name: 'Kính cường lực KingKong WTP', price: 80000 },
    { code: 'PK-OP-MAGSAFE', name: 'Ốp lưng trong suốt hỗ trợ MagSafe', price: 120000 },
    { code: 'PK-SAC-DP-10K', name: 'Sạc dự phòng 10.000mAh 22.5W', price: 350000 },
  ];

  for (let i = 0; i < accessories.length; i++) {
    const acc = accessories[i];
    db.getRawDb().prepare(`
      INSERT OR IGNORE INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (?, ?, ?, 3, 'Cái', ?)
    `).run(100 + i, acc.code, acc.name, acc.price);
  }
  console.log('✓ Seeded 20 Spare Parts & 6 Accessories');

  // 7. 30 Devices: Mix of In-stock, Sold, Custody, Contractor, 2 IMEIs, No IMEI, Faulty
  for (let i = 1; i <= 30; i++) {
    const code = `DEV-SEED-${String(i).padStart(2, '0')}`;
    let imei1: string | null = `3590000000000${String(i).padStart(2, '0')}`;
    let imei2: string | null = null;
    let ownership: 'STORE' | 'CUSTOMER' = 'STORE';
    let location: 'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR' | 'RETURNED_CUSTOMER' = 'MAIN_STORE';
    let status: 'IN_STOCK' | 'SOLD' | 'UNDER_REPAIR' | 'WARRANTY_HOLD' = 'IN_STOCK';
    let cost = 8000000 + (i % 6) * 1500000;
    let grade: 'NEW_SEAL' | '99%' | '95%' | 'FAULTY' = '99%';

    if (i === 1) {
      // TH01: Phone without IMEI yet
      imei1 = null;
      status = 'UNDER_REPAIR';
      ownership = 'CUSTOMER';
      cost = 0;
    } else if (i === 2) {
      // TH02: Dual SIM Phone with two IMEIs
      imei2 = `3590000000000${String(i).padStart(2, '0')}_SIM2`;
    } else if (i >= 3 && i <= 6) {
      // Customer repair custody devices (strictly zero store asset value)
      ownership = 'CUSTOMER';
      status = 'UNDER_REPAIR';
      location = i === 6 ? 'CONTRACTOR' : 'COUNTER';
      cost = 0;
    } else if (i >= 7 && i <= 15) {
      // Sold phones
      status = 'SOLD';
      location = 'RETURNED_CUSTOMER';
    } else if (i === 16) {
      // Faulty phone under warranty hold
      status = 'WARRANTY_HOLD';
      grade = 'FAULTY';
    }

    const appleModels = [
      'iPhone 13 Pro', 'iPhone 12', 'iPhone 18 Pro Max', 'iPhone 17 Pro', 'iPhone Air',
      'iPhone 16 Pro', 'iPhone 13', 'iPhone 14 Pro', 'iPhone Duo', 'iPhone 18 Pro Max',
      'iPhone 18 Pro', 'iPhone 17 Pro Max', 'iPhone 17 Pro', 'iPhone Air', 'iPhone 17',
      'iPhone 14 Pro', 'iPhone Duo', 'iPhone 18 Pro Max', 'iPhone 18 Pro', 'iPhone 17 Pro Max',
      'iPhone 17 Pro', 'iPhone Air', 'iPhone 17', 'iPhone 17e', 'iPhone 16 Pro Max',
      'iPhone 16 Pro', 'iPhone 16', 'iPhone 16e', 'iPhone 15 Pro Max', 'iPhone 14 Pro Max',
    ];
    const realModelName = appleModels[(i - 1) % appleModels.length];

    db.getRawDb().prepare(`
      INSERT OR IGNORE INTO devices (
        id, device_code, brand, model_name, imei1, imei2, appearance_grade, ownership, current_location, status, unit_cost
      ) VALUES (?, ?, 'Apple', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(i, code, realModelName, imei1, imei2, grade, ownership, location, status, cost);
  }
  console.log('✓ Seeded 30 Phone Devices (dual IMEI, no IMEI, custody, sold, faulty)');

  // 8. Opening Inventory Vouchers & Stock Ledger Lines (Reconciles In-Stock Phones & Parts)
  db.getRawDb().exec(`
    INSERT OR IGNORE INTO inventory_vouchers (
      id, voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
    ) VALUES 
      (1, 'PNK-OPENING-01', 'IN_OPENING', 'CONFIRMED', '2026-09-01', 1, 1, '2026-09-01 08:00:00', 'Số dư tồn kho đầu kỳ điện thoại'),
      (2, 'PNK-OPENING-02', 'IN_OPENING', 'CONFIRMED', '2026-09-01', 1, 1, '2026-09-01 08:00:00', 'Số dư tồn kho đầu kỳ linh kiện & phụ kiện'),
      (3, 'PXK-DH-2026-0001', 'OUT_SALE', 'CONFIRMED', '2026-11-01', 1, 1, '2026-11-01 10:00:00', 'Xuất bán máy đơn DH-2026-0001'),
      (4, 'PXK-DH-2026-0002', 'OUT_SALE', 'CONFIRMED', '2026-10-15', 1, 1, '2026-10-15 14:00:00', 'Xuất bán máy đơn DH-2026-0002');
  `);

  // Record opening ledger lines for in-stock store devices and sold devices 7, 8
  const storeDevices = db.prepare(`
    SELECT id, unit_cost, status FROM devices WHERE ownership = 'STORE'
  `).all<{ id: number; unit_cost: number; status: string }>();

  for (const dev of storeDevices.results) {
    db.getRawDb().prepare(`
      INSERT OR IGNORE INTO inventory_ledger (
        voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
      ) VALUES (1, '2026-09-01', ?, 'MAIN_STORE', 1, ?, 1, 'STORE')
    `).run(dev.id, dev.unit_cost);
  }

  // Record opening ledger lines for all 26 items (qty 10 each)
  const allItems = db.prepare('SELECT id, standard_price FROM items').all<{ id: number; standard_price: number }>();
  for (const itm of allItems.results) {
    const cost = Math.round(itm.standard_price * 0.7);
    db.getRawDb().prepare(`
      INSERT OR IGNORE INTO inventory_ledger (
        voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership
      ) VALUES (2, '2026-09-01', ?, 'MAIN_STORE', 10, ?, 10, 'STORE')
    `).run(itm.id, cost * 10);
  }

  // Record sales exit ledger lines for sold phones 7 and 8
  db.getRawDb().exec(`
    INSERT OR IGNORE INTO inventory_ledger (
      voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
    ) VALUES 
      (3, '2026-11-01', 7, 'MAIN_STORE', -1, -9500000, 0, 'STORE'),
      (4, '2026-10-15', 8, 'MAIN_STORE', -1, -11000000, 0, 'STORE');
  `);
  console.log('✓ Seeded Inventory Ledger & Stock Vouchers (reconciled NXT & stock balances)');

  // 9. Seed 8 Repair Tickets
  for (let i = 1; i <= 8; i++) {
    const ticketCode = `SC-2026-${String(i).padStart(4, '0')}`;
    const devId = i <= 6 ? i : 1;
    let status: any = 'REPAIRING';
    if (i === 1) status = 'RECEIVED';
    if (i === 2) status = 'WAITING_QUOTE_APPROVAL';
    if (i === 3) status = 'REPAIRING';
    if (i === 4) status = 'SENT_OUT';
    if (i === 5) status = 'WAITING_CUSTOMER_PICKUP';
    if (i === 6) status = 'DELIVERED';
    if (i === 7) status = 'CANCELLED_CANNOT_REPAIR';
    if (i === 8) status = 'DELIVERED';

    db.getRawDb().prepare(`
      INSERT OR IGNORE INTO repair_tickets (
        id, ticket_code, customer_id, device_id, customer_reported_fault, agreed_check_fee, status, tracking_code_hash, created_by,
        contact_phone, contact_name
      ) VALUES (?, ?, ?, ?, 'Lỗi kiểm tra mẫu ticket #' || ?, 50000, ?, 'hash_seed_rep_' || ?, 1, '0901000001', 'Phạm Hoàng Nam')
    `).run(i, ticketCode, 4 + (i % 5), devId, i, status, i);
  }
  console.log('✓ Seeded 8 Repair Tickets across all lifecycle stages');

  // 10. Seed Sales Orders with Order Lines & Cash Collections
  db.getRawDb().exec(`
    INSERT OR IGNORE INTO orders (
      id, order_code, partner_id, order_type, status, order_date, delivery_date, total_amount, paid_amount, remaining_debt, created_by
    ) VALUES 
      (1, 'DH-2026-0001', 4, 'SALE', 'DELIVERED', '2026-11-01', '2026-11-01', 12500000, 12500000, 0, 1),
      (2, 'DH-2026-0002', 5, 'SALE', 'DELIVERED', '2026-10-15', '2026-10-15', 21500000, 21500000, 0, 1);

    INSERT OR IGNORE INTO order_lines (
      id, order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
    ) VALUES 
      (1, 1, 'DEVICE', 7, 1, 12500000, 12500000, 9500000, 12),
      (2, 2, 'DEVICE', 8, 1, 21500000, 21500000, 11000000, 12);

    -- Cash transactions for the 2 delivered orders
    INSERT OR IGNORE INTO cash_transactions (
      id, tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
    ) VALUES 
      (3, 'TX-CASH-DH-2026-0001', 'IN_SALE', 1, 4, 'ORDER', 1, 12500000, 'IN', '2026-11-01', 'RECONCILED', 1),
      (4, 'TX-BANK-DH-2026-0002', 'IN_SALE', 2, 5, 'ORDER', 2, 21500000, 'IN', '2026-10-15', 'RECONCILED', 1);

    -- Customer 4 (0901000001) has 1 warranty entitlement
    INSERT OR IGNORE INTO warranty_entitlements (
      id, entitlement_code, order_id, repair_ticket_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
    ) VALUES (
      1, 'BH-DH-2026-001', 1, NULL, 7, 'Thân máy & Bo mạch chủ', '2026-11-01', '2027-11-01', '2027-11-01', 'ACTIVE', 'hash_seed_bh_1'
    );

    -- Customer 5 (0901000002) has 3 warranty entitlements (multiple items)
    INSERT OR IGNORE INTO warranty_entitlements (
      id, entitlement_code, order_id, repair_ticket_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
    ) VALUES 
      (2, 'BH-DH-2026-002', 2, NULL, 8, 'Thân máy & Màn hình', '2026-10-15', '2027-10-15', '2027-10-15', 'ACTIVE', 'hash_seed_bh_2'),
      (3, 'BH-DH-2026-003', 2, NULL, 8, 'Pin Deji bảo hành 12 tháng', '2026-10-15', '2027-10-15', '2027-10-15', 'ACTIVE', 'hash_seed_bh_3'),
      (4, 'BH-SC-2026-001', NULL, 2, 2, 'Màn hình GX OLED (Sửa chữa)', '2026-09-01', '2026-12-01', '2026-12-01', 'ACTIVE', 'hash_seed_bh_4');

    -- Seed 6 warranty claims corresponding to active operations
    INSERT OR IGNORE INTO warranty_claims (
      id, claim_code, entitlement_id, device_id, claim_date, received_date, reported_fault, status, created_by, contact_phone
    ) VALUES
      (1, 'BH-0086', 1, 7, '2026-11-16', '2026-11-16', 'Pin tụt nhanh, máy tự tắt nguồn.', 'PROCESSING', 1, '0901000001'),
      (2, 'BH-0085', 2, 8, '2026-11-16', '2026-11-16', 'Màn hình thỉnh thoảng sọc xanh góc phải, cảm ứng bình thường.', 'CHECKING', 1, '0901000002'),
      (3, 'BH-0084', 3, 8, '2026-11-15', '2026-11-15', 'Camera góc rộng bị mờ khi zoom x3.', 'WAITING_CUSTOMER', 1, '0901000002'),
      (4, 'BH-0083', 4, 2, '2026-11-15', '2026-11-15', 'Loa thoại nghe nhỏ, rè khi bật âm lượng lớn.', 'CHECKING', 1, '0901000001'),
      (5, 'BH-0082', 1, 7, '2026-11-14', '2026-11-14', 'Báo pin bảo trì sau 2 tháng thay pin mới.', 'WAITING_CUSTOMER', 1, '0901000001'),
      (6, 'BH-0081', 2, 8, '2026-11-14', '2026-11-14', 'Cắm sạc chập chờn, báo ẩm cổng sạc dù không vào nước.', 'PROCESSING', 1, '0901000002');

    -- Secret token lookup for QR code testing
    INSERT OR IGNORE INTO customer_access_tokens (id, token_hash, token_display_prefix, scope_type, scope_id, is_revoked, expires_at)
    VALUES (1, 'hash_seed_bh_1', 'BH-001', 'WARRANTY', 1, 0, '2027-11-01T23:59:59+07:00');
  `);
  console.log('✓ Seeded Warranty Entitlements for Single & Multiple Warranty Phone Lookups');

  // 11. 3-Month History (2026-09, 2026-10 locked, 2026-11 open)
  db.getRawDb().exec(`
    INSERT OR IGNORE INTO accounting_periods (period_name, start_date, end_date, status, locked_by, locked_at, report_snapshot_json)
    VALUES 
      ('2026-09', '2026-09-01', '2026-09-30', 'LOCKED', 1, '2026-09-30T23:59:59+07:00', '{"pnl":{"netRevenue":125000000,"grossProfit":28000000}}'),
      ('2026-10', '2026-10-01', '2026-10-31', 'LOCKED', 2, '2026-10-31T23:59:59+07:00', '{"pnl":{"netRevenue":142000000,"grossProfit":32500000}}'),
      ('2026-11', '2026-11-01', '2026-11-30', 'OPEN', NULL, NULL, NULL);
  `);
  console.log('✓ Seeded 3 Accounting Periods (2 Locked, 1 Open)');

  console.log('--- Seed Process Completed Successfully! ---');
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let dbArg: string | undefined;
  let confirmDemo = process.env.TKC_DEMO_MODE === 'true';

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--db' && process.argv[i + 1]) {
      dbArg = process.argv[++i];
    } else if (arg.startsWith('--db=')) {
      dbArg = arg.slice(5);
    } else if (arg === '--demo') {
      confirmDemo = true;
    }
  }

  if (!confirmDemo) {
    console.error(
      '✗ CHẶN AN TOÀN: Lệnh nạp dữ liệu mẫu yêu cầu xác nhận rõ chế độ demo (`npm.cmd run seed -- --demo`) ' +
        'và chỉ ghi vào database demo riêng (mặc định: data/tkc_tech_demo.db).'
    );
    process.exit(1);
  }

  const dbPath = path.resolve(dbArg || process.env.DB_PATH || path.resolve(process.cwd(), 'data/tkc_tech_demo.db'));
  const baseName = path.basename(dbPath).toLowerCase();
  if (!baseName.includes('demo') && !baseName.includes('test') && !baseName.includes('drill')) {
    console.error(
      `✗ LỖI BẢO VỆ: Từ chối nạp dữ liệu mẫu vào '${dbPath}'. Tên tệp database đích bắt buộc phải chứa 'demo' (ví dụ: data/tkc_tech_demo.db).`
    );
    process.exit(1);
  }

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const db = new D1DatabaseLocal(dbPath);
  try {
    runMigrations(db);
    await runSeed(db);
    const adminCount = db.prepare('SELECT count(*) as count FROM admin_users').first<{ count: number }>()?.count || 0;
    console.log(`✓ Seed finished. Demo Database: ${dbPath} (Admin users: ${adminCount})`);
  } catch (err: any) {
    console.error('✗ Seed error:', err);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}
