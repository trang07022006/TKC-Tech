import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Number Input Clean Deletion (Fix: Xóa hết số không bị kẹt số 0)', () => {
  it('1. Verifies helper conversion handles empty string as empty state rather than 0', () => {
    const handleInput = (val: string): number | '' => (val === '' ? '' : Number(val));

    // When deleting all characters (empty string)
    expect(handleInput('')).toBe('');
    expect(handleInput('')).not.toBe(0);

    // When typing numbers
    expect(handleInput('15000000')).toBe(15000000);
    expect(handleInput('0')).toBe(0);

    // Fallback on submit
    const submitValue = (val: number | ''): number => Number(val) || 0;
    expect(submitValue('')).toBe(0);
    expect(submitValue(15000000)).toBe(15000000);
  });

  it('2. SalesPage.tsx does not use bug pattern Number(e.target.value) for price & amount inputs', () => {
    const filePath = path.resolve(__dirname, '../../src/client/pages/SalesPage.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    // Bug pattern was: setSalePrice(Number(e.target.value))
    expect(content).not.toContain('setSalePrice(Number(e.target.value))');
    expect(content).not.toContain('setDepositAmount(Number(e.target.value))');
    expect(content).not.toContain('setWarrantyMonths(Number(e.target.value))');
    expect(content).not.toContain('setTradeInNewPrice(Number(e.target.value))');
    expect(content).not.toContain('setTradeInOldValuation(Number(e.target.value))');

    // Fixed pattern uses clean empty check
    expect(content).toContain("setSalePrice(e.target.value === '' ? '' : Number(e.target.value))");
    expect(content).toContain("setDepositAmount(e.target.value === '' ? '' : Number(e.target.value))");
  });

  it('3. InventoryPage.tsx does not use bug pattern for quantities & costs', () => {
    const filePath = path.resolve(__dirname, '../../src/client/pages/InventoryPage.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).not.toContain('setPurchaseQty(Number(e.target.value))');
    expect(content).not.toContain('setPurchaseUnitCost(Number(e.target.value))');
    expect(content).not.toContain('setTransferQty(Number(e.target.value))');
    expect(content).not.toContain('setAuditActualQty(Number(e.target.value))');

    expect(content).toContain("setPurchaseUnitCost(e.target.value === '' ? '' : Number(e.target.value))");
  });

  it('4. RepairsPage.tsx and FinanceReportsPage.tsx do not use bug pattern', () => {
    const repairsPath = path.resolve(__dirname, '../../src/client/pages/RepairsPage.tsx');
    const repairsContent = fs.readFileSync(repairsPath, 'utf-8');

    expect(repairsContent).not.toContain('setDeliverFinalAmount(Number(e.target.value))');
    expect(repairsContent).not.toContain('setPartQty(Number(e.target.value))');

    const financePath = path.resolve(__dirname, '../../src/client/pages/FinanceReportsPage.tsx');
    const financeContent = fs.readFileSync(financePath, 'utf-8');

    expect(financeContent).not.toContain('setTransferAmount(Number(e.target.value))');
    expect(financeContent).not.toContain('setCollectAmount(Number(e.target.value))');
  });
});
