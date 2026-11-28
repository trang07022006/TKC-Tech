-- TKC Tech. Initial schema for a NEW, EMPTY D1 database only.

-- Prepared from seven Node migrations plus runtime schema. Structural defaults only.

CREATE TABLE accounting_periods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_name TEXT NOT NULL UNIQUE, 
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

CREATE TABLE admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES admin_users(id),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
, credential_version INTEGER NOT NULL DEFAULT 1);

CREATE TABLE admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'LOCKED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
, credential_version INTEGER NOT NULL DEFAULT 1);

CREATE TABLE audit_logs (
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

CREATE TABLE cash_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_code TEXT NOT NULL UNIQUE,
  account_name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK(account_type IN ('CASH', 'BANK')),
  current_balance INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE cash_transactions (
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

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('PHONE', 'PART', 'ACCESSORY', 'SERVICE')),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE contact_logs (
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

CREATE TABLE customer_access_tokens (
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

CREATE TABLE debt_records (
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

CREATE TABLE devices (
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

CREATE TABLE idempotency_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idempotency_key TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL,
  user_id INTEGER REFERENCES admin_users(id),
  request_hash TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE inventory_ledger (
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

CREATE TABLE inventory_voucher_lines (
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

CREATE TABLE inventory_vouchers (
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

CREATE TABLE items (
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

CREATE TABLE models (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand TEXT NOT NULL,
  model_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(brand, model_name)
);

CREATE TABLE order_lines (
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

CREATE TABLE orders (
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

CREATE TABLE partners (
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

CREATE TABLE privacy_audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL,
  request_date TEXT NOT NULL,
  anonymized_by INTEGER NOT NULL REFERENCES admin_users(id),
  anonymized_at TEXT NOT NULL DEFAULT (datetime('now')),
  fields_anonymized TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE repair_contractor_dispatches (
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

CREATE TABLE repair_parts_used (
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

CREATE TABLE repair_quotes (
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

CREATE TABLE repair_tickets (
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

CREATE TABLE store_settings (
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
, fx_usd_vnd REAL NOT NULL DEFAULT 25000, fx_twd_vnd REAL NOT NULL DEFAULT 800, fx_vn_date TEXT NOT NULL DEFAULT '', fx_updated_at TEXT NOT NULL DEFAULT '', fx_source TEXT NOT NULL DEFAULT 'DEFAULT', google_sheets_api_key TEXT NOT NULL DEFAULT '', google_sheets_id TEXT NOT NULL DEFAULT '', google_sheets_range TEXT NOT NULL DEFAULT 'A1:B2', google_sheets_csv_url TEXT NOT NULL DEFAULT '', public_lookup_quarantined INTEGER NOT NULL DEFAULT 0);

CREATE TABLE warranty_claims (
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

CREATE TABLE warranty_entitlements (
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
, customer_id INTEGER REFERENCES partners(id), source_entitlement_id INTEGER REFERENCES warranty_entitlements(id));

CREATE TABLE warranty_policies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  policy_name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  terms_text TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(policy_name, version)
);

CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);

CREATE INDEX idx_audit_user ON audit_logs(user_id);

CREATE INDEX idx_cash_tx_account_status ON cash_transactions(account_id, status);

CREATE INDEX idx_cash_tx_date ON cash_transactions(tx_date);

CREATE INDEX idx_cash_tx_partner ON cash_transactions(partner_id);

CREATE INDEX idx_cash_tx_type_date ON cash_transactions(tx_type, tx_date);

CREATE INDEX idx_claims_entitlement_id ON warranty_claims(entitlement_id);

CREATE INDEX idx_claims_status_closed ON warranty_claims(status, closed_date);

CREATE INDEX idx_claims_status_id ON warranty_claims(status, id DESC);

CREATE INDEX idx_contact_logs_partner_id ON contact_logs(partner_id);

CREATE INDEX idx_contact_logs_ticket_id ON contact_logs(ticket_id, id DESC);

CREATE INDEX idx_customer_tokens ON customer_access_tokens(token_hash);

CREATE INDEX idx_debt_partner ON debt_records(partner_id, status);

CREATE INDEX idx_debt_type_status_id ON debt_records(debt_type, status, id DESC);

CREATE INDEX idx_devices_code ON devices(device_code);

CREATE INDEX idx_devices_imei1 ON devices(imei1);

CREATE INDEX idx_devices_imei2 ON devices(imei2);

CREATE INDEX idx_devices_ownership_location ON devices(ownership, current_location);

CREATE INDEX idx_devices_status ON devices(status);

CREATE INDEX idx_devices_status_ownership_id ON devices(status, ownership, id DESC);

CREATE INDEX idx_entitlements_customer ON warranty_entitlements(customer_id);

CREATE INDEX idx_entitlements_customer_end ON warranty_entitlements(customer_id, current_end_date DESC);

CREATE INDEX idx_entitlements_device ON warranty_entitlements(device_id);

CREATE INDEX idx_entitlements_order_id ON warranty_entitlements(order_id);

CREATE INDEX idx_entitlements_repair_id ON warranty_entitlements(repair_ticket_id);

CREATE INDEX idx_entitlements_status_end ON warranty_entitlements(status, current_end_date);

CREATE INDEX idx_entitlements_tracking ON warranty_entitlements(tracking_code_hash);

CREATE INDEX idx_idempotency_created_at ON idempotency_records(created_at);

CREATE INDEX idx_idempotency_key ON idempotency_records(idempotency_key);

CREATE INDEX idx_items_category_id ON items(category_id, id);

CREATE INDEX idx_items_code ON items(item_code);

CREATE INDEX idx_ledger_date_voucher ON inventory_ledger(record_date, voucher_id);

CREATE INDEX idx_ledger_device ON inventory_ledger(device_id);

CREATE INDEX idx_ledger_device_date ON inventory_ledger(device_id, record_date);

CREATE INDEX idx_ledger_item ON inventory_ledger(item_id, record_date);

CREATE INDEX idx_ledger_voucher ON inventory_ledger(voucher_id);

CREATE INDEX idx_order_lines_device_id ON order_lines(device_id);

CREATE INDEX idx_order_lines_order_id ON order_lines(order_id);

CREATE INDEX idx_orders_partner_id ON orders(partner_id, id DESC);

CREATE INDEX idx_orders_status_delivery_date ON orders(status, delivery_date);

CREATE INDEX idx_orders_status_id ON orders(status, id DESC);

CREATE INDEX idx_partners_code ON partners(partner_code);

CREATE INDEX idx_partners_phone ON partners(phone);

CREATE INDEX idx_partners_phone_norm
  ON partners(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', ''));

CREATE INDEX idx_repair_dispatch_status_return ON repair_contractor_dispatches(status, actual_return_date);

CREATE INDEX idx_repair_dispatch_ticket ON repair_contractor_dispatches(ticket_id);

CREATE INDEX idx_repair_parts_ticket ON repair_parts_used(ticket_id);

CREATE INDEX idx_repair_quotes_ticket_status ON repair_quotes(ticket_id, status, version DESC);

CREATE INDEX idx_repairs_contact_phone_norm
  ON repair_tickets(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(contact_phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', ''));

CREATE INDEX idx_repairs_customer_id ON repair_tickets(customer_id, id DESC);

CREATE INDEX idx_repairs_device_id ON repair_tickets(device_id);

CREATE INDEX idx_repairs_status_id ON repair_tickets(status, id DESC);

CREATE INDEX idx_repairs_tracking ON repair_tickets(tracking_code_hash);

CREATE INDEX idx_sessions_token ON admin_sessions(token_hash);

CREATE INDEX idx_sessions_user ON admin_sessions(user_id);

CREATE INDEX idx_vouchers_type_date ON inventory_vouchers(voucher_type, voucher_date);

-- TKC Tech Database Schema - Migration 0005
-- Clean store structural bootstrap (0 transactions, 0 inventory, 0 balances)
-- Ensures a newly initialized clean database can record real purchases, sales, and cash movements immediately.

INSERT OR IGNORE INTO store_settings (
  id, store_name, tagline, phone, address, website, bank_name, bank_account_no, bank_account_name, vat_policy_notes
) VALUES (
  1, 'TKC Tech', 'Điện thoại • Sửa chữa • Bảo hành', '', '', '', '', '', '', ''
);

INSERT OR IGNORE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
VALUES
  (1, 'QUY_TIEN_MAT', 'Quỹ tiền mặt tại quầy', 'CASH', 0),
  (2, 'NH_CHUYEN_KHOAN', 'Tài khoản ngân hàng', 'BANK', 0);

INSERT OR IGNORE INTO categories (id, code, name, type, sort_order)
VALUES
  (1, 'PHONE', 'Điện thoại', 'PHONE', 1),
  (2, 'PART', 'Linh kiện sửa chữa', 'PART', 2),
  (3, 'ACCESSORY', 'Phụ kiện', 'ACCESSORY', 3),
  (4, 'SERVICE', 'Dịch vụ kỹ thuật', 'SERVICE', 4);

INSERT OR IGNORE INTO warranty_policies (id, policy_name, version, terms_text, is_active)
VALUES (
  1,
  'Chính sách bảo hành tiêu chuẩn TKC Tech',
  1,
  'Giao đúng mô tả, bao test rõ ràng, bảo hành minh bạch theo tem niêm phong và dữ liệu điện tử tại TKC Tech. Không bảo hành rơi vỡ, tì đè, vào nước, cháy nổ hoặc tự ý can thiệp phần cứng.',
  1
);
