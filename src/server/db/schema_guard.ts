import type { AppDatabase } from './app_database';

const initializedRawDbs = new WeakSet<object>();

function ensureTableColumn(raw: any, table: string, column: string, definition: string): void {
  const cols = (raw.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>) || [];
  if (!cols.some((c) => c.name === column)) {
    try {
      raw.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (!msg.includes('duplicate column') && !msg.includes('already exists')) {
        throw err;
      }
    }
  }
}

function ensureIndexSafe(raw: any, ddl: string): void {
  try {
    raw.exec(ddl);
  } catch {
    // Ignore if table/column is not present in minimal schema subsets
  }
}

/**
 * Ensures critical security, integrity columns, and high-throughput query indexes exist
 * on any local SQLite database handle (runs at most once per SQLite handle via WeakSet).
 * On Cloudflare D1 (`isRemoteD1 = true`), schema is managed via `migrations_d1/` so this is a fast no-op.
 */
export function ensureRuntimeSchema(db: AppDatabase): void {
  if (db.isRemoteD1 || typeof db.getRawDb !== 'function') {
    return;
  }
  const raw = db.getRawDb();
  if (!raw || initializedRawDbs.has(raw)) {
    return;
  }

  const tables = new Set(
    ((raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>) || []).map(
      (t) => t.name
    )
  );

  if (tables.has('admin_users')) {
    ensureTableColumn(raw, 'admin_users', 'credential_version', 'INTEGER NOT NULL DEFAULT 1');
  }
  if (tables.has('admin_sessions')) {
    ensureTableColumn(raw, 'admin_sessions', 'credential_version', 'INTEGER NOT NULL DEFAULT 1');
  }
  if (tables.has('warranty_entitlements')) {
    ensureTableColumn(raw, 'warranty_entitlements', 'customer_id', 'INTEGER REFERENCES partners(id)');
    ensureTableColumn(
      raw,
      'warranty_entitlements',
      'source_entitlement_id',
      'INTEGER REFERENCES warranty_entitlements(id)'
    );
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_entitlements_customer ON warranty_entitlements(customer_id);');
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_entitlements_customer_end ON warranty_entitlements(customer_id, current_end_date DESC);'
    );
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_entitlements_order_id ON warranty_entitlements(order_id);');
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_entitlements_repair_id ON warranty_entitlements(repair_ticket_id);'
    );
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_entitlements_status_end ON warranty_entitlements(status, current_end_date);'
    );
    if (tables.has('orders') && tables.has('repair_tickets')) {
      raw.exec(`
        UPDATE warranty_entitlements
        SET customer_id = COALESCE(
          (SELECT partner_id FROM orders WHERE orders.id = warranty_entitlements.order_id),
          (SELECT customer_id FROM repair_tickets WHERE repair_tickets.id = warranty_entitlements.repair_ticket_id)
        )
        WHERE customer_id IS NULL AND (order_id IS NOT NULL OR repair_ticket_id IS NOT NULL);
      `);
    }
  }
  if (tables.has('store_settings')) {
    ensureTableColumn(raw, 'store_settings', 'public_lookup_quarantined', 'INTEGER NOT NULL DEFAULT 0');
  }

  // High-throughput composite & expression indexes (matches migration 0007)
  if (tables.has('orders')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_orders_status_delivery_date ON orders(status, delivery_date);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_orders_status_id ON orders(status, id DESC);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_orders_partner_id ON orders(partner_id, id DESC);');
  }
  if (tables.has('order_lines')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_order_lines_order_id ON order_lines(order_id);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_order_lines_device_id ON order_lines(device_id);');
  }
  if (tables.has('devices')) {
    ensureTableColumn(raw, 'devices', 'lock_token', 'TEXT');
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_devices_status_ownership_id ON devices(status, ownership, id DESC);'
    );
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_devices_ownership_location ON devices(ownership, current_location);'
    );
  }
  if (tables.has('items')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_items_category_id ON items(category_id, id);');
  }
  if (tables.has('inventory_ledger')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_ledger_device_date ON inventory_ledger(device_id, record_date);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_ledger_date_voucher ON inventory_ledger(record_date, voucher_id);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_ledger_voucher ON inventory_ledger(voucher_id);');
  }
  if (tables.has('inventory_vouchers')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_vouchers_type_date ON inventory_vouchers(voucher_type, voucher_date);');
  }
  if (tables.has('repair_tickets')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_repairs_customer_id ON repair_tickets(customer_id, id DESC);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_repairs_status_id ON repair_tickets(status, id DESC);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_repairs_device_id ON repair_tickets(device_id);');
    ensureIndexSafe(
      raw,
      "CREATE INDEX IF NOT EXISTS idx_repairs_contact_phone_norm ON repair_tickets(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(contact_phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', ''));"
    );
  }
  if (tables.has('repair_quotes')) {
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_repair_quotes_ticket_status ON repair_quotes(ticket_id, status, version DESC);'
    );
  }
  if (tables.has('repair_parts_used')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_repair_parts_ticket ON repair_parts_used(ticket_id);');
  }
  if (tables.has('repair_contractor_dispatches')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_repair_dispatch_ticket ON repair_contractor_dispatches(ticket_id);');
    ensureIndexSafe(
      raw,
      'CREATE INDEX IF NOT EXISTS idx_repair_dispatch_status_return ON repair_contractor_dispatches(status, actual_return_date);'
    );
  }
  if (tables.has('warranty_claims')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_claims_entitlement_id ON warranty_claims(entitlement_id);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_claims_status_id ON warranty_claims(status, id DESC);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_claims_status_closed ON warranty_claims(status, closed_date);');
  }
  if (tables.has('cash_transactions')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_cash_tx_account_status ON cash_transactions(account_id, status);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_cash_tx_type_date ON cash_transactions(tx_type, tx_date);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_cash_tx_partner ON cash_transactions(partner_id);');
  }
  if (tables.has('debt_records')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_debt_type_status_id ON debt_records(debt_type, status, id DESC);');
  }
  if (tables.has('contact_logs')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_contact_logs_ticket_id ON contact_logs(ticket_id, id DESC);');
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_contact_logs_partner_id ON contact_logs(partner_id);');
  }
  if (tables.has('idempotency_records')) {
    ensureIndexSafe(raw, 'CREATE INDEX IF NOT EXISTS idx_idempotency_created_at ON idempotency_records(created_at);');
  }
  if (tables.has('partners')) {
    ensureIndexSafe(
      raw,
      "CREATE INDEX IF NOT EXISTS idx_partners_phone_norm ON partners(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', ''));"
    );
  }

  ensureIndexSafe(
    raw,
    `CREATE TABLE IF NOT EXISTS rate_limit_buckets (
      bucket_key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_start_ms INTEGER NOT NULL,
      locked_until_ms INTEGER NOT NULL DEFAULT 0
    );`
  );
  ensureIndexSafe(
    raw,
    'CREATE INDEX IF NOT EXISTS idx_rate_limit_window ON rate_limit_buckets(window_start_ms);'
  );

  db.clearStatementCache?.();
  initializedRawDbs.add(raw);
}
