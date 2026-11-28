-- TKC Tech Database Schema - Migration 0007
-- High-Throughput Composite, Covering & Expression Indexes (Enterprise Query Optimization)

-- Orders: P&L date range, status filter + DESC sort, partner lookup
CREATE INDEX IF NOT EXISTS idx_orders_status_delivery_date ON orders(status, delivery_date);
CREATE INDEX IF NOT EXISTS idx_orders_status_id ON orders(status, id DESC);
CREATE INDEX IF NOT EXISTS idx_orders_partner_id ON orders(partner_id, id DESC);

-- Order lines: eliminates full scan on batch IN(...) and device history
CREATE INDEX IF NOT EXISTS idx_order_lines_order_id ON order_lines(order_id);
CREATE INDEX IF NOT EXISTS idx_order_lines_device_id ON order_lines(device_id);

-- Devices & Items: filtered inventory listing & category lookup
CREATE INDEX IF NOT EXISTS idx_devices_status_ownership_id ON devices(status, ownership, id DESC);
CREATE INDEX IF NOT EXISTS idx_devices_ownership_location ON devices(ownership, current_location);
CREATE INDEX IF NOT EXISTS idx_items_category_id ON items(category_id, id);

-- Inventory ledger & vouchers: single-pass NXT & P&L COGS aggregation
CREATE INDEX IF NOT EXISTS idx_ledger_device_date ON inventory_ledger(device_id, record_date);
CREATE INDEX IF NOT EXISTS idx_ledger_date_voucher ON inventory_ledger(record_date, voucher_id);
CREATE INDEX IF NOT EXISTS idx_ledger_voucher ON inventory_ledger(voucher_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_type_date ON inventory_vouchers(voucher_type, voucher_date);

-- Repairs & child tables: eliminate scans on ticket details and status queues
CREATE INDEX IF NOT EXISTS idx_repairs_customer_id ON repair_tickets(customer_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_repairs_status_id ON repair_tickets(status, id DESC);
CREATE INDEX IF NOT EXISTS idx_repairs_device_id ON repair_tickets(device_id);
CREATE INDEX IF NOT EXISTS idx_repair_quotes_ticket_status ON repair_quotes(ticket_id, status, version DESC);
CREATE INDEX IF NOT EXISTS idx_repair_parts_ticket ON repair_parts_used(ticket_id);
CREATE INDEX IF NOT EXISTS idx_repair_dispatch_ticket ON repair_contractor_dispatches(ticket_id);
CREATE INDEX IF NOT EXISTS idx_repair_dispatch_status_return ON repair_contractor_dispatches(status, actual_return_date);

-- Warranties & claims: O(log N) public lookups, expiry alerts, and P&L warranty cost
CREATE INDEX IF NOT EXISTS idx_entitlements_order_id ON warranty_entitlements(order_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_repair_id ON warranty_entitlements(repair_ticket_id);
CREATE INDEX IF NOT EXISTS idx_entitlements_status_end ON warranty_entitlements(status, current_end_date);
CREATE INDEX IF NOT EXISTS idx_entitlements_customer_end ON warranty_entitlements(customer_id, current_end_date DESC);
CREATE INDEX IF NOT EXISTS idx_claims_entitlement_id ON warranty_claims(entitlement_id);
CREATE INDEX IF NOT EXISTS idx_claims_status_id ON warranty_claims(status, id DESC);
CREATE INDEX IF NOT EXISTS idx_claims_status_closed ON warranty_claims(status, closed_date);

-- Finance, debts, logs & idempotency
CREATE INDEX IF NOT EXISTS idx_cash_tx_account_status ON cash_transactions(account_id, status);
CREATE INDEX IF NOT EXISTS idx_cash_tx_type_date ON cash_transactions(tx_type, tx_date);
CREATE INDEX IF NOT EXISTS idx_cash_tx_partner ON cash_transactions(partner_id);
CREATE INDEX IF NOT EXISTS idx_debt_type_status_id ON debt_records(debt_type, status, id DESC);
CREATE INDEX IF NOT EXISTS idx_contact_logs_ticket_id ON contact_logs(ticket_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_contact_logs_partner_id ON contact_logs(partner_id);
CREATE INDEX IF NOT EXISTS idx_idempotency_created_at ON idempotency_records(created_at);

-- SARGable expression indexes for normalized Vietnamese phone lookup (0xxx / +84xxx / 84xxx)
CREATE INDEX IF NOT EXISTS idx_partners_phone_norm
  ON partners(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', ''));
CREATE INDEX IF NOT EXISTS idx_repairs_contact_phone_norm
  ON repair_tickets(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(contact_phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', ''));
