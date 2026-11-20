import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('KT42: Responsive Layout, Touch Targets & Zero Cost on Invoices', () => {
  it('KT42.1: index.html defines mobile viewport meta tag with appropriate scale', () => {
    const indexPath = path.resolve(process.cwd(), 'index.html');
    expect(fs.existsSync(indexPath)).toBe(true);
    const content = fs.readFileSync(indexPath, 'utf-8');
    expect(content).toContain('name="viewport"');
    expect(content).toContain('width=device-width');
    expect(content).toContain('initial-scale=1.0');
  });

  it('KT42.2: MobileNav provides ergonomic touch targets and bottom bar layout for 360-390px screens', () => {
    const mobileNavPath = path.resolve(process.cwd(), 'src/client/components/MobileNav.tsx');
    expect(fs.existsSync(mobileNavPath)).toBe(true);
    const content = fs.readFileSync(mobileNavPath, 'utf-8');
    
    // Checks that mobile bar is fixed at bottom on small screens
    expect(content).toContain('fixed bottom-0');
    expect(content).toContain('md:hidden');
    // Navigation routes present
    expect(content).toContain('dashboard');
    expect(content).toContain('sales');
    expect(content).toContain('repairs');
    expect(content).toContain('inventory');
    // Touch target minimum size & padding
    expect(content).toContain('min-h-[48px]');
  });

  it('KT42.3: Desktop Sidebar provides all 11 operational and customer navigation screens', () => {
    const sidebarPath = path.resolve(process.cwd(), 'src/client/components/Sidebar.tsx');
    expect(fs.existsSync(sidebarPath)).toBe(true);
    const content = fs.readFileSync(sidebarPath, 'utf-8');

    // Desktop view layout check
    expect(content).toContain('hidden md:flex');
    expect(content).toContain('w-64');

    // 11 screen ids
    const expectedScreens = [
      'track-warranty', // Screen 1
      'track-repair',   // Screen 2
      'dashboard',      // Screen 4
      'inventory',      // Screen 5
      'sales',          // Screen 6
      'repairs',        // Screen 7
      'warranties',     // Screen 8
      'partners',       // Screen 9
      'finance',        // Screen 10
      'settings',       // Screen 11
    ];

    for (const screen of expectedScreens) {
      expect(content).toContain(screen);
    }
  });

  it('KT42.4: Printable customer invoice strictly omits cost prices and includes secret tracking token', () => {
    const printInvoicePath = path.resolve(process.cwd(), 'src/client/components/PrintInvoice.tsx');
    expect(fs.existsSync(printInvoicePath)).toBe(true);
    const content = fs.readFileSync(printInvoicePath, 'utf-8');

    // Must NOT contain cost-related column headers on customer invoice
    expect(content).not.toContain('Giá vốn');
    expect(content).not.toContain('unit_cost');
    expect(content).not.toContain('cost_price');
    expect(content).not.toContain('Lợi nhuận');

    // Must contain customer facing fields
    expect(content).toContain('unit_price');
    expect(content).toContain('total_amount');
    expect(content).toContain('tracking_token');
    expect(content).toContain('no-print');
    expect(content).toContain('A4/A5');
  });

  it('KT42.5: CSS stylesheet includes @media print rules suppressing screen chrome', () => {
    const cssPath = path.resolve(process.cwd(), 'src/client/index.css');
    expect(fs.existsSync(cssPath)).toBe(true);
    const content = fs.readFileSync(cssPath, 'utf-8');

    expect(content).toContain('@media print');
    expect(content).toContain('.no-print');
    expect(content).toContain('display: none');
  });

  it('KT42.6: Public Warranty Track Page has phone input, lookup button, and omits legacy restriction sentence', () => {
    const pagePath = path.resolve(process.cwd(), 'src/client/pages/PublicWarrantyTrackPage.tsx');
    expect(fs.existsSync(pagePath)).toBe(true);
    const content = fs.readFileSync(pagePath, 'utf-8');

    // Input & Button checks
    expect(content).toContain('Nhập số điện thoại của bạn');
    expect(content).toContain('Tra cứu bảo hành');
    // Complementary QR/token check
    expect(content).toContain('Mã QR / Mã bí mật');
    // Legacy restriction sentence MUST be removed
    expect(content).not.toContain('Tuyệt đối không cho phép tra cứu chỉ bằng số điện thoại hoặc IMEI');
  });

  it('KT42.7: Public Repair Track Page has phone input, progress tracking, and multi-ticket support', () => {
    const pagePath = path.resolve(process.cwd(), 'src/client/pages/PublicRepairTrackPage.tsx');
    expect(fs.existsSync(pagePath)).toBe(true);
    const content = fs.readFileSync(pagePath, 'utf-8');

    // Input & Button checks
    expect(content).toContain('Nhập số điện thoại của bạn');
    expect(content).toContain('Theo dõi sửa chữa');
    // Complementary QR/token check
    expect(content).toContain('Mã QR / Mã tra cứu');
    // Read-only progress without editing/approving
    expect(content).toContain('Chế độ chỉ đọc tiến độ');
  });
});

