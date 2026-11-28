import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { APPLE_MODEL_PRESETS, AppleModelThumb, getAppleVisualSpec } from '../../src/client/components/AppleModelThumb';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { runSeed } from '../../scripts/seed';
import { InventoryService } from '../../src/server/services/inventory_service';

describe('AppleModelThumb Hardware Camera Layouts & Signature Colorways', () => {
  it('resolves accurate camera island layouts and launch hero colors for each iPhone generation up to iPhone Duo & 18 Pro', () => {
    expect(APPLE_MODEL_PRESETS).toContain('iPhone Duo');
    expect(APPLE_MODEL_PRESETS).toContain('iPhone 18 Pro Max');
    expect(APPLE_MODEL_PRESETS).toContain('iPhone Air');
    expect(APPLE_MODEL_PRESETS).toContain('iPhone 17e');
    expect(APPLE_MODEL_PRESETS).toContain('iPhone 16e');

    // iPhone Duo (and common spelling "iPhone Dou") -> book-style foldable layout
    const duo = getAppleVisualSpec('iPhone Duo');
    expect(duo.layout).toBe('duo-fold');
    expect(duo.bodyTop).toBe('#26304D'); // Night Sky
    expect(getAppleVisualSpec('iPhone Dou Star White').layout).toBe('duo-fold');
    expect(getAppleVisualSpec('iPhone Dou Star White').bodyTop).toBe('#F8FAFC');

    // iPhone 18 Pro Max -> variable-aperture plateau in Burgundy
    const ip18Pro = getAppleVisualSpec('iPhone 18 Pro Max');
    expect(ip18Pro.layout).toBe('pro-18-bar');
    expect(ip18Pro.bodyTop).toBe('#723142'); // Burgundy

    // iPhone Air -> ultra-slim horizontal single-camera bar in Sky Blue
    const ipAir = getAppleVisualSpec('iPhone Air');
    expect(ipAir.layout).toBe('air-bar');
    expect(ipAir.bodyTop).toBe('#D4E7F7'); // Sky Blue

    const ip14Pro = getAppleVisualSpec('iPhone 14 Pro');
    expect(ip14Pro.layout).toBe('pro-triple');
    expect(ip14Pro.bodyTop).toBe('#635674'); // Deep Purple
    expect(ip14Pro.isApple).toBe(true);

    const ip13 = getAppleVisualSpec('iPhone 13');
    expect(ip13.layout).toBe('dual-diagonal');
    expect(ip13.bodyTop).toBe('#FADFD9'); // Soft Pink

    const ip12 = getAppleVisualSpec('iPhone 12');
    expect(ip12.layout).toBe('dual-vertical');
    expect(ip12.bodyTop).toBe('#E0D9F6'); // Soft Lavender

    const ip16 = getAppleVisualSpec('iPhone 16');
    expect(ip16.layout).toBe('dual-pill-16');

    const ip16Pro = getAppleVisualSpec('iPhone 16 Pro Max');
    expect(ip16Pro.layout).toBe('pro-triple');
    expect(ip16Pro.isLargeBody).toBe(true);

    const ip17Pro = getAppleVisualSpec('iPhone 17 Pro');
    expect(ip17Pro.layout).toBe('pro-17-bar');

    const ipSe = getAppleVisualSpec('iPhone SE (Gen 3)');
    expect(ipSe.layout).toBe('single-lens');

    const s23 = getAppleVisualSpec('Samsung Galaxy S23');
    expect(s23.layout).toBe('android-triple');
    expect(s23.isApple).toBe(false);
  });

  it('renders crisp SVG thumbnails across sm/md/lg sizes and stays under 500 lines', () => {
    const html = renderToStaticMarkup(
      createElement(AppleModelThumb, { model: 'iPhone 14 Pro', size: 'md' })
    );
    expect(html).toContain('apple-model-thumb');
    expect(html).toContain('data-model-layout="pro-triple"');
    expect(html).toContain('<svg');

    for (const rel of [
      'src/client/components/appleModelSpecs.ts',
      'src/client/components/AppleModelThumb.tsx',
      'src/client/components/PhonePurchaseModal.tsx',
    ]) {
      const lineCount = fs.readFileSync(path.resolve(rel), 'utf8').split('\n').length;
      expect(lineCount).toBeLessThan(500);
    }
  });

  it('stocks in a new Apple phone with IMEI, color, capacity, unit_cost and reconciles ledger & cashbook', async () => {
    const db = new D1DatabaseLocal(':memory:');
    runMigrations(db);
    await runSeed(db);

    const inv = new InventoryService(db);
    const bankBefore =
      db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 2').first<{ current_balance: number }>()
        ?.current_balance || 0;

    await inv.recordPurchaseReceipt({
      voucher_code: 'PNK-PHONE-TEST-01',
      voucher_date: '2026-11-25',
      supplier_id: 1,
      userId: 1,
      paid_amount: 18_500_000,
      payment_account_id: 2,
      devices: [
        {
          device_code: 'MAY-TEST-15PM',
          brand: 'Apple',
          model_name: 'iPhone 15 Pro Max 256GB',
          imei1: '359088887777666',
          color: 'Titan Tự Nhiên',
          capacity: '256GB',
          notes: 'Đẹp 99%, pin 94%, zin nguyên bản, vỏ phẩy nhẹ lông mèo',
          purchase_price: 18_500_000,
          appearance_grade: '99%',
        },
      ],
    });

    const created = db
      .prepare('SELECT * FROM devices WHERE device_code = ?')
      .bind('MAY-TEST-15PM')
      .first<any>();
    expect(created).toBeTruthy();
    expect(created.model_name).toBe('iPhone 15 Pro Max 256GB');
    expect(created.color).toBe('Titan Tự Nhiên');
    expect(created.capacity).toBe('256GB');
    expect(created.notes).toBe('Đẹp 99%, pin 94%, zin nguyên bản, vỏ phẩy nhẹ lông mèo');
    expect(created.unit_cost).toBe(18_500_000);
    expect(created.status).toBe('IN_STOCK');
    expect(created.ownership).toBe('STORE');

    const bankAfter =
      db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 2').first<{ current_balance: number }>()
        ?.current_balance || 0;
    expect(bankAfter).toBe(bankBefore - 18_500_000);

    db.close();
  });
});
