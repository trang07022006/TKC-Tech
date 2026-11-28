import {
  type AppDatabase,
  type AppPreparedStatement,
  getResultLastRowId,
  sqlStmt,
} from '../db/app_database';
import { Device, AppearanceGrade, Ownership, DeviceLocation, DeviceStatus } from '../../domain/types';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class InventoryService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /**
   * Validates cross-slot IMEI uniqueness across both imei1 and imei2 (TH02, R14).
   */
  private async assertImeiUnique(
    imei1?: string | null,
    imei2?: string | null,
    seenInBatch?: Set<string>
  ): Promise<void> {
    const clean1 = imei1?.trim() || null;
    const clean2 = imei2?.trim() || null;

    if (clean1 && clean2 && clean1 === clean2) {
      throw new Error(`DUPLICATE_IMEI: IMEI 1 và IMEI 2 của cùng một thiết bị không được trùng nhau (${clean1})`);
    }

    for (const imei of [clean1, clean2]) {
      if (!imei) continue;
      if (seenInBatch) {
        if (seenInBatch.has(imei)) {
          throw new Error(`DUPLICATE_IMEI: IMEI ${imei} bị trùng lặp trong cùng phiếu nhập`);
        }
        seenInBatch.add(imei);
      }
      const existingImei = await this.db
        .prepare('SELECT id, device_code FROM devices WHERE imei1 = ? OR imei2 = ?')
        .bind(imei, imei)
        .first<{ id: number; device_code: string }>();

      if (existingImei) {
        throw new Error(`DUPLICATE_IMEI: IMEI ${imei} đã được gán cho thiết bị ${existingImei.device_code}`);
      }
    }
  }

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

    const existing = await this.db
      .prepare('SELECT id FROM devices WHERE device_code = ?')
      .bind(params.device_code)
      .first<{ id: number }>();

    if (existing) {
      throw new Error(`DUPLICATE_DEVICE_CODE: Mã thiết bị ${params.device_code} đã tồn tại`);
    }

    await this.assertImeiUnique(params.imei1, params.imei2);

    const res = await sqlStmt(
      this.db,
      `INSERT INTO devices (
         device_code, brand, model_name, imei1, imei2, serial, color, capacity,
         appearance_grade, ownership, current_location, status, unit_cost
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    ).run();

    const deviceId = getResultLastRowId(res);
    return (await this.db.prepare('SELECT * FROM devices WHERE id = ?').bind(deviceId).first<Device>())!;
  }

  /**
   * Imports opening balance atomically via `db.batch()` (KT03, NT02).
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
    await assertPeriodUnlocked(this.db, params.voucher_date);

    const existingVoucher = await this.db
      .prepare('SELECT id FROM inventory_vouchers WHERE voucher_code = ?')
      .bind(params.voucher_code)
      .first<{ id: number }>();

    if (existingVoucher) {
      throw new Error(
        `DUPLICATE_OPENING_BATCH: Phiếu mở sổ ${params.voucher_code} đã tồn tại. Không thể nhập lại để tránh cộng dồn hai lần.`
      );
    }

    const seenImeis = new Set<string>();
    const seenCodes = new Set<string>();
    if (params.devices) {
      for (const dev of params.devices) {
        if (seenCodes.has(dev.device_code)) {
          throw new Error(`DUPLICATE_DEVICE_IN_OPENING: Mã máy ${dev.device_code} bị trùng trong phiếu mở sổ.`);
        }
        seenCodes.add(dev.device_code);
        const exDev = await this.db
          .prepare('SELECT id FROM devices WHERE device_code = ?')
          .bind(dev.device_code)
          .first();
        if (exDev) {
          throw new Error(`DUPLICATE_DEVICE_IN_OPENING: Mã máy ${dev.device_code} đã tồn tại trong hệ thống.`);
        }
        await this.assertImeiUnique(dev.imei1, (dev as any).imei2, seenImeis);
      }
    }

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'IN_OPENING', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Nhập số dư mở sổ đầu kỳ')`,
        params.voucher_code,
        params.voucher_date,
        params.userId,
        params.userId
      ),
    ];

    const vSub = '(SELECT id FROM inventory_vouchers WHERE voucher_code = ?)';

    if (params.devices) {
      for (const dev of params.devices) {
        const loc = dev.location || 'MAIN_STORE';
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO devices (device_code, brand, model_name, imei1, unit_cost, ownership, current_location, status)
             VALUES (?, ?, ?, ?, ?, 'STORE', ?, 'IN_STOCK')`,
            dev.device_code,
            dev.brand,
            dev.model_name,
            dev.imei1 || null,
            dev.unit_cost,
            loc
          ),
          sqlStmt(
            this.db,
            `INSERT INTO inventory_ledger (
               voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
             ) VALUES (${vSub}, ?, (SELECT id FROM devices WHERE device_code = ?), ?, 1, ?, 1, 'STORE')`,
            params.voucher_code,
            params.voucher_date,
            dev.device_code,
            loc,
            dev.unit_cost
          )
        );
      }
    }

    if (params.parts) {
      for (const p of params.parts) {
        const loc = p.location || 'MAIN_STORE';
        const totalCost = p.quantity * p.unit_cost;
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO inventory_ledger (
               voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership
             ) VALUES (${vSub}, ?, ?, ?, ?, ?, ?, 'STORE')`,
            params.voucher_code,
            params.voucher_date,
            p.item_id,
            loc,
            p.quantity,
            totalCost,
            p.quantity
          )
        );
      }
    }

    if (params.partnerDebts) {
      for (const d of params.partnerDebts) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO debt_records (
               partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
             ) VALUES (?, ?, ?, 'OPENING_BALANCE', ${vSub}, ?, 0, ?, 'OPEN')`,
            d.partner_id,
            params.voucher_date,
            d.debt_type,
            params.voucher_code,
            d.amount,
            d.amount
          )
        );
      }
    }

    const results = await this.db.batch(statements);
    return { voucherId: getResultLastRowId(results[0]), message: 'Nhập số dư mở sổ đầu kỳ thành công' };
  }

  /**
   * Purchases goods from supplier with allocated freight costs atomically via `db.batch()` (KT04, NT03).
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
      color?: string;
      capacity?: string;
      notes?: string;
      purchase_price: number;
      appearance_grade?: AppearanceGrade;
    }>;
    parts?: Array<{
      item_id: number;
      quantity: number;
      unit_price: number;
    }>;
  }): Promise<{ voucherId: number }> {
    await assertPeriodUnlocked(this.db, params.voucher_date);

    const hasDevices = Array.isArray(params.devices) && params.devices.length > 0;
    const hasParts = Array.isArray(params.parts) && params.parts.length > 0;
    if (!hasDevices && !hasParts) {
      throw new Error('EMPTY_PURCHASE_RECEIPT: Phiếu nhập kho phải có ít nhất 1 thiết bị hoặc linh kiện');
    }

    const freightCost = params.freight_cost || 0;
    if (!Number.isFinite(freightCost) || freightCost < 0) {
      throw new Error('INVALID_FREIGHT_COST: Chi phí vận chuyển không được âm');
    }

    const seenImeis = new Set<string>();
    let totalPurchaseAmount = 0;

    if (params.devices) {
      for (const dev of params.devices) {
        if (!Number.isFinite(dev.purchase_price) || dev.purchase_price < 0) {
          throw new Error('INVALID_PURCHASE_PRICE: Giá nhập máy không được âm');
        }
        await this.assertImeiUnique(dev.imei1, dev.imei2, seenImeis);
        totalPurchaseAmount += dev.purchase_price;
      }
    }
    if (params.parts) {
      for (const p of params.parts) {
        if (!Number.isInteger(p.quantity) || p.quantity <= 0) {
          throw new Error('INVALID_QUANTITY: Số lượng linh kiện nhập kho phải là số nguyên dương (> 0)');
        }
        if (!Number.isFinite(p.unit_price) || p.unit_price < 0) {
          throw new Error('INVALID_UNIT_PRICE: Đơn giá nhập linh kiện không được âm');
        }
        totalPurchaseAmount += p.quantity * p.unit_price;
      }
    }

    const deviceCount = params.devices?.length || 0;
    const allocatedFreightPerDevice = deviceCount > 0 ? Math.round(freightCost / deviceCount) : 0;
    const totalBill = totalPurchaseAmount + freightCost;
    const paidAmount = Math.min(totalBill, Math.max(0, params.paid_amount || 0));
    const remainingPayable = totalBill - paidAmount;

    const vSub = '(SELECT id FROM inventory_vouchers WHERE voucher_code = ?)';
    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, partner_id, total_amount, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'IN_PURCHASE', 'CONFIRMED', ?, ?, ?, ?, ?, datetime('now'), 'Nhập hàng từ nhà cung cấp')`,
        params.voucher_code,
        params.voucher_date,
        params.supplier_id,
        totalBill,
        params.userId,
        params.userId
      ),
    ];

    if (params.devices) {
      for (const dev of params.devices) {
        const finalUnitCost = dev.purchase_price + allocatedFreightPerDevice;
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO devices (
               device_code, brand, model_name, imei1, imei2, color, capacity, notes, appearance_grade, ownership, current_location, status, unit_cost
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'STORE', 'MAIN_STORE', 'IN_STOCK', ?)`,
            dev.device_code,
            dev.brand,
            dev.model_name,
            dev.imei1 || null,
            dev.imei2 || null,
            dev.color || null,
            dev.capacity || null,
            dev.notes || null,
            dev.appearance_grade || '99%',
            finalUnitCost
          ),
          sqlStmt(
            this.db,
            `INSERT INTO inventory_ledger (
               voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
             ) VALUES (${vSub}, ?, (SELECT id FROM devices WHERE device_code = ?), 'MAIN_STORE', 1, ?, 1, 'STORE')`,
            params.voucher_code,
            params.voucher_date,
            dev.device_code,
            finalUnitCost
          )
        );
      }
    }

    if (params.parts) {
      for (const p of params.parts) {
        const lineTotal = p.quantity * p.unit_price;
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO inventory_ledger (
               voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership
             ) VALUES (${vSub}, ?, ?, 'MAIN_STORE', ?, ?, ?, 'STORE')`,
            params.voucher_code,
            params.voucher_date,
            p.item_id,
            p.quantity,
            lineTotal,
            p.quantity
          )
        );
      }
    }

    if (paidAmount > 0 && params.payment_account_id) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'OUT_PURCHASE', ?, ?, 'PURCHASE_VOUCHER', ${vSub}, ?, 'OUT', ?, 'RECONCILED', ?)`,
          `TX-PUR-${params.voucher_code}`,
          params.payment_account_id,
          params.supplier_id,
          params.voucher_code,
          paidAmount,
          params.voucher_date,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?',
          paidAmount,
          params.payment_account_id
        )
      );
    }

    if (remainingPayable > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO debt_records (
             partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
           ) VALUES (?, ?, 'PAYABLE', 'PURCHASE_VOUCHER', ${vSub}, ?, ?, ?, ?)`,
          params.supplier_id,
          params.voucher_date,
          params.voucher_code,
          totalBill,
          paidAmount,
          remainingPayable,
          paidAmount > 0 ? 'PARTIALLY_PAID' : 'OPEN'
        )
      );
    }

    const results = await this.db.batch(statements);
    return { voucherId: getResultLastRowId(results[0]) };
  }

  /**
   * Returns goods (device or spare parts) to supplier atomically via `db.batch()`.
   */
  async returnGoodsToSupplier(params: {
    voucher_code: string;
    voucher_date: string;
    supplier_id: number;
    userId: number;
    deviceId?: number;
    itemId?: number;
    quantity?: number;
    unitCost?: number;
    refund_amount: number;
    refund_method?: 'CASH' | 'BANK_TRANSFER' | 'REDUCE_DEBT';
    reason: string;
  }): Promise<{ voucherId: number }> {
    await assertPeriodUnlocked(this.db, params.voucher_date);

    if (!Number.isFinite(params.refund_amount) || params.refund_amount < 0) {
      throw new Error('INVALID_REFUND_AMOUNT: Giá trị hoàn trả từ nhà cung cấp không được âm');
    }

    const vSub = '(SELECT id FROM inventory_vouchers WHERE voucher_code = ?)';

    if (params.deviceId) {
      const dev = await this.db
        .prepare('SELECT id, status, current_location, unit_cost FROM devices WHERE id = ?')
        .bind(params.deviceId)
        .first<{ id: number; status: string; current_location: string; unit_cost: number }>();

      if (!dev || dev.status !== 'IN_STOCK') {
        throw new Error('DEVICE_NOT_AVAILABLE_FOR_RETURN: Máy không ở trạng thái sẵn sàng để trả');
      }

      const fromLoc = dev.current_location || 'MAIN_STORE';
      const statements: AppPreparedStatement[] = [
        sqlStmt(
          this.db,
          `INSERT INTO inventory_vouchers (
             voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
           ) VALUES (?, 'OUT_SUPPLIER_RETURN', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), ?)`,
          params.voucher_code,
          params.voucher_date,
          params.supplier_id,
          params.userId,
          params.userId,
          params.reason
        ),
        sqlStmt(
          this.db,
          "UPDATE devices SET status = 'RETURNED_TO_CUSTOMER', current_location = 'SUPPLIER', updated_at = datetime('now') WHERE id = ?",
          params.deviceId
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (
             voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
           ) VALUES (${vSub}, ?, ?, ?, -1, ?, 0, 'STORE')`,
          params.voucher_code,
          params.voucher_date,
          params.deviceId,
          fromLoc,
          -dev.unit_cost
        ),
      ];

      if (params.refund_amount > 0) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO debt_records (
               partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
             ) VALUES (?, ?, 'RECEIVABLE', 'SUPPLIER_RETURN', ${vSub}, ?, 0, ?, 'OPEN')`,
            params.supplier_id,
            params.voucher_date,
            params.voucher_code,
            params.refund_amount,
            params.refund_amount
          )
        );
      }

      const results = await this.db.batch(statements);
      return { voucherId: getResultLastRowId(results[0]) };
    }

    if (params.itemId) {
      const qty = Number(params.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new Error('INVALID_QUANTITY: Số lượng linh kiện trả nhà cung cấp phải là số nguyên dương');
      }

      const stockRow = await this.db
        .prepare(
          `SELECT COALESCE(SUM(change_qty), 0) as qty, COALESCE(SUM(change_cost_amount), 0) as cost
           FROM inventory_ledger WHERE item_id = ?`
        )
        .bind(params.itemId)
        .first<{ qty: number; cost: number }>();

      const currentQty = stockRow?.qty || 0;
      if (currentQty < qty) {
        throw new Error(
          `INSUFFICIENT_STOCK: Không đủ tồn kho linh kiện để trả nhà cung cấp (Tồn: ${currentQty}, Cần trả: ${qty})`
        );
      }

      const avgCost = currentQty > 0 ? Math.max(0, Math.round((stockRow?.cost || 0) / currentQty)) : 0;
      const unitCost = params.unitCost != null && params.unitCost > 0 ? params.unitCost : avgCost;
      const totalCost = qty * unitCost;

      const statements: AppPreparedStatement[] = [
        sqlStmt(
          this.db,
          `INSERT INTO inventory_vouchers (
             voucher_code, voucher_type, status, voucher_date, partner_id, total_amount, created_by, confirmed_by, confirmed_at, notes
           ) VALUES (?, 'OUT_SUPPLIER_RETURN', 'CONFIRMED', ?, ?, ?, ?, ?, datetime('now'), ?)`,
          params.voucher_code,
          params.voucher_date,
          params.supplier_id,
          params.refund_amount,
          params.userId,
          params.userId,
          params.reason
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (
             voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership
           ) VALUES (${vSub}, ?, ?, 'MAIN_STORE', ?, ?, ?, 'STORE')`,
          params.voucher_code,
          params.voucher_date,
          params.itemId,
          -qty,
          -totalCost,
          currentQty - qty
        ),
      ];

      if (params.refund_amount > 0) {
        if (params.refund_method === 'CASH' || params.refund_method === 'BANK_TRANSFER') {
          const accType = params.refund_method === 'BANK_TRANSFER' ? 'BANK' : 'CASH';
          const accId =
            (
              await this.db
                .prepare('SELECT id FROM cash_accounts WHERE account_type = ? ORDER BY id ASC LIMIT 1')
                .bind(accType)
                .first<{ id: number }>()
            )?.id ?? (accType === 'BANK' ? 2 : 1);

          statements.push(
            sqlStmt(
              this.db,
              `INSERT INTO cash_transactions (
                 tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by, notes
               ) VALUES (?, 'IN_CAPITAL', ?, ?, 'SUPPLIER_RETURN', ${vSub}, ?, 'IN', ?, 'RECONCILED', ?, ?)`,
              `TX-SUPRET-${params.voucher_code}`,
              accId,
              params.supplier_id,
              params.voucher_code,
              params.refund_amount,
              params.voucher_date,
              params.userId,
              params.reason
            ),
            sqlStmt(
              this.db,
              'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
              params.refund_amount,
              accId
            )
          );
        } else {
          const openPayable = await this.db
            .prepare(
              `SELECT id, remaining_amount FROM debt_records
               WHERE partner_id = ? AND debt_type = 'PAYABLE' AND status != 'SETTLED'
               ORDER BY id ASC LIMIT 1`
            )
            .bind(params.supplier_id)
            .first<{ id: number; remaining_amount: number }>();

          if (openPayable && params.refund_method === 'REDUCE_DEBT') {
            const offset = Math.min(openPayable.remaining_amount, params.refund_amount);
            const newRem = openPayable.remaining_amount - offset;
            statements.push(
              sqlStmt(
                this.db,
                "UPDATE debt_records SET remaining_amount = ?, status = ?, updated_at = datetime('now') WHERE id = ?",
                newRem,
                newRem === 0 ? 'SETTLED' : 'PARTIALLY_PAID',
                openPayable.id
              )
            );
            const remainder = params.refund_amount - offset;
            if (remainder > 0) {
              statements.push(
                sqlStmt(
                  this.db,
                  `INSERT INTO debt_records (
                     partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
                   ) VALUES (?, ?, 'RECEIVABLE', 'SUPPLIER_RETURN', ${vSub}, ?, 0, ?, 'OPEN')`,
                  params.supplier_id,
                  params.voucher_date,
                  params.voucher_code,
                  remainder,
                  remainder
                )
              );
            }
          } else {
            statements.push(
              sqlStmt(
                this.db,
                `INSERT INTO debt_records (
                   partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
                 ) VALUES (?, ?, 'RECEIVABLE', 'SUPPLIER_RETURN', ${vSub}, ?, 0, ?, 'OPEN')`,
                params.supplier_id,
                params.voucher_date,
                params.voucher_code,
                params.refund_amount,
                params.refund_amount
              )
            );
          }
        }
      }

      const results = await this.db.batch(statements);
      return { voucherId: getResultLastRowId(results[0]) };
    }

    throw new Error('MISSING_ITEMS_FOR_RETURN');
  }

  async dispatchSupplierWarranty(deviceId: number, supplierId: number, userId: number): Promise<void> {
    const dev = await this.db
      .prepare('SELECT id, ownership, status FROM devices WHERE id = ?')
      .bind(deviceId)
      .first<{ id: number; ownership: string; status: string }>();

    if (!dev) throw new Error('DEVICE_NOT_FOUND');

    await this.db.batch([
      sqlStmt(
        this.db,
        `UPDATE devices
         SET current_location = 'SUPPLIER', status = 'WARRANTY_HOLD', updated_at = datetime('now')
         WHERE id = ?`,
        deviceId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'DISPATCH_SUPPLIER_WARRANTY', 'devices', ?, ?)`,
        userId,
        String(deviceId),
        `location=SUPPLIER,status=WARRANTY_HOLD,supplier_id=${supplierId}`
      ),
    ]);
  }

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
    await assertPeriodUnlocked(this.db, params.voucher_date);

    if (params.from_location === params.to_location) {
      throw new Error('SAME_LOCATION: Vị trí xuất và vị trí nhận phải khác nhau');
    }
    if (!params.deviceId && !params.itemId) {
      throw new Error('MISSING_TRANSFER_ITEM: Phải chỉ định thiết bị hoặc linh kiện cần chuyển vị trí');
    }

    const vSub = '(SELECT id FROM inventory_vouchers WHERE voucher_code = ?)';
    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'TRANSFER_LOCATION', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Chuyển vị trí nội bộ')`,
        params.voucher_code,
        params.voucher_date,
        params.userId,
        params.userId
      ),
    ];

    if (params.deviceId) {
      const dev = await this.db
        .prepare('SELECT id, status, current_location, unit_cost FROM devices WHERE id = ?')
        .bind(params.deviceId)
        .first<{ id: number; status: string; current_location: string; unit_cost: number }>();

      if (!dev) throw new Error('DEVICE_NOT_FOUND');
      if (dev.status !== 'IN_STOCK') {
        throw new Error(
          `DEVICE_NOT_IN_STOCK: Chỉ được chuyển kho nội bộ đối với máy đang tồn kho (trạng thái hiện tại: ${dev.status})`
        );
      }
      if (dev.current_location !== params.from_location) {
        throw new Error(`LOCATION_MISMATCH: Thiết bị đang ở ${dev.current_location}, không phải ${params.from_location}`);
      }

      statements.push(
        sqlStmt(
          this.db,
          "UPDATE devices SET current_location = ?, updated_at = datetime('now') WHERE id = ?",
          params.to_location,
          params.deviceId
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty)
           VALUES (${vSub}, ?, ?, ?, -1, ?, 0)`,
          params.voucher_code,
          params.voucher_date,
          params.deviceId,
          params.from_location,
          -dev.unit_cost
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty)
           VALUES (${vSub}, ?, ?, ?, 1, ?, 1)`,
          params.voucher_code,
          params.voucher_date,
          params.deviceId,
          params.to_location,
          dev.unit_cost
        )
      );
    } else if (params.itemId) {
      const qty = Number(params.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new Error('INVALID_QUANTITY: Số lượng linh kiện chuyển kho phải là số nguyên dương (> 0)');
      }

      const [fromBalance, toQtyRow] = await Promise.all([
        this.db
          .prepare(
            `SELECT COALESCE(SUM(change_qty), 0) as loc_qty, COALESCE(SUM(change_cost_amount), 0) as loc_cost
             FROM inventory_ledger WHERE item_id = ? AND location = ?`
          )
          .bind(params.itemId, params.from_location)
          .first<{ loc_qty: number; loc_cost: number }>(),
        this.db
          .prepare('SELECT COALESCE(SUM(change_qty), 0) as loc_qty FROM inventory_ledger WHERE item_id = ? AND location = ?')
          .bind(params.itemId, params.to_location)
          .first<{ loc_qty: number }>(),
      ]);

      const locQty = fromBalance?.loc_qty || 0;
      if (locQty < qty) {
        throw new Error(
          `INSUFFICIENT_LOCATION_STOCK: Vị trí ${params.from_location} không đủ tồn kho linh kiện (Tồn vị trí: ${locQty}, Cần chuyển: ${qty})`
        );
      }

      const unitAvgCost = locQty > 0 ? Math.max(0, Math.round((fromBalance?.loc_cost || 0) / locQty)) : 0;
      const moveCost = qty === locQty ? Math.max(0, fromBalance?.loc_cost || 0) : qty * unitAvgCost;
      const toLocQty = toQtyRow?.loc_qty || 0;

      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
           VALUES (${vSub}, ?, ?, ?, ?, ?, ?)`,
          params.voucher_code,
          params.voucher_date,
          params.itemId,
          params.from_location,
          -qty,
          -moveCost,
          locQty - qty
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
           VALUES (${vSub}, ?, ?, ?, ?, ?, ?)`,
          params.voucher_code,
          params.voucher_date,
          params.itemId,
          params.to_location,
          qty,
          moveCost,
          toLocQty + qty
        )
      );
    }

    const results = await this.db.batch(statements);
    return { voucherId: getResultLastRowId(results[0]) };
  }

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
    await assertPeriodUnlocked(this.db, params.voucher_date);

    if (!Number.isInteger(params.actualCountQty) || params.actualCountQty < 0) {
      throw new Error('INVALID_ACTUAL_QTY: Số lượng kiểm kê thực tế phải là số nguyên không âm');
    }
    if (!Number.isFinite(params.unitCost) || params.unitCost < 0) {
      throw new Error('INVALID_UNIT_COST: Đơn giá vốn kiểm kê không được âm');
    }

    const stockRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(change_qty), 0) as total_qty,
                COALESCE(SUM(change_cost_amount), 0) as total_cost
         FROM inventory_ledger WHERE item_id = ?`
      )
      .bind(params.itemId)
      .first<{ total_qty: number; total_cost: number }>();

    const authoritativeBookQty = stockRow?.total_qty ?? 0;
    const diffQty = params.actualCountQty - authoritativeBookQty;
    if (diffQty === 0) {
      throw new Error('NO_VARIANCE: Số đếm thực tế bằng số sổ sách hiện hành, không cần điều chỉnh');
    }

    const avgCost =
      authoritativeBookQty > 0 ? Math.max(0, Math.round((stockRow?.total_cost || 0) / authoritativeBookQty)) : 0;
    const effectiveUnitCost = params.unitCost > 0 ? params.unitCost : avgCost;
    const diffCostAmount = diffQty * effectiveUnitCost;

    const results = await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'ADJUST_STOCK', 'CONFIRMED', ?, ?, ?, datetime('now'), ?)`,
        params.voucher_code,
        params.voucher_date,
        params.userId,
        params.userId,
        params.reason
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
         VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', ?, ?, ?)`,
        params.voucher_code,
        params.voucher_date,
        params.itemId,
        diffQty,
        diffCostAmount,
        params.actualCountQty
      ),
    ]);

    return { voucherId: getResultLastRowId(results[0]), diffQty };
  }

  async getPartStockBalance(itemId: number): Promise<{ totalQty: number; totalCost: number; unitCost: number }> {
    const row = await this.db
      .prepare(
        `SELECT
           COALESCE(SUM(change_qty), 0) as total_qty,
           COALESCE(SUM(change_cost_amount), 0) as total_cost
         FROM inventory_ledger
         WHERE item_id = ?`
      )
      .bind(itemId)
      .first<{ total_qty: number; total_cost: number }>();

    const totalQty = row?.total_qty ?? 0;
    const totalCost = row?.total_cost ?? 0;
    const unitCost = totalQty > 0 ? Math.round(totalCost / totalQty) : 0;

    return { totalQty, totalCost, unitCost };
  }
}
