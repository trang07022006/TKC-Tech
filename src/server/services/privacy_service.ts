import { type AppDatabase, type AppPreparedStatement, sqlStmt } from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { evaluateAnonymizationEligibility, createAnonymizedPartner } from '../../domain/privacy';
import { getVietnamTodayStr } from '../../domain/dates';

export class PrivacyService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
  }

  /**
   * Evaluates whether a partner/customer is eligible for personal data anonymization.
   * Checks direct & swapped warranties (customer_id), sales warranties, repair warranties,
   * open claims, open repairs, custody devices, outstanding debts, and unsettled deposits.
   */
  async evaluatePartner(partnerId: number) {
    ensureRuntimeSchema(this.db);
    const partner = await this.db
      .prepare('SELECT id, partner_code, name, phone, is_anonymized FROM partners WHERE id = ?')
      .bind(partnerId)
      .first<{ id: number; partner_code: string; name: string; phone: string | null; is_anonymized: number }>();

    if (!partner) throw new Error('PARTNER_NOT_FOUND');
    if (partner.is_anonymized === 1) {
      return {
        isEligible: false,
        blockReasons: ['Khách hàng này đã được khử nhận dạng trước đó'],
        partnerName: partner.name,
        phone: partner.phone,
        partnerId: partner.id,
      };
    }

    const todayStr = getVietnamTodayStr();

    const activeWarranties =
      (
        await this.db
          .prepare(
            `SELECT COUNT(*) as count
             FROM warranty_entitlements e
             LEFT JOIN orders o ON e.order_id = o.id
             LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
             WHERE (e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?)
               AND (
                 (e.status IN ('ACTIVE', 'EXTENDED') AND e.current_end_date >= ?)
                 OR e.status = 'SUSPENDED'
               )`
          )
          .bind(partnerId, partnerId, partnerId, todayStr)
          .first<{ count: number }>()
      )?.count ?? 0;

    const openClaims =
      (
        await this.db
          .prepare(
            `SELECT COUNT(*) as count
             FROM warranty_claims c
             JOIN warranty_entitlements e ON c.entitlement_id = e.id
             LEFT JOIN orders o ON e.order_id = o.id
             LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
             WHERE (e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?)
               AND c.status NOT IN ('COMPLETED', 'REJECTED')`
          )
          .bind(partnerId, partnerId, partnerId)
          .first<{ count: number }>()
      )?.count ?? 0;

    const openRepairs =
      (
        await this.db
          .prepare(
            `SELECT COUNT(*) as count
             FROM repair_tickets
             WHERE customer_id = ? AND status NOT IN ('DELIVERED', 'CANCELLED_CANNOT_REPAIR')`
          )
          .bind(partnerId)
          .first<{ count: number }>()
      )?.count ?? 0;

    const custodyDevices =
      (
        await this.db
          .prepare(
            `SELECT COUNT(*) as count
             FROM devices d
             JOIN repair_tickets t ON t.device_id = d.id
             WHERE t.customer_id = ? AND d.status != 'RETURNED_TO_CUSTOMER'`
          )
          .bind(partnerId)
          .first<{ count: number }>()
      )?.count ?? 0;

    const debtRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(remaining_amount), 0) as total_debt
         FROM debt_records
         WHERE partner_id = ? AND status != 'SETTLED'`
      )
      .bind(partnerId)
      .first<{ total_debt: number }>();
    const outstandingDebt = debtRow?.total_debt ?? 0;

    const depositRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(paid_amount), 0) as total_deposit
         FROM orders
         WHERE partner_id = ? AND status = 'DEPOSITED' AND paid_amount > 0`
      )
      .bind(partnerId)
      .first<{ total_deposit: number }>();
    const unsettledDeposit = depositRow?.total_deposit ?? 0;

    const evaluation = evaluateAnonymizationEligibility({
      partnerId,
      partnerName: partner.name,
      activeWarrantyCount: activeWarranties + openClaims,
      openRepairCount: openRepairs,
      custodyDeviceCount: custodyDevices,
      outstandingDebtAmount: outstandingDebt,
      unsettledDepositAmount: unsettledDeposit,
    });

    return {
      ...evaluation,
      partnerId: partner.id,
      partnerName: partner.name,
      phone: partner.phone,
    };
  }

  /**
   * Executes comprehensive PII anonymization atomically via `db.batch()` across partners,
   * repair_tickets, warranty_claims, contact_logs, customer_access_tokens, audit_logs,
   * and idempotency_records, plus local sidecar tombstone persistence when running on Node file SQLite.
   */
  async anonymizeCustomer(partnerId: number, userId: number, reason: string): Promise<void> {
    const evaluation = await this.evaluatePartner(partnerId);
    if (!evaluation.isEligible) {
      throw new Error(
        `CANNOT_ANONYMIZE: Khách hàng chưa đủ điều kiện xóa dữ liệu cá nhân. Lý do: ${evaluation.blockReasons.join('; ')}`
      );
    }

    const partner = await this.db
      .prepare('SELECT partner_code, name, phone, address FROM partners WHERE id = ?')
      .bind(partnerId)
      .first<{ partner_code: string; name: string; phone: string | null; address: string | null }>();

    const piiTokensToScrub = new Set<string>();
    const addPhoneVariants = (raw?: string | null) => {
      const s = (raw || '').trim();
      if (!s || s.length < 6) return;
      piiTokensToScrub.add(s);
      const digits = s.replace(/\D/g, '');
      if (digits.length >= 8) {
        piiTokensToScrub.add(digits);
        if (digits.startsWith('84') && digits.length >= 11) {
          piiTokensToScrub.add(`0${digits.slice(2)}`);
          piiTokensToScrub.add(`+${digits}`);
        } else if (digits.startsWith('0') && digits.length === 10) {
          piiTokensToScrub.add(`+84${digits.slice(1)}`);
          piiTokensToScrub.add(`84${digits.slice(1)}`);
        }
      }
    };

    addPhoneVariants(partner?.phone);
    if (partner?.name && partner.name.trim().length >= 3) piiTokensToScrub.add(partner.name.trim());
    if (partner?.address && partner.address.trim().length >= 5) piiTokensToScrub.add(partner.address.trim());

    const ticketContacts = await this.db
      .prepare('SELECT contact_phone, contact_name FROM repair_tickets WHERE customer_id = ?')
      .bind(partnerId)
      .all<{ contact_phone: string | null; contact_name: string | null }>();
    for (const row of ticketContacts.results || []) {
      addPhoneVariants(row.contact_phone);
      if (row.contact_name && row.contact_name.trim().length >= 3) piiTokensToScrub.add(row.contact_name.trim());
    }

    const claimContacts = await this.db
      .prepare(
        `SELECT c.contact_phone FROM warranty_claims c
         JOIN warranty_entitlements e ON c.entitlement_id = e.id
         LEFT JOIN orders o ON e.order_id = o.id
         LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
         WHERE e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?`
      )
      .bind(partnerId, partnerId, partnerId)
      .all<{ contact_phone: string | null }>();
    for (const row of claimContacts.results || []) {
      addPhoneVariants(row.contact_phone);
    }

    const anonymized = createAnonymizedPartner(partnerId, partner!.partner_code, reason);
    const nowISO = new Date().toISOString();
    const todayVn = getVietnamTodayStr();

    // Persist local sidecar tombstone BEFORE committing DB changes if running on local file SQLite
    if (typeof (this.db as any).persistLocalTombstone === 'function') {
      (this.db as any).persistLocalTombstone({
        partner_id: partnerId,
        partner_code: partner!.partner_code,
        request_date: todayVn,
        anonymized_at: nowISO,
        anonymized_by: userId,
        reason,
      });
    }

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE partners
         SET name = ?, phone = ?, address = ?, notes = ?, is_anonymized = 1, anonymized_at = ?, updated_at = ?
         WHERE id = ?`,
        anonymized.name,
        anonymized.phone,
        anonymized.address,
        anonymized.notes,
        nowISO,
        nowISO,
        partnerId
      ),
      sqlStmt(
        this.db,
        `UPDATE repair_tickets
         SET contact_phone = NULL, contact_name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG'
         WHERE customer_id = ?`,
        partnerId
      ),
      sqlStmt(
        this.db,
        `UPDATE warranty_claims
         SET contact_phone = NULL
         WHERE entitlement_id IN (
           SELECT e.id FROM warranty_entitlements e
           LEFT JOIN orders o ON e.order_id = o.id
           LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
           WHERE e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?
         )`,
        partnerId,
        partnerId,
        partnerId
      ),
      sqlStmt(
        this.db,
        `UPDATE contact_logs
         SET notes = '[ĐÃ KHỬ NHẬN DẠNG THEO YÊU CẦU]'
         WHERE ticket_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?)
            OR partner_id = ?`,
        partnerId,
        partnerId
      ),
      sqlStmt(
        this.db,
        `UPDATE customer_access_tokens
         SET is_revoked = 1
         WHERE (scope_type = 'REPAIR' AND scope_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?))
            OR (scope_type = 'WARRANTY' AND scope_id IN (
                 SELECT e.id FROM warranty_entitlements e
                 LEFT JOIN orders o ON e.order_id = o.id
                 LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
                 WHERE e.customer_id = ? OR o.partner_id = ? OR t.customer_id = ?
               ))`,
        partnerId,
        partnerId,
        partnerId,
        partnerId
      ),
    ];

    for (const token of piiTokensToScrub) {
      statements.push(
        sqlStmt(
          this.db,
          `UPDATE audit_logs
           SET old_values = REPLACE(old_values, ?, '[ĐÃ KHỬ PII]'),
               new_values = REPLACE(new_values, ?, '[ĐÃ KHỬ PII]')
           WHERE old_values LIKE ? OR new_values LIKE ?`,
          token,
          token,
          `%${token}%`,
          `%${token}%`
        ),
        sqlStmt(this.db, 'DELETE FROM idempotency_records WHERE response_body LIKE ?', `%${token}%`)
      );
    }

    statements.push(
      sqlStmt(
        this.db,
        `INSERT INTO privacy_audit_log (
           partner_id, request_date, anonymized_by, anonymized_at, fields_anonymized, reason
         ) VALUES (?, ?, ?, ?, 'name,phone,address,notes,contact_phone,contact_logs,audit_logs,idempotency_records', ?)`,
        partnerId,
        todayVn,
        userId,
        nowISO,
        reason
      )
    );

    await this.db.batch(statements);
  }
}
