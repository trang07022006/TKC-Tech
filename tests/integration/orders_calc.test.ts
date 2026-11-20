import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { SalesService } from '../../src/server/services/sales_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { calculateFinancialPnL } from '../../src/domain/money';

describe('Phase 3: Sales Profit, COGS and Inventory Balance Verification (KT06)', () => {
  let db: D1DatabaseLocal;
  let salesService: SalesService;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    salesService = new SalesService(db);
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-KT06', 'Khách hàng KT06', '0966666666', 1);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 0);
    `);
  });

  it('KT06: Nhập 10 máy vốn 5tr; bán 3 máy giá 6tr; thu 12tr -> Doanh thu 18tr, vốn 15tr, lãi gộp 3tr, tồn 7 máy vốn 35tr, còn phải thu 6tr', async () => {
    // 1. Nhập 10 máy với vốn 5.000.000 đ/chiếc
    const devices = [];
    for (let i = 1; i <= 10; i++) {
      const dev = await invService.createDevice({
        device_code: `DEV-KT06-${String(i).padStart(2, '0')}`,
        brand: 'Xiaomi',
        model_name: 'Redmi Note 13',
        unit_cost: 5000000,
        status: 'IN_STOCK',
      });
      devices.push(dev);
    }

    // 2. Bán 3 chiếc (máy 1, 2, 3) với giá 6.000.000 đ/chiếc (tổng giá bán = 18.000.000 đ)
    // Thu 12.000.000 đ tiền mặt, nợ lại 6.000.000 đ
    // Máy 1: Bán ngay thu 4.000.000
    const o1 = await salesService.createSalesOrder({
      order_code: 'DH-KT06-01',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-14',
      deviceId: devices[0].id,
      sale_price: 6000000,
    });
    await salesService.deliverOrder({
      orderId: o1.orderId,
      deliveryDate: '2026-11-14',
      userId: 1,
      cashPayment: { account_id: 1, amount: 4000000 },
    });

    // Máy 2: Bán ngay thu 4.000.000
    const o2 = await salesService.createSalesOrder({
      order_code: 'DH-KT06-02',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-14',
      deviceId: devices[1].id,
      sale_price: 6000000,
    });
    await salesService.deliverOrder({
      orderId: o2.orderId,
      deliveryDate: '2026-11-14',
      userId: 1,
      cashPayment: { account_id: 1, amount: 4000000 },
    });

    // Máy 3: Bán ngay thu 4.000.000 (tổng thu 12.000.000 đ)
    const o3 = await salesService.createSalesOrder({
      order_code: 'DH-KT06-03',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-14',
      deviceId: devices[2].id,
      sale_price: 6000000,
    });
    await salesService.deliverOrder({
      orderId: o3.orderId,
      deliveryDate: '2026-11-14',
      userId: 1,
      cashPayment: { account_id: 1, amount: 4000000 },
    });

    // 3. Đối chiếu số liệu
    // a. Tổng doanh thu ghi nhận = 3 * 6.000.000 = 18.000.000 đ
    const revRow = db.prepare("SELECT SUM(total_amount) as total_rev FROM orders WHERE status = 'DELIVERED'")
      .first<{ total_rev: number }>();
    expect(revRow?.total_rev).toBe(18000000);

    // b. Tổng tiền đã thu = 12.000.000 đ
    const cashRow = db.prepare("SELECT SUM(amount) as total_cash FROM cash_transactions WHERE tx_type = 'IN_SALE'")
      .first<{ total_cash: number }>();
    expect(cashRow?.total_cash).toBe(12000000);

    // c. Còn phải thu (Công nợ) = 6.000.000 đ (2M mỗi đơn)
    const debtRow = db.prepare("SELECT SUM(remaining_debt) as total_debt FROM orders WHERE status = 'DELIVERED'")
      .first<{ total_debt: number }>();
    expect(debtRow?.total_debt).toBe(6000000);

    // d. Số máy còn lại trong kho = 7 chiếc
    const remainingDevs = db.prepare("SELECT COUNT(*) as cnt, SUM(unit_cost) as total_cost FROM devices WHERE status = 'IN_STOCK'")
      .first<{ cnt: number; total_cost: number }>();
    expect(remainingDevs?.cnt).toBe(7);
    expect(remainingDevs?.total_cost).toBe(35000000); // 7 * 5tr = 35tr

    // e. Lãi gộp = 18.000.000 - 15.000.000 = 3.000.000 đ
    const cogs = 3 * 5000000;
    const pnl = calculateFinancialPnL({
      recognizedRevenue: revRow?.total_rev || 0,
      discounts: 0,
      customerReturns: 0,
      costOfGoodsSold: cogs,
      directServiceCosts: 0,
      warrantyCosts: 0,
      operatingExpenses: 0,
      losses: 0,
      adjustments: 0,
    });
    expect(pnl.netRevenue).toBe(18000000);
    expect(pnl.grossProfit).toBe(3000000);
    expect(pnl.managerialNetProfit).toBe(3000000);
    expect(pnl.grossMarginPercentage).toBe(16.67);
  });
});

