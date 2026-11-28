import {
  type AppDatabase,
  type AppPreparedStatement,
  getResultLastRowId,
  sqlStmt,
} from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { generateRandomHex, hashToken } from '../auth/crypto';
import { assertPeriodUnlocked } from '../utils/period_guard';
import { getVietnamTodayStr } from '../../domain/dates';

export class WarrantyService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
  }

  async createClaim(params: {
    claim_code: string;
    entitlement_id: number;
    claim_date: string;
    received_date: string;
    reported_fault: string;
    contact_phone?: string;
    userId: number;
  }): Promise<{ claimId: number; claimCode: string; trackingToken: string }> {
    const entitlement = await this.db
      .prepare('SELECT id, device_id, current_end_date, status FROM warranty_entitlements WHERE id = ?')
      .bind(params.entitlement_id)
      .first<{ id: number; device_id: number; current_end_date: string; status: string }>();

    if (!entitlement) {
      throw new Error('ENTITLEMENT_NOT_FOUND: Quyền bảo hành không tồn tại');
    }
    if (['REVOKED', 'EXPIRED', 'REPLACED'].includes(entitlement.status)) {
      throw new Error('WARRANTY_EXPIRED_OR_REVOKED: Quyền bảo hành đã hết hạn, đã đổi máy hoặc bị thu hồi');
    }
    if (params.claim_date > entitlement.current_end_date) {
      throw new Error(
        `WARRANTY_EXPIRED: Ngày yêu cầu (${params.claim_date}) vượt quá thời hạn bảo hành (${entitlement.current_end_date})`
      );
    }

    const rawToken = generateRandomHex(16);
    const tokenHash = await hashToken(rawToken);

    const results = await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO warranty_claims (
           claim_code, entitlement_id, device_id, contact_phone, tracking_code_hash,
           claim_date, received_date, reported_fault, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CHECKING', ?)`,
        params.claim_code,
        entitlement.id,
        entitlement.device_id,
        params.contact_phone || null,
        tokenHash,
        params.claim_date,
        params.received_date,
        params.reported_fault,
        params.userId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'CREATE_WARRANTY_CLAIM', 'warranty_claims', (SELECT CAST(id AS TEXT) FROM warranty_claims WHERE claim_code = ?), ?)`,
        params.userId,
        params.claim_code,
        JSON.stringify({
          claim_code: params.claim_code,
          entitlement_id: entitlement.id,
          has_contact_phone: Boolean(params.contact_phone),
        })
      ),
    ]);

    return {
      claimId: getResultLastRowId(results[0]),
      claimCode: params.claim_code,
      trackingToken: rawToken,
    };
  }

  async updateClaim(params: {
    claimId: number;
    notes?: string;
    verifiedFault?: string;
    status?: 'CHECKING' | 'PROCESSING' | 'WAITING_CUSTOMER' | 'COMPLETED' | 'REJECTED';
    userId: number;
  }): Promise<void> {
    const existing = await this.db
      .prepare('SELECT id, status, notes, verified_fault FROM warranty_claims WHERE id = ?')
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

    await this.db.batch([
      sqlStmt(
        this.db,
        `UPDATE warranty_claims
         SET status = ?, notes = ?, verified_fault = ?, updated_at = datetime('now')
         WHERE id = ?`,
        nextStatus,
        nextNotes,
        nextVerifiedFault,
        params.claimId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values)
         VALUES (?, 'UPDATE_WARRANTY_CLAIM', 'warranty_claims', ?, ?, ?)`,
        params.userId,
        String(params.claimId),
        JSON.stringify({ status: existing.status }),
        JSON.stringify({ status: nextStatus })
      ),
    ]);
  }

  async resolveWithPartReplacement(params: {
    claimId: number;
    itemId: number;
    quantity: number;
    unitCost: number;
    userId: number;
    date: string;
    notes?: string;
  }): Promise<void> {
    await assertPeriodUnlocked(this.db, params.date);

    if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
      throw new Error('INVALID_QUANTITY: Số lượng linh kiện xuất bảo hành phải là số nguyên dương (> 0)');
    }
    if (!Number.isFinite(params.unitCost) || params.unitCost < 0) {
      throw new Error('INVALID_UNIT_COST: Đơn giá vốn linh kiện không được âm');
    }

    const [claim, stockRow] = await Promise.all([
      this.db
        .prepare('SELECT id, entitlement_id, device_id, status FROM warranty_claims WHERE id = ?')
        .bind(params.claimId)
        .first<{ id: number; entitlement_id: number; device_id: number; status: string }>(),
      this.db
        .prepare(
          `SELECT COALESCE(SUM(change_qty), 0) as current_qty,
                  COALESCE(SUM(change_cost_amount), 0) as current_cost
           FROM inventory_ledger WHERE item_id = ?`
        )
        .bind(params.itemId)
        .first<{ current_qty: number; current_cost: number }>(),
    ]);

    if (!claim) throw new Error('CLAIM_NOT_FOUND');
    if (claim.status === 'COMPLETED' || claim.status === 'REJECTED') {
      throw new Error(`CLAIM_ALREADY_CLOSED: Phiếu bảo hành #${params.claimId} đã hoàn tất hoặc bị từ chối`);
    }

    const currentStock = stockRow?.current_qty || 0;
    if (currentStock < params.quantity) {
      throw new Error(
        `INSUFFICIENT_STOCK: Không đủ số lượng linh kiện trong kho để thay thế bảo hành (Tồn: ${currentStock}, Cần xuất: ${params.quantity})`
      );
    }

    const movingAvgCost =
      currentStock > 0 ? Math.max(0, Math.round((stockRow?.current_cost || 0) / currentStock)) : 0;
    const effectiveUnitCost = params.unitCost > 0 ? params.unitCost : movingAvgCost;
    const totalCost = params.quantity * effectiveUnitCost;
    const resultingQty = currentStock - params.quantity;
    const voucherCode = `PXK-BH-${params.claimId}-${generateRandomHex(4)}`;

    await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'OUT_WARRANTY', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Xuất linh kiện bảo hành miễn phí')`,
        voucherCode,
        params.date,
        params.userId,
        params.userId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_ledger (
           voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty
         ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', ?, ?, ?)`,
        voucherCode,
        params.date,
        params.itemId,
        -params.quantity,
        -totalCost,
        resultingQty
      ),
      sqlStmt(
        this.db,
        `UPDATE warranty_claims
         SET resolution_type = 'REPLACE_PART',
             resolution_cost = ?,
             status = 'COMPLETED',
             closed_date = ?,
             notes = COALESCE(?, notes),
             updated_at = datetime('now')
         WHERE id = ?`,
        totalCost,
        params.date,
        params.notes ?? null,
        params.claimId
      ),
    ]);
  }

  /**
   * Resolves warranty by swapping with a replacement device atomically via `db.batch()` with `lock_token` OCC.
   */
  async resolveWithDeviceReplacement(params: {
    claimId: number;
    newDeviceId: number;
    userId: number;
    date: string;
    notes?: string;
  }): Promise<{ newEntitlementCode: string; trackingToken: string }> {
    ensureRuntimeSchema(this.db);
    await assertPeriodUnlocked(this.db, params.date);

    const claim = await this.db
      .prepare('SELECT id, entitlement_id, device_id, status FROM warranty_claims WHERE id = ?')
      .bind(params.claimId)
      .first<{ id: number; entitlement_id: number; device_id: number; status: string }>();

    if (!claim) throw new Error('CLAIM_NOT_FOUND');
    if (claim.status === 'COMPLETED' || claim.status === 'REJECTED') {
      throw new Error(`CLAIM_ALREADY_CLOSED: Phiếu bảo hành #${params.claimId} đã đóng (${claim.status})`);
    }
    if (params.newDeviceId === claim.device_id) {
      throw new Error('INVALID_REPLACEMENT_DEVICE: Thiết bị đổi mới phải khác thiết bị đang lỗi');
    }

    const [oldEntitlement, newDev] = await Promise.all([
      this.db
        .prepare(
          `SELECT id, customer_id, order_id, repair_ticket_id, policy_id, current_end_date, component_name, status
           FROM warranty_entitlements WHERE id = ?`
        )
        .bind(claim.entitlement_id)
        .first<{
          id: number;
          customer_id: number | null;
          order_id: number | null;
          repair_ticket_id: number | null;
          policy_id: number | null;
          current_end_date: string;
          component_name: string;
          status: string;
        }>(),
      this.db
        .prepare('SELECT id, status, current_location, unit_cost, version FROM devices WHERE id = ?')
        .bind(params.newDeviceId)
        .first<{ id: number; status: string; current_location: string; unit_cost: number; version: number }>(),
    ]);

    if (!oldEntitlement) throw new Error('OLD_ENTITLEMENT_NOT_FOUND');
    if (oldEntitlement.status === 'REPLACED' || oldEntitlement.status === 'REVOKED') {
      throw new Error('OLD_ENTITLEMENT_ALREADY_CLOSED: Quyền bảo hành gốc đã được đổi máy hoặc thu hồi');
    }
    if (!newDev || newDev.status !== 'IN_STOCK') {
      throw new Error('REPLACEMENT_DEVICE_NOT_AVAILABLE');
    }

    let customerId = oldEntitlement.customer_id;
    if (!customerId && oldEntitlement.order_id) {
      customerId =
        (
          await this.db
            .prepare('SELECT partner_id FROM orders WHERE id = ?')
            .bind(oldEntitlement.order_id)
            .first<{ partner_id: number }>()
        )?.partner_id ?? null;
    }
    if (!customerId && oldEntitlement.repair_ticket_id) {
      customerId =
        (
          await this.db
            .prepare('SELECT customer_id FROM repair_tickets WHERE id = ?')
            .bind(oldEntitlement.repair_ticket_id)
            .first<{ customer_id: number }>()
        )?.customer_id ?? null;
    }

    const newEntitlementCode = `BH-DOI-${generateRandomHex(4).toUpperCase()}`;
    const rawToken = generateRandomHex(16);
    const tokenHash = await hashToken(rawToken);
    const claimToken = `SWAP:${params.claimId}:${generateRandomHex(4)}`;
    const voucherCode = `PXK-DOI-BH-${params.claimId}-${generateRandomHex(4)}`;

    try {
      await this.db.batch([
        sqlStmt(
          this.db,
          `UPDATE devices
           SET status = 'SOLD', current_location = 'RETURNED_CUSTOMER', version = version + 1, lock_token = ?, updated_at = datetime('now')
           WHERE id = ? AND version = ? AND status = 'IN_STOCK'`,
          claimToken,
          params.newDeviceId,
          newDev.version
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_vouchers (
             voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
           ) VALUES (
             CASE WHEN EXISTS (SELECT 1 FROM devices WHERE id = ? AND lock_token = ?) THEN ? ELSE NULL END,
             'OUT_WARRANTY', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất đổi máy bảo hành'
           )`,
          params.newDeviceId,
          claimToken,
          voucherCode,
          params.date,
          customerId,
          params.userId,
          params.userId
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (
             voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty
           ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, ?, -1, ?, 0)`,
          voucherCode,
          params.date,
          params.newDeviceId,
          newDev.current_location || 'MAIN_STORE',
          -newDev.unit_cost
        ),
        sqlStmt(
          this.db,
          `UPDATE devices
           SET status = 'WARRANTY_HOLD', appearance_grade = 'FAULTY', current_location = 'MAIN_STORE', ownership = 'STORE', updated_at = datetime('now')
           WHERE id = ?`,
          claim.device_id
        ),
        sqlStmt(
          this.db,
          "UPDATE warranty_entitlements SET status = 'REPLACED', updated_at = datetime('now') WHERE id = ?",
          oldEntitlement.id
        ),
        sqlStmt(
          this.db,
          "UPDATE customer_access_tokens SET is_revoked = 1 WHERE scope_type = 'WARRANTY' AND scope_id = ?",
          oldEntitlement.id
        ),
        sqlStmt(
          this.db,
          `INSERT INTO warranty_entitlements (
             entitlement_code, customer_id, order_id, repair_ticket_id, policy_id, source_entitlement_id,
             device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
          newEntitlementCode,
          customerId,
          oldEntitlement.order_id,
          oldEntitlement.repair_ticket_id,
          oldEntitlement.policy_id,
          oldEntitlement.id,
          params.newDeviceId,
          oldEntitlement.component_name,
          params.date,
          oldEntitlement.current_end_date,
          oldEntitlement.current_end_date,
          tokenHash
        ),
        sqlStmt(
          this.db,
          `INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
           VALUES (?, ?, 'WARRANTY', (SELECT id FROM warranty_entitlements WHERE entitlement_code = ?), ?)`,
          tokenHash,
          newEntitlementCode.substring(0, 8),
          newEntitlementCode,
          `${oldEntitlement.current_end_date}T23:59:59+07:00`
        ),
        sqlStmt(
          this.db,
          `UPDATE warranty_claims
           SET resolution_type = 'REPLACE_DEVICE',
               resolution_cost = ?,
               status = 'COMPLETED',
               closed_date = ?,
               notes = COALESCE(?, notes),
               updated_at = datetime('now')
           WHERE id = ?`,
          newDev.unit_cost,
          params.date,
          params.notes ?? null,
          params.claimId
        ),
      ]);
      return { newEntitlementCode, trackingToken: rawToken };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/NOT NULL constraint failed:\s*inventory_vouchers\.voucher_code/i.test(msg)) {
        throw new Error('REPLACEMENT_DEVICE_NOT_AVAILABLE');
      }
      throw err;
    }
  }

  async updateSupplierReimbursement(params: {
    claimId: number;
    status: 'REQUESTED' | 'APPROVED' | 'RECEIVED';
    amount: number;
    accountId?: number;
    date?: string;
    userId: number;
  }): Promise<void> {
    const txDate = params.date || getVietnamTodayStr();
    await assertPeriodUnlocked(this.db, txDate);

    if (!Number.isFinite(params.amount) || params.amount < 0) {
      throw new Error('INVALID_AMOUNT: Số tiền bồi hoàn nhà cung cấp không hợp lệ');
    }
    if (params.status === 'RECEIVED' && params.amount <= 0) {
      throw new Error('INVALID_AMOUNT: Số tiền bồi hoàn thực nhận phải lớn hơn 0');
    }

    const claim = await this.db
      .prepare('SELECT id, resolution_cost, supplier_reimbursement_status FROM warranty_claims WHERE id = ?')
      .bind(params.claimId)
      .first<{ id: number; resolution_cost: number; supplier_reimbursement_status: string }>();

    if (!claim) throw new Error('CLAIM_NOT_FOUND');
    if (claim.supplier_reimbursement_status === 'RECEIVED' && params.status === 'RECEIVED') {
      throw new Error('REIMBURSEMENT_ALREADY_RECEIVED: Khoản bồi hoàn của phiếu này đã được thu tiền trước đó');
    }

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE warranty_claims
         SET supplier_reimbursement_status = ?, supplier_reimbursement_amount = ?, updated_at = datetime('now')
         WHERE id = ?`,
        params.status,
        params.amount,
        params.claimId
      ),
    ];

    if (params.status === 'RECEIVED' && params.accountId) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_CAPITAL', ?, 'SUPPLIER_REIMBURSEMENT', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-REIMB-${params.claimId}`,
          params.accountId,
          params.claimId,
          params.amount,
          txDate,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          params.amount,
          params.accountId
        )
      );
    }

    await this.db.batch(statements);
  }

  async countDeviceClaims(deviceId: number): Promise<number> {
    const row = await this.db
      .prepare('SELECT COUNT(*) as count FROM warranty_claims WHERE device_id = ?')
      .bind(deviceId)
      .first<{ count: number }>();
    return row?.count ?? 0;
  }

  generateContactTemplate(
    type: 'INTAKE' | 'QUOTE' | 'READY' | 'REMINDER',
    data: {
      customerName: string;
      ticketCode: string;
      trackingUrl: string;
      operatingHours?: string;
      promiseDate?: string;
    }
  ): string {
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

  async recordContactLog(params: {
    partnerId: number;
    ticketId?: number;
    channel: 'ZALO' | 'PHONE' | 'DIRECT';
    contactType: 'INTAKE' | 'QUOTE' | 'READY' | 'REMINDER';
    contactResult: 'CONNECTED' | 'UNREACHABLE' | 'DECLINED';
    userId: number;
    notes?: string;
  }): Promise<void> {
    await sqlStmt(
      this.db,
      `INSERT INTO contact_logs (
         partner_id, ticket_id, channel, contact_type, contact_result, contacted_by, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params.partnerId,
      params.ticketId || null,
      params.channel,
      params.contactType,
      params.contactResult,
      params.userId,
      params.notes || null
    ).run();
  }
}
