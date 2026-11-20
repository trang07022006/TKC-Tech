import { D1DatabaseLocal } from '../db/d1_adapter';
import { generateRandomHex, hashToken } from '../auth/crypto';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class WarrantyService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Intakes a warranty claim (NT13).
   * Invariant KT15: Claim received before expiration does not lose coverage just because processing extends past expiration date.
   */
  async createClaim(params: {
    claim_code: string;
    entitlement_id: number;
    claim_date: string;
    received_date: string;
    reported_fault: string;
    contact_phone?: string;
    userId: number;
  }): Promise<{ claimId: number; claimCode: string; trackingToken: string }> {
    const entitlement = this.db.prepare(`
      SELECT id, device_id, current_end_date, status
      FROM warranty_entitlements 
      WHERE id = ?
    `).bind(params.entitlement_id).first<{
      id: number;
      device_id: number;
      current_end_date: string;
      status: string;
    }>();

    if (!entitlement) {
      throw new Error('ENTITLEMENT_NOT_FOUND: Quyền bảo hành không tồn tại');
    }

    if (entitlement.status === 'REVOKED' || entitlement.status === 'EXPIRED') {
      throw new Error('WARRANTY_EXPIRED_OR_REVOKED: Quyền bảo hành đã hết hạn hoặc bị thu hồi');
    }

    // Invariant KT21: Check claim_date against current_end_date
    if (params.claim_date > entitlement.current_end_date) {
      throw new Error(`WARRANTY_EXPIRED: Ngày yêu cầu (${params.claim_date}) vượt quá thời hạn bảo hành (${entitlement.current_end_date})`);
    }

    const rawToken = generateRandomHex(16);
    const tokenHash = await hashToken(rawToken);

    const res = this.db.getRawDb().prepare(`
      INSERT INTO warranty_claims (
        claim_code, entitlement_id, device_id, contact_phone, tracking_code_hash,
        claim_date, received_date, reported_fault, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CHECKING', ?)
    `).run(
      params.claim_code,
      entitlement.id,
      entitlement.device_id,
      params.contact_phone || null,
      tokenHash,
      params.claim_date,
      params.received_date,
      params.reported_fault,
      params.userId
    );

    const claimId = Number(res.lastInsertRowid);

    this.db.getRawDb().prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
      VALUES (?, 'CREATE_WARRANTY_CLAIM', 'warranty_claims', ?, ?)
    `).run(params.userId, String(claimId), JSON.stringify({ claim_code: params.claim_code, contact_phone: params.contact_phone || null }));

    return { claimId, claimCode: params.claim_code, trackingToken: rawToken };
  }

  /**
   * Updates warranty claim notes/status with immutable audit log (F11).
   */
  async updateClaim(params: {
    claimId: number;
    notes?: string;
    verifiedFault?: string;
    status?: 'CHECKING' | 'PROCESSING' | 'WAITING_CUSTOMER' | 'COMPLETED' | 'REJECTED';
    userId: number;
  }): Promise<void> {
    const existing = this.db.prepare('SELECT id, status, notes, verified_fault FROM warranty_claims WHERE id = ?')
      .bind(params.claimId)
      .first<{ id: number; status: string; notes: string | null; verified_fault: string | null }>();

    if (!existing) {
      throw new Error('CLAIM_NOT_FOUND: Không tìm thấy phiếu bảo hành');
    }

    const allowedStatuses = ['CHECKING', 'PROCESSING', 'WAITING_CUSTOMER', 'COMPLETED', 'REJECTED'];
    if (params.status && !allowedStatuses.includes(params.status)) {
      throw new Error('INVALID_CLAIM_STATUS: Trạng thái phiếu bảo hành không hợp lệ');
    }

    const nextStatus = params.status ?? existing.status;
    const nextNotes = params.notes !== undefined ? params.notes : existing.notes;
    const nextVerifiedFault = params.verifiedFault !== undefined ? params.verifiedFault : existing.verified_fault;

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE warranty_claims
        SET status = ?, notes = ?, verified_fault = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextStatus, nextNotes, nextVerifiedFault, params.claimId);

      this.db.getRawDb().prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values)
        VALUES (?, 'UPDATE_WARRANTY_CLAIM', 'warranty_claims', ?, ?, ?)
      `).run(
        params.userId,
        String(params.claimId),
        JSON.stringify({ status: existing.status, notes: existing.notes, verified_fault: existing.verified_fault }),
        JSON.stringify({ status: nextStatus, notes: nextNotes, verified_fault: nextVerifiedFault })
      );

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Resolves warranty by replacing a spare part (NT13, KT22).
   * Invariant 14: Revenue = 0, but cost is recorded in warranty expenses!
   */
  async resolveWithPartReplacement(params: {
    claimId: number;
    itemId: number;
    quantity: number;
    unitCost: number;
    userId: number;
    date: string;
    notes?: string;
  }): Promise<void> {
    assertPeriodUnlocked(this.db, params.date);

    const claim = this.db.prepare('SELECT id, entitlement_id, device_id FROM warranty_claims WHERE id = ?')
      .bind(params.claimId)
      .first<{ id: number; entitlement_id: number; device_id: number }>();

    if (!claim) throw new Error('CLAIM_NOT_FOUND');

    // Prevent negative stock (INSUFFICIENT_STOCK)
    const stockRow = this.db.prepare('SELECT COALESCE(SUM(change_qty), 0) as current_qty FROM inventory_ledger WHERE item_id = ?')
      .bind(params.itemId)
      .first<{ current_qty: number }>();
    const currentStock = stockRow?.current_qty || 0;
    if (currentStock < params.quantity) {
      throw new Error(`INSUFFICIENT_STOCK: Không đủ số lượng linh kiện trong kho để thay thế bảo hành (Tồn: ${currentStock}, Cần xuất: ${params.quantity})`);
    }

    const totalCost = params.quantity * params.unitCost;

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Record out-warranty inventory voucher
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'OUT_WARRANTY', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Xuất linh kiện bảo hành miễn phí')
      `).run(`PXK-BH-${params.claimId}-${generateRandomHex(4)}`, params.date, params.userId, params.userId);

      const voucherId = Number(vRes.lastInsertRowid);

      // Ledger: change_cost_amount is negative, revenue is 0
      this.db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (
          voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty
        ) VALUES (?, ?, ?, 'MAIN_STORE', ?, ?, 0)
      `).run(voucherId, params.date, params.itemId, -params.quantity, -totalCost);

      // 2. Update claim status to COMPLETED
      this.db.getRawDb().prepare(`
        UPDATE warranty_claims
        SET resolution_type = 'REPLACE_PART', resolution_cost = ?, status = 'COMPLETED', closed_date = ?, notes = COALESCE(?, notes), updated_at = datetime('now')
        WHERE id = ?
      `).run(totalCost, params.date, params.notes ?? null, params.claimId);

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Resolves warranty by swapping with a replacement device (TH20, KT22, NT14).
   * Invariant: Replacement phone is issued; faulty phone retrieved into inspection;
   * entitlement transferred to new phone; NO fake sales revenue created.
   */
  async resolveWithDeviceReplacement(params: {
    claimId: number;
    newDeviceId: number;
    userId: number;
    date: string;
  }): Promise<{ newEntitlementCode: string }> {
    assertPeriodUnlocked(this.db, params.date);

    const claim = this.db.prepare('SELECT id, entitlement_id, device_id FROM warranty_claims WHERE id = ?')
      .bind(params.claimId)
      .first<{ id: number; entitlement_id: number; device_id: number }>();

    if (!claim) throw new Error('CLAIM_NOT_FOUND');

    const oldEntitlement = this.db.prepare('SELECT * FROM warranty_entitlements WHERE id = ?')
      .bind(claim.entitlement_id)
      .first<{ id: number; current_end_date: string; component_name: string }>();

    if (!oldEntitlement) throw new Error('OLD_ENTITLEMENT_NOT_FOUND');

    const newDev = this.db.prepare('SELECT id, status, unit_cost FROM devices WHERE id = ?')
      .bind(params.newDeviceId)
      .first<{ id: number; status: string; unit_cost: number }>();

    if (!newDev || newDev.status !== 'IN_STOCK') {
      throw new Error('REPLACEMENT_DEVICE_NOT_AVAILABLE');
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Mark replacement device as SOLD/RETURNED_CUSTOMER
      this.db.getRawDb().prepare("UPDATE devices SET status = 'SOLD', current_location = 'RETURNED_CUSTOMER' WHERE id = ?")
        .run(params.newDeviceId);

      // Issue replacement device from inventory (OUT_WARRANTY)
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'OUT_WARRANTY', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Xuất đổi máy bảo hành')
      `).run(`PXK-DOI-BH-${params.claimId}-${generateRandomHex(4)}`, params.date, params.userId, params.userId);

      const voucherId = Number(vRes.lastInsertRowid);

      this.db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (
          voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty
        ) VALUES (?, ?, ?, 'MAIN_STORE', -1, ?, 0)
      `).run(voucherId, params.date, params.newDeviceId, -newDev.unit_cost);

      // 2. Retrieve old faulty phone into inspection
      this.db.getRawDb().prepare(`
        UPDATE devices 
        SET status = 'WARRANTY_HOLD', appearance_grade = 'FAULTY', current_location = 'MAIN_STORE', ownership = 'STORE'
        WHERE id = ?
      `).run(claim.device_id);

      // 3. Mark old entitlement as REPLACED
      this.db.getRawDb().prepare("UPDATE warranty_entitlements SET status = 'REPLACED', updated_at = datetime('now') WHERE id = ?")
        .run(oldEntitlement.id);

      // 4. Create new entitlement for replacement device inheriting remaining warranty period
      const newEntitlementCode = `BH-DOI-${generateRandomHex(4).toUpperCase()}`;
      const rawToken = generateRandomHex(16);
      const tokenHash = await hashToken(rawToken);

      const newEntRes = this.db.getRawDb().prepare(`
        INSERT INTO warranty_entitlements (
          entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
        ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
      `).run(
        newEntitlementCode,
        params.newDeviceId,
        oldEntitlement.component_name,
        params.date,
        oldEntitlement.current_end_date,
        oldEntitlement.current_end_date,
        tokenHash
      );

      const newEntId = Number(newEntRes.lastInsertRowid);

      this.db.getRawDb().prepare(`
        INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
        VALUES (?, ?, 'WARRANTY', ?, ?)
      `).run(tokenHash, newEntitlementCode.substring(0, 8), newEntId, `${oldEntitlement.current_end_date}T23:59:59+07:00`);

      // 5. Close claim
      this.db.getRawDb().prepare(`
        UPDATE warranty_claims
        SET resolution_type = 'REPLACE_DEVICE', resolution_cost = ?, status = 'COMPLETED', closed_date = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(newDev.unit_cost, params.date, params.claimId);

      this.db.getRawDb().exec('COMMIT');
      return { newEntitlementCode };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Supplier reimbursement handling (TH05, KT24).
   * Invariant KT24: Requested reimbursement is NOT recognized as income until approved;
   * recording receipt does not double-count profit.
   */
  async updateSupplierReimbursement(params: {
    claimId: number;
    status: 'REQUESTED' | 'APPROVED' | 'RECEIVED';
    amount: number;
    accountId?: number;
    userId: number;
  }): Promise<void> {
    const claim = this.db.prepare('SELECT id, resolution_cost FROM warranty_claims WHERE id = ?')
      .bind(params.claimId)
      .first<{ id: number; resolution_cost: number }>();

    if (!claim) throw new Error('CLAIM_NOT_FOUND');

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE warranty_claims
        SET supplier_reimbursement_status = ?, supplier_reimbursement_amount = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(params.status, params.amount, params.claimId);

      // Only when RECEIVED, record cash inflow
      if (params.status === 'RECEIVED' && params.accountId) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_CAPITAL', ?, 'SUPPLIER_REIMBURSEMENT', ?, ?, 'IN', date('now'), 'RECONCILED', ?)
        `).run(`TX-REIMB-${params.claimId}`, params.accountId, params.claimId, params.amount, params.userId);

        this.db.getRawDb().prepare(`
          UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?
        `).run(params.amount, params.accountId);
      }

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Counts recurring claims on a device (KT23)
   */
  countDeviceClaims(deviceId: number): number {
    const row = this.db.prepare('SELECT COUNT(*) as count FROM warranty_claims WHERE device_id = ?')
      .bind(deviceId)
      .first<{ count: number }>();
    return row?.count ?? 0;
  }

  /**
   * Generates manual contact message template (KT32, NT17)
   */
  generateContactTemplate(type: 'INTAKE' | 'QUOTE' | 'READY' | 'REMINDER', data: {
    customerName: string;
    ticketCode: string;
    trackingUrl: string;
    operatingHours?: string;
    promiseDate?: string;
  }): string {
    const hours = data.operatingHours || '8h30 - 20h00 hằng ngày';

    switch (type) {
      case 'INTAKE':
        return `TKC Tech đã tiếp nhận máy của Quý khách [${data.customerName}] theo phiếu tiếp nhận [${data.ticketCode}]. Quý khách có thể theo dõi tiến độ xử lý tại: ${data.trackingUrl}. Xin cảm ơn Quý khách!`;
      case 'QUOTE':
        return `TKC Tech gửi báo giá phiếu [${data.ticketCode}]. Anh/chị [${data.customerName}] vui lòng xem và xác nhận trước khi cửa hàng thực hiện: ${data.trackingUrl}. Dự kiến trả máy: [${data.promiseDate || 'Sớm nhất'}].`;
      case 'READY':
        return `TKC Tech thông báo phiếu sửa [${data.ticketCode}] đã hoàn tất. Anh/chị có thể nhận máy trong [${hours}]. Tra cứu: ${data.trackingUrl}. Cảm ơn anh/chị.`;
      case 'REMINDER':
        return `TKC Tech kính nhắc anh/chị [${data.customerName}] phiếu [${data.ticketCode}] đã sẵn sàng nhận máy tại cửa hàng. Thời gian làm việc: [${hours}]. Tra cứu: ${data.trackingUrl}.`;
      default:
        return '';
    }
  }

  /**
   * Records manual contact log (KT32)
   */
  recordContactLog(params: {
    partnerId: number;
    ticketId?: number;
    channel: 'ZALO' | 'PHONE' | 'DIRECT';
    contactType: 'INTAKE' | 'QUOTE' | 'READY' | 'REMINDER';
    contactResult: 'CONNECTED' | 'UNREACHABLE' | 'DECLINED';
    userId: number;
    notes?: string;
  }): void {
    this.db.getRawDb().prepare(`
      INSERT INTO contact_logs (
        partner_id, ticket_id, channel, contact_type, contact_result, contacted_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.partnerId,
      params.ticketId || null,
      params.channel,
      params.contactType,
      params.contactResult,
      params.userId,
      params.notes || null
    );
  }
}

