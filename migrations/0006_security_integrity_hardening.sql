-- TKC Tech Database Schema - Migration 0006
-- Security & Data Integrity Hardening:
-- 1. Credential versioning on admin_users & admin_sessions to prevent login/password-change race conditions
-- 2. Direct customer_id & source_entitlement_id on warranty_entitlements to preserve ownership across device swaps
-- 3. Quarantine flag on store_settings when restoring onto a fresh machine without privacy tombstones

ALTER TABLE admin_users ADD COLUMN credential_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE admin_sessions ADD COLUMN credential_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE warranty_entitlements ADD COLUMN customer_id INTEGER REFERENCES partners(id);
ALTER TABLE warranty_entitlements ADD COLUMN source_entitlement_id INTEGER REFERENCES warranty_entitlements(id);

ALTER TABLE store_settings ADD COLUMN public_lookup_quarantined INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_entitlements_customer ON warranty_entitlements(customer_id);

UPDATE warranty_entitlements
SET customer_id = COALESCE(
  (SELECT partner_id FROM orders WHERE orders.id = warranty_entitlements.order_id),
  (SELECT customer_id FROM repair_tickets WHERE repair_tickets.id = warranty_entitlements.repair_ticket_id)
)
WHERE customer_id IS NULL AND (order_id IS NOT NULL OR repair_ticket_id IS NOT NULL);
