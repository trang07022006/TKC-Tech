-- TKC Tech Database Schema - Migration 0001
-- SQLite / Cloudflare D1 Native Compatible

PRAGMA foreign_keys = ON;

-- 1. Tài khoản quản trị (3 tài khoản quyền ngang nhau)
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'LOCKED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Phiên làm việc quản trị
CREATE TABLE IF NOT EXISTS admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES admin_users(id),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON admin_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON admin_sessions(user_id);

-- 3. Cài đặt hệ thống & cấu hình cửa hàng
CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  store_name TEXT NOT NULL DEFAULT 'TKC Tech',
  tagline TEXT NOT NULL DEFAULT 'Điện thoại • Sửa chữa • Bảo hành',
  phone TEXT NOT NULL DEFAULT '0900000000',
  address TEXT NOT NULL DEFAULT '123 Đường Kiểm Thử, TP. Hồ Chí Minh',
  website TEXT NOT NULL DEFAULT 'http://localhost:5173',
  bank_name TEXT NOT NULL DEFAULT '',
  bank_account_no TEXT NOT NULL DEFAULT '',
  bank_account_name TEXT NOT NULL DEFAULT '',
  vat_policy_notes TEXT NOT NULL DEFAULT '',
  policy_version TEXT NOT NULL DEFAULT '1.0',
  is_production_ready INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Nhật ký kiểm tra bất biến (Audit Logs)
CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES admin_users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  old_values TEXT,
  new_values TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);

-- 5. Chống gửi lặp (Idempotency Records)
CREATE TABLE IF NOT EXISTS idempotency_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL,
  user_id INTEGER REFERENCES admin_users(id),
  request_hash TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_idempotency_key ON idempotency_records(idempotency_key);

-- 6. Đối tác (Khách hàng, Nhà cung cấp, Thợ ngoài, Người bán máy cũ)
CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  notes TEXT,
  is_customer INTEGER NOT NULL DEFAULT 1,
  is_supplier INTEGER NOT NULL DEFAULT 0,
  is_contractor INTEGER NOT NULL DEFAULT 0,
  is_anonymized INTEGER NOT NULL DEFAULT 0,
  anonymized_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_partners_code ON partners(partner_code);
CREATE INDEX IF NOT EXISTS idx_partners_phone ON partners(phone);

-- 7. Danh mục & Dòng máy
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('PHONE', 'PART', 'ACCESSORY', 'SERVICE')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand TEXT NOT NULL,
  model_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(brand, model_name)
);

-- 8. Danh mục hàng theo số lượng (Linh kiện, Phụ kiện, Dịch vụ)
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  model_id INTEGER REFERENCES models(id),
  unit TEXT NOT NULL DEFAULT 'Cái',
  quality_grade TEXT NOT NULL DEFAULT 'NEW' CHECK(quality_grade IN ('NEW', 'GRADE_A', 'GRADE_B', 'FAULTY')),
  min_stock INTEGER NOT NULL DEFAULT 0,
  standard_price INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_items_code ON items(item_code);

-- 9. Thiết bị điện thoại (Hồ sơ theo chiếc bất biến)
CREATE TABLE IF NOT EXISTS devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_code TEXT NOT NULL UNIQUE,
  brand TEXT NOT NULL,
  model_name TEXT NOT NULL,
  imei1 TEXT,
  imei2 TEXT,
  serial TEXT,
  color TEXT,
  capacity TEXT,
  appearance_grade TEXT NOT NULL DEFAULT '99%' CHECK(appearance_grade IN ('NEW_SEAL', '99%', '95%', 'FAULTY')),
  ownership TEXT NOT NULL DEFAULT 'STORE' CHECK(ownership IN ('STORE', 'CUSTOMER', 'CONTRACTOR')),
  current_location TEXT NOT NULL DEFAULT 'MAIN_STORE' CHECK(current_location IN ('COUNTER', 'MAIN_STORE', 'CONTRACTOR', 'SUPPLIER', 'RETURNED_CUSTOMER')),
  status TEXT NOT NULL DEFAULT 'IN_STOCK' CHECK(status IN ('IN_STOCK', 'RESERVED', 'SOLD', 'UNDER_REPAIR', 'WARRANTY_HOLD', 'RETURNED_TO_CUSTOMER')),
  unit_cost INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_devices_code ON devices(device_code);
CREATE INDEX IF NOT EXISTS idx_devices_imei1 ON devices(imei1);
CREATE INDEX IF NOT EXISTS idx_devices_imei2 ON devices(imei2);
CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(status);

-- 10. Phiếu kho & Dòng phiếu kho
CREATE TABLE IF NOT EXISTS inventory_vouchers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  voucher_code TEXT NOT NULL UNIQUE,
  voucher_type TEXT NOT NULL CHECK(voucher_type IN (
    'IN_PURCHASE', 'IN_CUSTOMER_RETURN', 'IN_UNUSED_PART', 'IN_OPENING',
    'OUT_SALE', 'OUT_REPAIR', 'OUT_WARRANTY', 'OUT_SUPPLIER_RETURN', 'OUT_DAMAGED',
    'ADJUST_STOCK', 'TRANSFER_LOCATION'
  )),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'CONFIRMED', 'CANCELLED')),
  voucher_date TEXT NOT NULL,
  partner_id INTEGER REFERENCES partners(id),
  total_amount INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_by INTEGER NOT NULL REFERENCES admin_users(id),
  confirmed_by INTEGER REFERENCES admin_users(id),
  confirmed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventory_voucher_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  voucher_id INTEGER NOT NULL REFERENCES inventory_vouchers(id) ON DELETE CASCADE,
  item_id INTEGER REFERENCES items(id),
  device_id INTEGER REFERENCES devices(id),
  from_location TEXT,
  to_location TEXT,
  quantity INTEGER NOT NULL CHECK(quantity != 0),
  unit_price INTEGER NOT NULL DEFAULT 0,
  line_total INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);

-- 11. Sổ biến động kho chi tiết (Inventory Ledger - Bất biến)
CREATE TABLE IF NOT EXISTS inventory_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  voucher_id INTEGER NOT NULL REFERENCES inventory_vouchers(id),
  voucher_line_id INTEGER REFERENCES inventory_voucher_lines(id),
  record_date TEXT NOT NULL,
  item_id INTEGER REFERENCES items(id),
  device_id INTEGER REFERENCES devices(id),
  location TEXT NOT NULL,
  change_qty INTEGER NOT NULL,
  change_cost_amount INTEGER NOT NULL,
  resulting_qty INTEGER NOT NULL,
  ownership TEXT NOT NULL DEFAULT 'STORE' CHECK(ownership IN ('STORE', 'CUSTOMER', 'CONTRACTOR')),
  quality_grade TEXT NOT NULL DEFAULT 'NEW',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ledger_item ON inventory_ledger(item_id, record_date);
CREATE INDEX IF NOT EXISTS idx_ledger_device ON inventory_ledger(device_id);

-- 12. Đơn bán hàng / đổi trả
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code TEXT NOT NULL UNIQUE,
  partner_id INTEGER NOT NULL REFERENCES partners(id),
  order_type TEXT NOT NULL DEFAULT 'SALE' CHECK(order_type IN ('SALE', 'RETURN', 'EXCHANGE', 'TRADE_IN')),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'DEPOSITED', 'PAID', 'DELIVERED', 'CANCELLED', 'RETURNED')),
  order_date TEXT NOT NULL,
  delivery_date TEXT,
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  remaining_debt INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_by INTEGER NOT NULL REFERENCES admin_users(id),
  confirmed_by INTEGER REFERENCES admin_users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  line_type TEXT NOT NULL CHECK(line_type IN ('DEVICE', 'ACCESSORY', 'PART', 'GIFT', 'TRADE_IN_PURCHASE')),
  device_id INTEGER REFERENCES devices(id),
  item_id INTEGER REFERENCES items(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_price INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  line_total INTEGER NOT NULL DEFAULT 0,
  cost_price INTEGER NOT NULL DEFAULT 0,
  warranty_months INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);

-- 13. Phiếu tiếp nhận sửa chữa
CREATE TABLE IF NOT EXISTS repair_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_code TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES partners(id),
  device_id INTEGER NOT NULL REFERENCES devices(id),
  contact_phone TEXT,
  contact_name TEXT,
  customer_reported_fault TEXT NOT NULL,
  received_condition TEXT,
  accessories_received TEXT,
  agreed_check_fee INTEGER NOT NULL DEFAULT 0,
  promise_date TEXT,
  status TEXT NOT NULL DEFAULT 'RECEIVED' CHECK(status IN (
    'RECEIVED', 'CHECKING', 'WAITING_QUOTE_APPROVAL', 'WAITING_PARTS',
    'REPAIRING', 'SENT_OUT', 'CHECKING_RESULT', 'WAITING_CUSTOMER_PICKUP',
    'DELIVERED', 'CANCELLED_CANNOT_REPAIR'
  )),
  tracking_code_hash TEXT NOT NULL UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  created_by INTEGER NOT NULL REFERENCES admin_users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_repairs_tracking ON repair_tickets(tracking_code_hash);

-- 14. Báo giá sửa chữa theo phiên bản
CREATE TABLE IF NOT EXISTS repair_quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES repair_tickets(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  quote_date TEXT NOT NULL,
  items_detail_json TEXT NOT NULL,
  estimated_fee INTEGER NOT NULL DEFAULT 0,
  warranty_terms TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT', 'SENT', 'APPROVED', 'REJECTED')),
  approved_at TEXT,
  approval_channel TEXT CHECK(approval_channel IN ('CALL', 'ZALO', 'COUNTER')),
  approved_by_user_id INTEGER REFERENCES admin_users(id),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(ticket_id, version)
);

-- 15. Linh kiện sử dụng cho phiếu sửa
CREATE TABLE IF NOT EXISTS repair_parts_used (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES repair_tickets(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  unit_cost INTEGER NOT NULL DEFAULT 0,
  total_cost INTEGER NOT NULL DEFAULT 0,
  returned_qty INTEGER NOT NULL DEFAULT 0 CHECK(returned_qty >= 0),
  is_returned INTEGER NOT NULL DEFAULT 0,
  returned_condition TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 16. Giao việc thợ ngoài
CREATE TABLE IF NOT EXISTS repair_contractor_dispatches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES repair_tickets(id) ON DELETE CASCADE,
  contractor_id INTEGER NOT NULL REFERENCES partners(id),
  dispatch_date TEXT NOT NULL,
  expected_return_date TEXT,
  actual_return_date TEXT,
  estimated_fee INTEGER NOT NULL DEFAULT 0,
  actual_fee INTEGER NOT NULL DEFAULT 0,
  result_notes TEXT,
  status TEXT NOT NULL DEFAULT 'DISPATCHED' CHECK(status IN ('DISPATCHED', 'RETURNED_SUCCESS', 'RETURNED_FAILED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 17. Chính sách bảo hành
CREATE TABLE IF NOT EXISTS warranty_policies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  policy_name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  terms_text TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(policy_name, version)
);

-- 18. Quyền bảo hành của từng máy / hạng mục
CREATE TABLE IF NOT EXISTS warranty_entitlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entitlement_code TEXT NOT NULL UNIQUE,
  order_id INTEGER REFERENCES orders(id),
  repair_ticket_id INTEGER REFERENCES repair_tickets(id),
  device_id INTEGER NOT NULL REFERENCES devices(id),
  item_id INTEGER REFERENCES items(id),
  component_name TEXT NOT NULL,
  policy_id INTEGER REFERENCES warranty_policies(id),
  start_date TEXT NOT NULL,
  original_end_date TEXT NOT NULL,
  current_end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'SUSPENDED', 'EXTENDED', 'REPLACED', 'EXPIRED', 'REVOKED')),
  tracking_code_hash TEXT NOT NULL UNIQUE,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_entitlements_device ON warranty_entitlements(device_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_tracking ON warranty_entitlements(tracking_code_hash);

-- 19. Từng lượt tiếp nhận xử lý bảo hành
CREATE TABLE IF NOT EXISTS warranty_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  claim_code TEXT NOT NULL UNIQUE,
  entitlement_id INTEGER NOT NULL REFERENCES warranty_entitlements(id),
  device_id INTEGER NOT NULL REFERENCES devices(id),
  contact_phone TEXT,
  tracking_code_hash TEXT,
  claim_date TEXT NOT NULL,
  received_date TEXT NOT NULL,
  reported_fault TEXT NOT NULL,
  verified_fault TEXT,
  resolution_type TEXT CHECK(resolution_type IN ('REPAIR', 'REPLACE_PART', 'REPLACE_DEVICE', 'REFUND', 'REJECTED')),
  resolution_cost INTEGER NOT NULL DEFAULT 0,
  supplier_reimbursement_status TEXT NOT NULL DEFAULT 'NONE' CHECK(supplier_reimbursement_status IN ('NONE', 'REQUESTED', 'APPROVED', 'RECEIVED')),
  supplier_reimbursement_amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'CHECKING' CHECK(status IN ('CHECKING', 'PROCESSING', 'WAITING_CUSTOMER', 'COMPLETED', 'REJECTED')),
  closed_date TEXT,
  notes TEXT,
  created_by INTEGER NOT NULL REFERENCES admin_users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 20. Quỹ tiền mặt & Tài khoản ngân hàng
CREATE TABLE IF NOT EXISTS cash_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_code TEXT NOT NULL UNIQUE,
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK(account_type IN ('CASH', 'BANK')),
  current_balance INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 21. Khoản thu chi thực tế
CREATE TABLE IF NOT EXISTS cash_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_code TEXT NOT NULL UNIQUE,
  tx_type TEXT NOT NULL CHECK(tx_type IN (
    'IN_SALE', 'IN_REPAIR', 'IN_DEBT_COLLECTION', 'IN_DEPOSIT', 'IN_CAPITAL',
    'OUT_PURCHASE', 'OUT_REPAIR_PARTS', 'OUT_CONTRACTOR', 'OUT_OPERATING',
    'OUT_REFUND', 'OUT_WITHDRAWAL', 'TRANSFER_INTERNAL'
  )),
  account_id INTEGER NOT NULL REFERENCES cash_accounts(id),
  partner_id INTEGER REFERENCES partners(id),
  voucher_ref_type TEXT,
  voucher_ref_id INTEGER,
  amount INTEGER NOT NULL CHECK(amount > 0),
  direction TEXT CHECK(direction IN ('IN', 'OUT')),
  tx_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'RECONCILED' CHECK(status IN ('RECONCILED', 'UNRECONCILED')),
  notes TEXT,
  created_by INTEGER NOT NULL REFERENCES admin_users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cash_tx_date ON cash_transactions(tx_date);

-- 22. Sổ chi tiết công nợ
CREATE TABLE IF NOT EXISTS debt_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL REFERENCES partners(id),
  tx_date TEXT NOT NULL,
  debt_type TEXT NOT NULL CHECK(debt_type IN ('RECEIVABLE', 'PAYABLE')),
  ref_type TEXT NOT NULL,
  ref_id INTEGER NOT NULL,
  original_amount INTEGER NOT NULL CHECK(original_amount > 0),
  paid_amount INTEGER NOT NULL DEFAULT 0 CHECK(paid_amount >= 0),
  remaining_amount INTEGER NOT NULL CHECK(remaining_amount >= 0),
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'PARTIALLY_PAID', 'SETTLED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_debt_partner ON debt_records(partner_id, status);

-- 23. Nhật ký liên hệ thủ công
CREATE TABLE IF NOT EXISTS contact_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL REFERENCES partners(id),
  ticket_id INTEGER REFERENCES repair_tickets(id),
  channel TEXT NOT NULL DEFAULT 'ZALO' CHECK(channel IN ('ZALO', 'PHONE', 'DIRECT')),
  contact_type TEXT NOT NULL CHECK(contact_type IN ('INTAKE', 'QUOTE', 'READY', 'REMINDER')),
  contact_result TEXT NOT NULL CHECK(contact_result IN ('CONNECTED', 'UNREACHABLE', 'DECLINED')),
  notes TEXT,
  contacted_by INTEGER NOT NULL REFERENCES admin_users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 24. Mã tra cứu khách hàng
CREATE TABLE IF NOT EXISTS customer_access_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  token_display_prefix TEXT NOT NULL,
  scope_type TEXT NOT NULL CHECK(scope_type IN ('REPAIR', 'WARRANTY')),
  scope_id INTEGER NOT NULL,
  is_revoked INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  last_failed_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_customer_tokens ON customer_access_tokens(token_hash);

-- 25. Kỳ kế toán / quản trị và chốt tháng
CREATE TABLE IF NOT EXISTS accounting_periods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_name TEXT NOT NULL UNIQUE, -- YYYY-MM
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN', 'LOCKING', 'LOCKED')),
  locked_by INTEGER REFERENCES admin_users(id),
  locked_at TEXT,
  reopened_by INTEGER REFERENCES admin_users(id),
  reopened_at TEXT,
  reopen_reason TEXT,
  report_snapshot_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 26. Nhật ký xử lý xóa thông tin cá nhân
CREATE TABLE IF NOT EXISTS privacy_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  request_date TEXT NOT NULL,
  anonymized_by INTEGER NOT NULL REFERENCES admin_users(id),
  anonymized_at TEXT NOT NULL DEFAULT (datetime('now')),
  fields_anonymized TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

