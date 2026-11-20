import { describe, it, expect } from 'vitest';
import {
  calculateMovingAverage,
  calculateIssueCost,
  calculateFinancialPnL,
  formatVND,
} from '../../src/domain/money';

describe('Domain: Money & Cost Calculations', () => {
  it('KT07: Moving average calculation for parts and exact total conservation', () => {
    // 10 viên pin vốn 1.000.000 đ + 10 viên pin vốn 1.200.000 đ
    // -> Tổng 20 viên, tổng vốn 2.200.000 đ, bình quân 110.000 đ/viên
    const batch1 = calculateMovingAverage(0, 0, 10, 1_000_000);
    expect(batch1.newTotalQty).toBe(10);
    expect(batch1.newTotalCost).toBe(1_000_000);
    expect(batch1.unitCost).toBe(100_000);

    const batch2 = calculateMovingAverage(batch1.newTotalQty, batch1.newTotalCost, 10, 1_200_000);
    expect(batch2.newTotalQty).toBe(20);
    expect(batch2.newTotalCost).toBe(2_200_000);
    expect(batch2.unitCost).toBe(110_000);

    // Xuất 3 viên pin: vốn xuất = 330.000 đ, vốn còn lại = 1.870.000 đ
    const issue1 = calculateIssueCost(batch2.newTotalQty, batch2.newTotalCost, 3);
    expect(issue1.issuedCostAmount).toBe(330_000);
    expect(issue1.remainingQty).toBe(17);
    expect(issue1.remainingTotalCost).toBe(1_870_000);
    expect(issue1.issuedCostAmount + issue1.remainingTotalCost).toBe(batch2.newTotalCost);
  });

  it('KT07 Extension: Odd average cost preserves exact total value', () => {
    // 3 items with total cost 100.000 VND (avg 33.333,33...)
    const state = calculateMovingAverage(0, 0, 3, 100_000);
    expect(state.unitCost).toBe(33_333);

    // Issue 1 item -> cost should be round(100.000 * 1 / 3) = 33.333
    const issue1 = calculateIssueCost(3, 100_000, 1);
    expect(issue1.issuedCostAmount).toBe(33_333);
    expect(issue1.remainingTotalCost).toBe(66_667);
    expect(issue1.issuedCostAmount + issue1.remainingTotalCost).toBe(100_000);

    // Issue remaining 2 items -> cost must equal remaining 66.667
    const issue2 = calculateIssueCost(issue1.remainingQty, issue1.remainingTotalCost, 2);
    expect(issue2.issuedCostAmount).toBe(66_667);
    expect(issue2.remainingQty).toBe(0);
    expect(issue2.remainingTotalCost).toBe(0);
    expect(issue1.issuedCostAmount + issue2.issuedCostAmount).toBe(100_000);
  });

  it('KT06: Phone sales example calculation matches Section 14 exactly', () => {
    // Nhập 10 máy vốn 5 triệu/chiếc (tổng 50 triệu)
    // Giao 3 máy giá 6 triệu/chiếc
    // Doanh thu = 18 triệu, Vốn = 15 triệu, Lãi gộp = 3 triệu
    // Còn 7 máy với vốn 35 triệu
    // Thu 12 triệu thì còn phải thu 6 triệu
    const cogsPerPhone = 5_000_000;
    const soldQty = 3;
    const remainingQty = 10 - soldQty;
    const salePricePerPhone = 6_000_000;
    const paidAmount = 12_000_000;

    const recognizedRevenue = soldQty * salePricePerPhone; // 18.000.000
    const costOfGoodsSold = soldQty * cogsPerPhone;       // 15.000.000
    const remainingInventoryCost = remainingQty * cogsPerPhone; // 35.000.000
    const remainingReceivable = recognizedRevenue - paidAmount; // 6.000.000

    expect(recognizedRevenue).toBe(18_000_000);
    expect(costOfGoodsSold).toBe(15_000_000);
    expect(remainingInventoryCost).toBe(35_000_000);
    expect(remainingReceivable).toBe(6_000_000);

    const pnl = calculateFinancialPnL({
      recognizedRevenue,
      discounts: 0,
      customerReturns: 0,
      costOfGoodsSold,
      directServiceCosts: 0,
      warrantyCosts: 0,
      operatingExpenses: 0,
      losses: 0,
      adjustments: 0,
    });

    expect(pnl.netRevenue).toBe(18_000_000);
    expect(pnl.grossProfit).toBe(3_000_000);
    expect(pnl.managerialNetProfit).toBe(3_000_000);
    expect(pnl.grossMarginPercentage).toBe(16.67);
  });

  it('Repair ticket financial calculation matches Section 14 illustration', () => {
    // Thu 800.000, linh kiện 350.000, thợ ngoài 150.000 -> Lãi gộp 300.000
    const pnl = calculateFinancialPnL({
      recognizedRevenue: 800_000,
      discounts: 0,
      customerReturns: 0,
      costOfGoodsSold: 0,
      directServiceCosts: 350_000 + 150_000, // 500.000
      warrantyCosts: 0,
      operatingExpenses: 0,
      losses: 0,
      adjustments: 0,
    });

    expect(pnl.netRevenue).toBe(800_000);
    expect(pnl.grossProfit).toBe(300_000);
    expect(pnl.managerialNetProfit).toBe(300_000);
    expect(pnl.grossMarginPercentage).toBe(37.5);
  });

  it('Zero net revenue displays "Không áp dụng" for gross margin', () => {
    const pnl = calculateFinancialPnL({
      recognizedRevenue: 0,
      discounts: 0,
      customerReturns: 0,
      costOfGoodsSold: 0,
      directServiceCosts: 0,
      warrantyCosts: 50_000, // Free warranty claim cost
      operatingExpenses: 100_000,
      losses: 0,
      adjustments: 0,
    });

    expect(pnl.netRevenue).toBe(0);
    expect(pnl.grossProfit).toBe(0);
    expect(pnl.grossMarginPercentage).toBeNull();
    expect(pnl.grossMarginDisplay).toBe('Không áp dụng');
    expect(pnl.managerialNetProfit).toBe(-150_000);
  });

  it('formatVND formats numbers with dot separators and currency sign', () => {
    const formatted = formatVND(15_000_000);
    expect(formatted).toContain('15.000.000');
  });
});

