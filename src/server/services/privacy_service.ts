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

      // 2. Record privacy audit log
      this.db.getRawDb().prepare(`
        INSERT INTO privacy_audit_log (
          partner_id, request_date, anonymized_by, anonymized_at, fields_anonymized, reason
        ) VALUES (?, date('now'), ?, ?, 'name,phone,address,notes', ?)
      `).run(partnerId, userId, nowISO, reason);

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }
}

