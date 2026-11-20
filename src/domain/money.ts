// Domain logic for Money, Cost, and Profit calculations in VND
// Invariant: All transaction amounts are integer VND.
// Invariant: Average cost calculation preserves exact total value (no lost cents/fractions).

export function formatVND(amount: number): string {
  const rounded = Math.round(amount);
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(rounded);
}

export interface MovingAverageResult {
  newTotalQty: number;
  newTotalCost: number;
  unitCost: number; // Rounded unit cost for display
}

/**
 * Calculates new moving average inventory cost after a new receipt
 */
export function calculateMovingAverage(
  currentQty: number,
  currentTotalCost: number,
  incomingQty: number,
  incomingTotalCost: number
): MovingAverageResult {
  if (currentQty < 0 || currentTotalCost < 0) {
    throw new Error('Current inventory quantity or total cost cannot be negative');
  }
  if (incomingQty <= 0 || incomingTotalCost < 0) {
    throw new Error('Incoming quantity must be positive');
  }

  const newTotalQty = currentQty + incomingQty;
  const newTotalCost = currentTotalCost + incomingTotalCost;
  const unitCost = Math.round(newTotalCost / newTotalQty);

  return {
    newTotalQty,
    newTotalCost,
    unitCost,
  };
}

export interface IssueCostResult {
  issuedCostAmount: number;
  remainingQty: number;
  remainingTotalCost: number;
}

/**
 * Calculates cost of parts issued from stock while conserving total inventory value.
 * Invariant: issuedCostAmount + remainingTotalCost === currentTotalCost
 */
export function calculateIssueCost(
  currentQty: number,
  currentTotalCost: number,
  issueQty: number
): IssueCostResult {
  if (issueQty <= 0) {
    throw new Error('Issue quantity must be positive');
  }
  if (issueQty > currentQty) {
    throw new Error(`Cannot issue ${issueQty} items: only ${currentQty} available in stock`);
  }

  const remainingQty = currentQty - issueQty;

  let issuedCostAmount: number;
  let remainingTotalCost: number;

  if (remainingQty === 0) {
    // If issuing all remaining items, all remaining cost is transferred out (no residual fractions left)
    issuedCostAmount = currentTotalCost;
    remainingTotalCost = 0;
  } else {
    // Proportional cost with exact rounding
    issuedCostAmount = Math.round((currentTotalCost * issueQty) / currentQty);
    remainingTotalCost = currentTotalCost - issuedCostAmount;
  }

  return {
    issuedCostAmount,
    remainingQty,
    remainingTotalCost,
  };
}

export interface FinancialPnLInput {
  recognizedRevenue: number;
  discounts: number;
  customerReturns: number;
  costOfGoodsSold: number;
  directServiceCosts: number;
  warrantyCosts: number;
  operatingExpenses: number;
  losses: number;
  adjustments: number;
}

export interface FinancialPnLReport {
  netRevenue: number;
  grossProfit: number;
  managerialNetProfit: number;
  grossMarginPercentage: number | null; // null represents "Không áp dụng"
  grossMarginDisplay: string;
}

/**
 * Calculates Managerial P&L based on Section 14 formulas
 */
export function calculateFinancialPnL(input: FinancialPnLInput): FinancialPnLReport {
  // Doanh thu thuần = doanh thu được ghi nhận - giảm giá/điều chỉnh giảm - hàng trả liên quan
  const netRevenue = input.recognizedRevenue - input.discounts - input.customerReturns;

  // Lãi gộp = doanh thu thuần - giá vốn hàng bán - chi phí trực tiếp dịch vụ được ghi nhận
  const grossProfit = netRevenue - input.costOfGoodsSold - input.directServiceCosts;

  // Lợi nhuận quản trị trước thuế = lãi gộp - chi phí bảo hành - chi phí hoạt động - tổn thất + điều chỉnh
  const managerialNetProfit =
    grossProfit -
    input.warrantyCosts -
    input.operatingExpenses -
    input.losses +
    input.adjustments;

  // Tỷ suất lãi gộp = lãi gộp / doanh thu thuần
  let grossMarginPercentage: number | null = null;
  let grossMarginDisplay = 'Không áp dụng';

  if (netRevenue > 0) {
    grossMarginPercentage = Number(((grossProfit / netRevenue) * 100).toFixed(2));
    grossMarginDisplay = `${grossMarginPercentage}%`;
  }

  return {
    netRevenue,
    grossProfit,
    managerialNetProfit,
    grossMarginPercentage,
    grossMarginDisplay,
  };
}

