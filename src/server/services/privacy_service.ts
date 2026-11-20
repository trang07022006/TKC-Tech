import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { evaluateAnonymizationEligibility, createAnonymizedPartner } from '../../domain/privacy';
import { getVietnamTodayStr } from '../../domain/dates';

export class PrivacyService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Evaluates whether a partner/customer is eligible for personal data anonymization.
   * Checks sales warranties, repair warranties, open claims, open repairs, custody devices,
   * outstanding debts, and unsettled deposits (R07, R08, KT33, TH31).
   */
  evaluatePartner(partnerId: number) {
    const partner = this.db.prepare('SELECT id, partner_code, name, phone, is_anonymized FROM partners WHERE id = ?')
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

    // Active warranties across BOTH sales orders AND repair tickets (R08)
    const activeWarranties = this.db.prepare(`
      SELECT COUNT(*) as count 
      FROM warranty_entitlements e
      LEFT JOIN orders o ON e.order_id = o.id
      LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
      WHERE (o.partner_id = ? OR t.customer_id = ?)
        AND (
          (e.status IN ('ACTIVE', 'EXTENDED') AND e.current_end_date >= ?)
          OR e.status = 'SUSPENDED'
        )
    `).bind(partnerId, partnerId, todayStr).first<{ count: number }>()?.count ?? 0;

    // Open warranty claims also block anonymization
    const openClaims = this.db.prepare(`
      SELECT COUNT(*) as count
      FROM warranty_claims c
      JOIN warranty_entitlements e ON c.entitlement_id = e.id
      LEFT JOIN orders o ON e.order_id = o.id
      LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
      WHERE (o.partner_id = ? OR t.customer_id = ?)
        AND c.status NOT IN ('COMPLETED', 'REJECTED')
    `).bind(partnerId, partnerId).first<{ count: number }>()?.count ?? 0;

    // Open repairs
    const openRepairs = this.db.prepare(`
      SELECT COUNT(*) as count 
      FROM repair_tickets 
      WHERE customer_id = ? AND status NOT IN ('DELIVERED', 'CANCELLED_CANNOT_REPAIR')
    `).bind(partnerId).first<{ count: number }>()?.count ?? 0;

    // Custody devices
    const custodyDevices = this.db.prepare(`
      SELECT COUNT(*) as count 
      FROM devices d
      JOIN repair_tickets t ON t.device_id = d.id
      WHERE t.customer_id = ? AND d.status != 'RETURNED_TO_CUSTOMER'
    `).bind(partnerId).first<{ count: number }>()?.count ?? 0;

    // Outstanding debts
    const debtRow = this.db.prepare(`
      SELECT COALESCE(SUM(remaining_amount), 0) as total_debt 
      FROM debt_records 
      WHERE partner_id = ? AND status != 'SETTLED'
    `).bind(partnerId).first<{ total_debt: number }>();
    const outstandingDebt = debtRow?.total_debt ?? 0;

    // Unsettled deposits on orders still in DEPOSITED state (R07)
    const depositRow = this.db.prepare(`
      SELECT COALESCE(SUM(paid_amount), 0) as total_deposit
      FROM orders
      WHERE partner_id = ? AND status = 'DEPOSITED' AND paid_amount > 0
    `).bind(partnerId).first<{ total_deposit: number }>();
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
   * Executes anonymization of customer PII (TH31, NT23, KT34)
   * Invariant: Retains partner ID, partner code, transactional records (orders, payments, tickets); masks PII.
   */
  async anonymizeCustomer(partnerId: number, userId: number, reason: string): Promise<void> {
    const evaluation = this.evaluatePartner(partnerId);
    if (!evaluation.isEligible) {
      throw new Error(`CANNOT_ANONYMIZE: Khách hàng chưa đủ điều kiện xóa dữ liệu cá nhân. Lý do: ${evaluation.blockReasons.join('; ')}`);
    }

    const partner = this.db.prepare('SELECT partner_code FROM partners WHERE id = ?')
      .bind(partnerId)
      .first<{ partner_code: string }>();

    const anonymized = createAnonymizedPartner(partnerId, partner!.partner_code, reason);
    const nowISO = new Date().toISOString();

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Update partner table
      this.db.getRawDb().prepare(`
        UPDATE partners
        SET name = ?, phone = ?, address = ?, notes = ?, is_anonymized = 1, anonymized_at = ?, updated_at = ?
        WHERE id = ?
      `).run(anonymized.name, anonymized.phone, anonymized.address, anonymized.notes, nowISO, nowISO, partnerId);

      // 2. Clear copied contact info on repair tickets
      this.db.getRawDb().prepare(`
        UPDATE repair_tickets
        SET contact_phone = NULL, contact_name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG'
        WHERE customer_id = ?
      `).run(partnerId);

      // 3. Clear copied contact info on warranty claims
      this.db.getRawDb().prepare(`
        UPDATE warranty_claims
        SET contact_phone = NULL
        WHERE entitlement_id IN (
          SELECT e.id FROM warranty_entitlements e
          LEFT JOIN orders o ON e.order_id = o.id
          LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
          WHERE o.partner_id = ? OR t.customer_id = ?
        )
      `).run(partnerId, partnerId);

      // 4. Anonymize associated contact logs
      this.db.getRawDb().prepare(`
        UPDATE contact_logs
        SET notes = '[ĐÃ KHỬ NHẬN DẠNG THEO YÊU CẦU]'
        WHERE ticket_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?)
           OR partner_id = ?
      `).run(partnerId, partnerId);

      // 5. Revoke associated customer access tokens
      this.db.getRawDb().prepare(`
        UPDATE customer_access_tokens
        SET is_revoked = 1
        WHERE (scope_type = 'REPAIR' AND scope_id IN (SELECT id FROM repair_tickets WHERE customer_id = ?))
           OR (scope_type = 'WARRANTY' AND scope_id IN (
                SELECT e.id FROM warranty_entitlements e
                LEFT JOIN orders o ON e.order_id = o.id
                LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id
                WHERE o.partner_id = ? OR t.customer_id = ?
              ))
      `).run(partnerId, partnerId, partnerId);

      // 6. Record privacy audit log
      this.db.getRawDb().prepare(`
        INSERT INTO privacy_audit_log (
          partner_id, request_date, anonymized_by, anonymized_at, fields_anonymized, reason
        ) VALUES (?, date('now'), ?, ?, 'name,phone,address,notes,contact_phone,contact_logs', ?)
      `).run(partnerId, userId, nowISO, reason);

      this.db.getRawDb().exec('COMMIT');

      // 7. Persist tombstone outside running DB to survive database restores
      try {
        const tombstoneDir = path.resolve(process.cwd(), 'data');
        if (!fs.existsSync(tombstoneDir)) fs.mkdirSync(tombstoneDir, { recursive: true });
        const tombstonePath = path.join(tombstoneDir, 'privacy_tombstones.json');
        let tombstones: any[] = [];
        if (fs.existsSync(tombstonePath)) {
          tombstones = JSON.parse(fs.readFileSync(tombstonePath, 'utf-8'));
        }
        tombstones.push({
          partner_id: partnerId,
          partner_code: partner!.partner_code,
          anonymized_at: nowISO,
          anonymized_by: userId,
          reason,
        });
        fs.writeFileSync(tombstonePath, JSON.stringify(tombstones, null, 2), 'utf-8');
      } catch {
        // Non-fatal if filesystem write has permission issue
      }
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }
}

