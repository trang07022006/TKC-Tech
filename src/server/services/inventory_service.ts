import { D1DatabaseLocal } from '../db/d1_adapter';
import { Device, AppearanceGrade, Ownership, DeviceLocation, DeviceStatus } from '../../domain/types';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class InventoryService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Validates cross-slot IMEI uniqueness across both imei1 and imei2 (TH02, R14).
   */
  private assertImeiUnique(imei1?: string | null, imei2?: string | null): void {
    const clean1 = imei1?.trim() || null;
    const clean2 = imei2?.trim() || null;

    if (clean1 && clean2 && clean1 === clean2) {
      throw new Error(`DUPLICATE_IMEI: IMEI 1 và IMEI 2 của cùng một thiết bị không được trùng nhau (${clean1})`);
    }

    for (const imei of [clean1, clean2]) {
      if (!imei) continue;
      const existingImei = this.db.prepare('SELECT id, device_code FROM devices WHERE imei1 = ? OR imei2 = ?')
        .bind(imei, imei)
        .first<{ id: number; device_code: string }>();

      if (existingImei) {
        throw new Error(`DUPLICATE_IMEI: IMEI ${imei} đã được gán cho thiết bị ${existingImei.device_code}`);
      }
    }
  }

  /**
   * Registers a phone device with immutable internal code
   */
  async createDevice(params: {
    device_code: string;
    brand: string;
    model_name: string;
    imei1?: string | null;
    imei2?: string | null;
    serial?: string | null;
    color?: string | null;
    capacity?: string | null;
    appearance_grade?: AppearanceGrade;
    ownership?: Ownership;
    current_location?: DeviceLocation;
    status?: DeviceStatus;
    unit_cost?: number;
    notes?: string | null;
  }): Promise<Device> {
    const appearanceGrade = params.appearance_grade || '99%';
    const ownership = params.ownership || 'STORE';
    const currentLocation = params.current_location || 'MAIN_STORE';
    const status = params.status || 'IN_STOCK';
    const unitCost = params.unit_cost || 0;

    // Check duplicate device_code
    const existing = this.db.prepare('SELECT id FROM devices WHERE device_code = ?')
      .bind(params.device_code)
      .first<{ id: number }>();

    if (existing) {
      throw new Error(`DUPLICATE_DEVICE_CODE: Mã thiết bị ${params.device_code} đã tồn tại`);
    }

    // Cross-slot IMEI uniqueness across imei1 and imei2 (R14)
    this.assertImeiUnique(params.imei1, params.imei2);

    const res = this.db.getRawDb().prepare(`
      INSERT INTO devices (
        device_code, brand, model_name, imei1, imei2, serial, color, capacity,
        appearance_grade, ownership, current_location, status, unit_cost
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.device_code,
      params.brand,
      params.model_name,
      params.imei1 || null,
      params.imei2 || null,
      params.serial || null,
      params.color || null,
      params.capacity || null,
      appearanceGrade,
      ownership,
      currentLocation,
      status,
      unitCost
    );

    const deviceId = Number(res.lastInsertRowid);
    return this.db.prepare('SELECT * FROM devices WHERE id = ?').bind(deviceId).first<Device>()!;
  }

  /**
   * Imports opening balance (KT03, NT02).
   * Invariant KT03: Re-importing same batch detects duplicates; does not double stock/debt; does not create revenue.
   */
  async recordOpeningBalance(params: {
    voucher_code: string;
    voucher_date: string;
    userId: number;
    devices?: Array<{
      device_code: string;
      brand: string;
      model_name: string;
      imei1?: string;
      unit_cost: number;
      location?: DeviceLocation;
    }>;
    parts?: Array<{
      item_id: number;
      quantity: number;
      unit_cost: number;
      location?: string;
    }>;
    partnerDebts?: Array<{
      partner_id: number;
      debt_type: 'RECEIVABLE' | 'PAYABLE';
      amount: number;
    }>;
  }): Promise<{ voucherId: number; message: string }> {
    assertPeriodUnlocked(this.db, params.voucher_date);
    // 1. Check duplicate voucher_code
    const existingVoucher = this.db.prepare('SELECT id FROM inventory_vouchers WHERE voucher_code = ?')
      .bind(params.voucher_code)
      .first<{ id: number }>();

    if (existingVoucher) {
      throw new Error(`DUPLICATE_OPENING_BATCH: Phiếu mở sổ ${params.voucher_code} đã tồn tại. Không thể nhập lại để tránh cộng dồn hai lần.`);
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // Create confirmed opening voucher
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'IN_OPENING', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Nhập số dư mở sổ đầu kỳ')
      `).run(params.voucher_code, params.voucher_date, params.userId, params.userId);

      const voucherId = Number(vRes.lastInsertRowid);

      // Import opening devices
      if (params.devices && params.devices.length > 0) {
        for (const dev of params.devices) {
          // Check duplicate device code and IMEI
          const exDev = this.db.prepare('SELECT id FROM devices WHERE device_code = ?').bind(dev.device_code).first();
          if (exDev) {
            throw new Error(`DUPLICATE_DEVICE_IN_OPENING: Mã máy ${dev.device_code} đã tồn tại trong hệ thống.`);
          }
          this.assertImeiUnique(dev.imei1, (dev as any).imei2);

          const devRes = this.db.getRawDb().prepare(`
            INSERT INTO devices (device_code, brand, model_name, imei1, unit_cost, ownership, current_location, status)
            VALUES (?, ?, ?, ?, ?, 'STORE', ?, 'IN_STOCK')
          `).run(dev.device_code, dev.brand, dev.model_name, dev.imei1 || null, dev.unit_cost, dev.location || 'MAIN_STORE');

          const devId = Number(devRes.lastInsertRowid);

          // Record ledger
          this.db.getRawDb().prepare(`
            INSERT INTO inventory_ledger (
              voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
            ) VALUES (?, ?, ?, ?, 1, ?, 1, 'STORE')
          `).run(voucherId, params.voucher_date, devId, dev.location || 'MAIN_STORE', dev.unit_cost);
        }
      }

      // Import opening parts
      if (params.parts && params.parts.length > 0) {
        for (const p of params.parts) {
          const loc = p.location || 'MAIN_STORE';
          const totalCost = p.quantity * p.unit_cost;

          // Record ledger
          this.db.getRawDb().prepare(`
            INSERT INTO inventory_ledger (
              voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'STORE')
          `).run(voucherId, params.voucher_date, p.item_id, loc, p.quantity, totalCost, p.quantity);
        }
      }

      // Import opening partner debts
      if (params.partnerDebts && params.partnerDebts.length > 0) {
        for (const d of params.partnerDebts) {
          this.db.getRawDb().prepare(`
            INSERT INTO debt_records (
              partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
            ) VALUES (?, ?, ?, 'OPENING_BALANCE', ?, ?, 0, ?, 'OPEN')
          `).run(d.partner_id, params.voucher_date, d.debt_type, voucherId, d.amount, d.amount);
        }
      }

      this.db.getRawDb().exec('COMMIT');
      return { voucherId, message: 'Nhập số dư mở sổ đầu kỳ thành công' };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Purchases goods from supplier with allocated freight costs (KT04, NT03).
   */
  async recordPurchaseReceipt(params: {
    voucher_code: string;
    voucher_date: string;
    supplier_id: number;
    userId: number;
    freight_cost?: number;
    paid_amount?: number;
    payment_account_id?: number;
    devices?: Array<{
      device_code: string;
      brand: string;
      model_name: string;
      imei1?: string;
      imei2?: string;
      purchase_price: number;
      appearance_grade?: AppearanceGrade;
    }>;
    parts?: Array<{
      item_id: number;
      quantity: number;
      unit_price: number;
    }>;
  }): Promise<{ voucherId: number }> {
    assertPeriodUnlocked(this.db, params.voucher_date);

    const hasDevices = Array.isArray(params.devices) && params.devices.length > 0;
    const hasParts = Array.isArray(params.parts) && params.parts.length > 0;
    if (!hasDevices && !hasParts) {
      throw new Error('EMPTY_PURCHASE_RECEIPT: Phiếu nhập kho phải có ít nhất 1 thiết bị hoặc linh kiện');
    }

    const freightCost = params.freight_cost || 0;
    const deviceCount = params.devices?.length || 0;
    const allocatedFreightPerDevice = deviceCount > 0 ? Math.round(freightCost / deviceCount) : 0;

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'IN_PURCHASE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Nhập hàng từ nhà cung cấp')
      `).run(params.voucher_code, params.voucher_date, params.supplier_id, params.userId, params.userId);

      const voucherId = Number(vRes.lastInsertRowid);
      let totalPurchaseAmount = 0;

      if (params.devices) {
        for (const dev of params.devices) {
          this.assertImeiUnique(dev.imei1, dev.imei2);
          const finalUnitCost = dev.purchase_price + allocatedFreightPerDevice;
          totalPurchaseAmount += dev.purchase_price;

          const devRes = this.db.getRawDb().prepare(`
            INSERT INTO devices (
              device_code, brand, model_name, imei1, imei2, appearance_grade, ownership, current_location, status, unit_cost
            ) VALUES (?, ?, ?, ?, ?, ?, 'STORE', 'MAIN_STORE', 'IN_STOCK', ?)
          `).run(
            dev.device_code,
            dev.brand,
            dev.model_name,
            dev.imei1 || null,
            dev.imei2 || null,
            dev.appearance_grade || '99%',
            finalUnitCost
          );

          const devId = Number(devRes.lastInsertRowid);

          this.db.getRawDb().prepare(`
            INSERT INTO inventory_ledger (
              voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
            ) VALUES (?, ?, ?, 'MAIN_STORE', 1, ?, 1, 'STORE')
          `).run(voucherId, params.voucher_date, devId, finalUnitCost);
        }
      }

      if (params.parts) {
        for (const p of params.parts) {
          const lineTotal = p.quantity * p.unit_price;
          totalPurchaseAmount += lineTotal;

          this.db.getRawDb().prepare(`
            INSERT INTO inventory_ledger (
              voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership
            ) VALUES (?, ?, ?, 'MAIN_STORE', ?, ?, ?, 'STORE')
          `).run(voucherId, params.voucher_date, p.item_id, p.quantity, lineTotal, p.quantity);
        }
      }

      const totalBill = totalPurchaseAmount + freightCost;
      const paidAmount = Math.min(totalBill, Math.max(0, params.paid_amount || 0));
      const remainingPayable = totalBill - paidAmount;

      this.db.getRawDb().prepare('UPDATE inventory_vouchers SET total_amount = ? WHERE id = ?')
        .run(totalBill, voucherId);

      // Record cash outflow if paid upfront
      if (paidAmount > 0 && params.payment_account_id) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'OUT_PURCHASE', ?, ?, 'PURCHASE_VOUCHER', ?, ?, 'OUT', ?, 'RECONCILED', ?)
        `).run(`TX-PUR-${params.voucher_code}`, params.payment_account_id, params.supplier_id, voucherId, paidAmount, params.voucher_date, params.userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?')
          .run(paidAmount, params.payment_account_id);
      }

      // Record payable debt to supplier if remaining balance > 0
      if (remainingPayable > 0) {
        this.db.getRawDb().prepare(`
          INSERT INTO debt_records (
            partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
          ) VALUES (?, ?, 'PAYABLE', 'PURCHASE_VOUCHER', ?, ?, ?, ?, ?)
        `).run(
          params.supplier_id,
          params.voucher_date,
          voucherId,
          totalBill,
          paidAmount,
          remainingPayable,
          paidAmount > 0 ? 'PARTIALLY_PAID' : 'OPEN'
        );
      }

      this.db.getRawDb().exec('COMMIT');
      return { voucherId };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Returns goods to supplier (TH04, KT04)
   * Decreases stock and records receivable debt from supplier.
   */
  async returnGoodsToSupplier(params: {
    voucher_code: string;
    voucher_date: string;
    supplier_id: number;
    userId: number;
    deviceId?: number;
    refund_amount: number;
    reason: string;
  }): Promise<{ voucherId: number }> {
    assertPeriodUnlocked(this.db, params.voucher_date);

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      if (params.deviceId) {
        const dev = this.db.prepare('SELECT id, status, unit_cost FROM devices WHERE id = ?')
          .bind(params.deviceId)
          .first<{ id: number; status: string; unit_cost: number }>();

        if (!dev || dev.status !== 'IN_STOCK') {
          throw new Error('DEVICE_NOT_AVAILABLE_FOR_RETURN: Máy không ở trạng thái sẵn sàng để trả');
        }

        const vRes = this.db.getRawDb().prepare(`
          INSERT INTO inventory_vouchers (
            voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
          ) VALUES (?, 'OUT_SUPPLIER_RETURN', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), ?)
        `).run(params.voucher_code, params.voucher_date, params.supplier_id, params.userId, params.userId, params.reason);

        const voucherId = Number(vRes.lastInsertRowid);

        // Update device status to RETURNED_TO_SUPPLIER
        this.db.getRawDb().prepare(`
          UPDATE devices SET status = 'RETURNED_TO_CUSTOMER', current_location = 'SUPPLIER' WHERE id = ?
        `).run(params.deviceId);

        // Record negative ledger
        this.db.getRawDb().prepare(`
          INSERT INTO inventory_ledger (
            voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
          ) VALUES (?, ?, ?, 'SUPPLIER', -1, ?, 0, 'STORE')
        `).run(voucherId, params.voucher_date, params.deviceId, -dev.unit_cost);

        // Record receivable from supplier for refund
        this.db.getRawDb().prepare(`
          INSERT INTO debt_records (
            partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
          ) VALUES (?, ?, 'RECEIVABLE', 'SUPPLIER_RETURN', ?, ?, 0, ?, 'OPEN')
        `).run(params.supplier_id, params.voucher_date, voucherId, params.refund_amount, params.refund_amount);

        this.db.getRawDb().exec('COMMIT');
        return { voucherId };
      }

      throw new Error('MISSING_ITEMS_FOR_RETURN');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Dispatches store-owned device to supplier for inbound warranty (TH05, KT04)
   * Invariant: Changes location to 'SUPPLIER', ownership remains 'STORE'. Does NOT reduce asset value.
   */
  async dispatchSupplierWarranty(deviceId: number, supplierId: number, userId: number): Promise<void> {
    const dev = this.db.prepare('SELECT id, ownership, status FROM devices WHERE id = ?')
      .bind(deviceId)
      .first<{ id: number; ownership: string; status: string }>();

    if (!dev) {
      throw new Error('DEVICE_NOT_FOUND');
    }

    this.db.getRawDb().prepare(`
      UPDATE devices 
      SET current_location = 'SUPPLIER', status = 'WARRANTY_HOLD', updated_at = datetime('now')
      WHERE id = ?
    `).run(deviceId);

    // Audit log
    this.db.getRawDb().prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
      VALUES (?, 'DISPATCH_SUPPLIER_WARRANTY', 'devices', ?, ?)
    `).run(userId, String(deviceId), `location=SUPPLIER,status=WARRANTY_HOLD,supplier_id=${supplierId}`);
  }

  /**
   * Internal warehouse transfer between locations (TH25, KT25).
   * Invariant: Store-wide total stock is conserved (sum cancels out).
   */
  async transferLocation(params: {
    voucher_code: string;
    voucher_date: string;
    from_location: DeviceLocation;
    to_location: DeviceLocation;
    userId: number;
    deviceId?: number;
    itemId?: number;
    quantity?: number;
  }): Promise<{ voucherId: number }> {
    assertPeriodUnlocked(this.db, params.voucher_date);

    if (params.from_location === params.to_location) {
      throw new Error('SAME_LOCATION: Vị trí xuất và vị trí nhận phải khác nhau');
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'TRANSFER_LOCATION', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Chuyển vị trí nội bộ')
      `).run(params.voucher_code, params.voucher_date, params.userId, params.userId);

      const voucherId = Number(vRes.lastInsertRowid);

      if (params.deviceId) {
        const dev = this.db.prepare('SELECT id, current_location, unit_cost FROM devices WHERE id = ?')
          .bind(params.deviceId)
          .first<{ id: number; current_location: string; unit_cost: number }>();

        if (!dev) throw new Error('DEVICE_NOT_FOUND');
        if (dev.current_location !== params.from_location) {
          throw new Error(`LOCATION_MISMATCH: Thiết bị đang ở ${dev.current_location}, không phải ${params.from_location}`);
        }

        // Update device location
        this.db.getRawDb().prepare('UPDATE devices SET current_location = ? WHERE id = ?')
          .run(params.to_location, params.deviceId);

        // Ledger: -1 at from_location, +1 at to_location
        this.db.getRawDb().prepare(`
          INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty)
          VALUES (?, ?, ?, ?, -1, ?, 0)
        `).run(voucherId, params.voucher_date, params.deviceId, params.from_location, -dev.unit_cost);

        this.db.getRawDb().prepare(`
          INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty)
          VALUES (?, ?, ?, ?, 1, ?, 1)
        `).run(voucherId, params.voucher_date, params.deviceId, params.to_location, dev.unit_cost);
      }

      this.db.getRawDb().exec('COMMIT');
      return { voucherId };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Stock count audit and variance adjustment (TH24, KT25, NT18)
   */
  async recordStockAuditAdjustment(params: {
    voucher_code: string;
    voucher_date: string;
    userId: number;
    itemId: number;
    bookQty: number;
    actualCountQty: number;
    unitCost: number;
    reason: string;
  }): Promise<{ voucherId: number; diffQty: number }> {
    assertPeriodUnlocked(this.db, params.voucher_date);

    const diffQty = params.actualCountQty - params.bookQty;
    if (diffQty === 0) {
      throw new Error('NO_VARIANCE: Số đếm thực tế bằng số sổ sách, không cần điều chỉnh');
    }

    const diffCostAmount = diffQty * params.unitCost;

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'ADJUST_STOCK', 'CONFIRMED', ?, ?, ?, datetime('now'), ?)
      `).run(params.voucher_code, params.voucher_date, params.userId, params.userId, params.reason);

      const voucherId = Number(vRes.lastInsertRowid);

      // Ledger: change_qty can be positive or negative
      this.db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
        VALUES (?, ?, ?, 'MAIN_STORE', ?, ?, ?)
      `).run(voucherId, params.voucher_date, params.itemId, diffQty, diffCostAmount, params.actualCountQty);

      this.db.getRawDb().exec('COMMIT');
      return { voucherId, diffQty };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Retrieves stock balance for a part item
   */
  getPartStockBalance(itemId: number): { totalQty: number; totalCost: number; unitCost: number } {
    const row = this.db.prepare(`
      SELECT 
        COALESCE(SUM(change_qty), 0) as total_qty,
        COALESCE(SUM(change_cost_amount), 0) as total_cost
      FROM inventory_ledger 
      WHERE item_id = ?
    `).bind(itemId).first<{ total_qty: number; total_cost: number }>();

    const totalQty = row?.total_qty ?? 0;
    const totalCost = row?.total_cost ?? 0;
    const unitCost = totalQty > 0 ? Math.round(totalCost / totalQty) : 0;

    return { totalQty, totalCost, unitCost };
  }
}

