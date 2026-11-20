-- TKC Tech Database Schema - Migration 0003
-- Cumulative hardening: ensure all critical columns exist idempotently
-- even if 0002 was previously marked as applied on legacy databases.

ALTER TABLE store_settings ADD COLUMN bank_name TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN bank_account_no TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN bank_account_name TEXT NOT NULL DEFAULT '';
ALTER TABLE store_settings ADD COLUMN vat_policy_notes TEXT NOT NULL DEFAULT '';

ALTER TABLE repair_tickets ADD COLUMN contact_phone TEXT;
ALTER TABLE repair_tickets ADD COLUMN contact_name TEXT;

ALTER TABLE repair_parts_used ADD COLUMN returned_qty INTEGER NOT NULL DEFAULT 0;

ALTER TABLE warranty_claims ADD COLUMN contact_phone TEXT;
ALTER TABLE warranty_claims ADD COLUMN tracking_code_hash TEXT;

ALTER TABLE cash_transactions ADD COLUMN direction TEXT CHECK(direction IN ('IN', 'OUT'));
