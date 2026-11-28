import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PreferencesProvider, translateString } from '../../src/client/i18n/preferences';
import { formatCurrencyFromVnd, replaceVndStrings } from '../../src/client/i18n/currency';
import { formatVND } from '../../src/domain/money';
import { ThemeLangSwitcher } from '../../src/client/components/ThemeLangSwitcher';
import { NotificationBell } from '../../src/client/components/NotificationBell';
import { PublicPolicyPage } from '../../src/client/pages/PublicPolicyPage';
import { Sidebar } from '../../src/client/components/Sidebar';

const textOf = (html: string) =>
  html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

describe('Light/Dark Theme & Multilingual Support (VI / EN / zh-TW)', () => {
  it('translates canonical, ALL-CAPS, prefixed, multiline, and dynamic Vietnamese strings into EN and zh-TW', () => {
    expect(translateString('Tổng quan', 'vi')).toBe('Tổng quan');
    expect(translateString('Tổng quan', 'en')).toBe('Dashboard');
    expect(translateString('Tổng quan', 'zh-TW')).toBe('門市總覽');
    expect(translateString('Bảo hành', 'zh-TW')).toBe('保固管理');
    expect(translateString('TRẠNG THÁI', 'zh-TW')).toBe('狀態');
    expect(translateString('TRẠNG THÁI', 'en')).toBe('STATUS');
    expect(translateString('+ Tạo Đơn Bán / Nhận Cọc', 'zh-TW')).toBe('+ 新增銷售／收訂金');
    expect(translateString('15 máy', 'zh-TW')).toBe('15 台');
    expect(translateString('Trang 1 / 1', 'zh-TW')).toBe('第 1 / 1 頁');
    expect(translateString('Trang 1 / 1', 'en')).toBe('Page 1 / 1');
    expect(translateString('Trong kho', 'zh-TW')).toBe('庫存中');
    expect(translateString('NCC', 'zh-TW')).toBe('供應商');
    expect(translateString('LÃI GỘP (Gross Profit):', 'zh-TW')).toBe('營業毛利：');
    expect(translateString('Biên Lãi Gộp (Gross Margin)', 'zh-TW')).toBe('營業毛利率');
    expect(translateString('Tháng 11, 2026', 'zh-TW')).toBe('2026 年 11 月');
    expect(translateString('  Theo dõi\n   sửa chữa ', 'en')).toBe('  Repair Tracking ');
    expect(translateString('IMEI 359000000000001', 'zh-TW')).toBe('IMEI 359000000000001');
    expect(translateString('Mô tả chi tiết lỗi phát sinh cần kiểm tra bảo hành...', 'zh-TW')).toBe(
      '請詳細描述需保固檢測之故障情形...'
    );
    expect(
      translateString('BH-DH-2026-001 - iPhone 13 (Phạm Hoàng Nam) - Thân máy & Bo mạch chủ', 'zh-TW')
    ).toBe('BH-DH-2026-001 - iPhone 13 (Phạm Hoàng Nam) - 機身與主機板');
    expect(translateString('PIN-IP11-NEW - Pin iPhone 11 Dung lượng cao (New) (NEW)', 'zh-TW')).toBe(
      'PIN-IP11-NEW - iPhone 11 高容量電池（全新） (全新)'
    );
  });

  it('renders PublicPolicyPage in Vietnamese (default), English, and Taiwan Traditional Chinese', () => {
    const vi = textOf(renderToStaticMarkup(createElement(PublicPolicyPage)));
    expect(vi).toContain('Quy định bảo hành');
    expect(vi).toContain('Máy cũ');

    const en = textOf(
      renderToStaticMarkup(
        createElement(PreferencesProvider, { initialLang: 'en', children: createElement(PublicPolicyPage) })
      )
    );
    expect(en).toContain('Sales & Warranty Policy');
    expect(en).toContain('Pre-owned Phone');
    expect(en).toContain('6-Month Warranty');
    expect(en).toContain('Screen Display Faults');

    const tw = textOf(
      renderToStaticMarkup(
        createElement(PreferencesProvider, { initialLang: 'zh-TW', children: createElement(PublicPolicyPage) })
      )
    );
    expect(tw).toContain('購機與保固條款');
    expect(tw).toContain('二手機');
    expect(tw).toContain('保固 6 個月');
    expect(tw).toContain('螢幕顯示異常特別條款');
  });

  it('renders Sidebar and ThemeLangSwitcher across light/dark themes and languages', () => {
    const darkTw = renderToStaticMarkup(
      createElement(PreferencesProvider, {
        initialTheme: 'dark',
        initialLang: 'zh-TW',
        children: createElement(
          'div',
          null,
          createElement(ThemeLangSwitcher),
          createElement(NotificationBell),
          createElement(Sidebar, { activeScreen: 'dashboard', onSelectScreen: () => {} })
        ),
      })
    );
    expect(darkTw).toContain('VI');
    expect(darkTw).toContain('EN');
    expect(darkTw).toContain('繁體');
    expect(darkTw).toContain('切換為淺色模式');
    expect(darkTw).toContain('門市總覽');
    expect(darkTw).toContain('手機銷售');
    expect(darkTw).toContain('庫存管理');
  });

  it('keeps dark-mode overrides scoped to @media screen and keeps new files under 500 lines', () => {
    const css = fs.readFileSync(path.resolve('src/client/index.css'), 'utf8');
    expect(css).toContain('@media screen');
    expect(css).toContain('html.dark');
    expect(css).toContain('html.dark tbody tr:hover');
    expect(css).toContain('.hover\\:bg-slate-50:hover');
    expect(css).toContain('@media print');

    const newFiles = [
      'src/client/index.css',
      'src/client/i18n/currency.ts',
      'src/client/i18n/dict_en.ts',
      'src/client/i18n/dict_en_ext.ts',
      'src/client/i18n/dict_zh_tw.ts',
      'src/client/i18n/dict_zh_tw_ext.ts',
      'src/client/i18n/patterns.ts',
      'src/client/i18n/preferences.tsx',
      'src/client/components/ThemeLangSwitcher.tsx',
      'src/client/components/NotificationBell.tsx',
      'src/client/pages/PublicPolicyPage.tsx',
    ];
    for (const rel of newFiles) {
      const lines = fs.readFileSync(path.resolve(rel), 'utf8').split('\n').length;
      expect(lines).toBeLessThan(500);
    }
  });

  it('dynamically converts VND amounts and currency labels to USD ($) for EN and TWD (NT$) for zh-TW', () => {
    const zeroVnd = formatVND(0); // e.g. "0\u00a0₫"
    const twentyMilVnd = formatVND(20_000_000); // e.g. "20.000.000\u00a0₫"

    // Standalone formatted VND strings (KPI cards, table cells)
    expect(translateString(zeroVnd, 'vi')).toBe(zeroVnd);
    expect(translateString(zeroVnd, 'en')).toBe('$0');
    expect(translateString(zeroVnd, 'zh-TW')).toBe('NT$0');

    expect(translateString(twentyMilVnd, 'en')).toBe('$800');
    expect(translateString(twentyMilVnd, 'zh-TW')).toBe('NT$25,000');

    // Signed & compound currency strings (P&L discounts, cashbook flows, option labels)
    expect(translateString(`- ${formatVND(500_000)}`, 'en')).toBe('- $20');
    expect(translateString(`- ${formatVND(500_000)}`, 'zh-TW')).toBe('- NT$625');
    expect(translateString(`+${twentyMilVnd}`, 'zh-TW')).toBe('+NT$25,000');
    expect(translateString(`Lãi gộp: ${formatVND(6_800_000)}`, 'en')).toBe('Gross Profit: $272');
    expect(translateString(`Lãi gộp: ${formatVND(6_800_000)}`, 'zh-TW')).toBe('毛利：NT$8,500');
    expect(translateString(`Quỹ tiền mặt tại quầy (${formatVND(25_000_000)})`, 'zh-TW')).toBe(
      '櫃檯現金帳戶 (NT$31,250)'
    );
    expect(translateString(`Quỹ tiền mặt tại quầy (${formatVND(25_000_000)})`, 'en')).toBe(
      'Counter Cash Fund ($1,000)'
    );

    // Input labels & parity checks switch currency units while non-money Vietnamese words with "đ" remain safe
    expect(translateString('Giá bán (VNĐ)', 'en')).toBe('Sale Price (USD)');
    expect(translateString('Giá bán (VNĐ)', 'zh-TW')).toBe('售價 (NT$)');
    expect(translateString('Đơn giá nhập (VNĐ)', 'zh-TW')).toBe('進貨單價 (NT$)');
    expect(translateString('Sai lệch số dư: 0 đ', 'zh-TW')).toBe('餘額差異：NT$0');
    expect(translateString('Sai lệch số dư: 0 đ', 'en')).toBe('Balance variance: $0');
    expect(translateString('15 đơn', 'zh-TW')).toBe('15 單');
    expect(replaceVndStrings('15 đơn', 'en')).toBe('15 đơn');

    // Direct helper checks
    expect(formatCurrencyFromVnd(120_000, 'en')).toBe('$4.80');
    expect(formatCurrencyFromVnd(-800_000, 'zh-TW')).toBe('-NT$1,000');
  });
});
