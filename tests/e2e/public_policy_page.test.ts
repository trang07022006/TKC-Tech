import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PublicPolicyPage } from '../../src/client/pages/PublicPolicyPage';

const renderPolicy = (props = {}) => renderToStaticMarkup(createElement(PublicPolicyPage, props));
const visibleText = (markup: string) => markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const page = renderPolicy();
const copy = visibleText(page);
const cards = Array.from(page.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/g), match => visibleText(match[1]));

describe('Trang quy định bảo hành công khai', () => {
  it('shows the warranty and trial terms for each device type together', () => {
    expect(cards).toHaveLength(4);
    expect(cards.find(text => text.startsWith('Máy cũ'))).toMatch(/6 tháng.*7 ngày.*giá giảm/);
    expect(cards.find(text => text.startsWith('Máy dựng theo yêu cầu'))).toMatch(/1 tháng.*7 ngày.*phiếu/);
    const clearance = cards.find(text => text.startsWith('Máy thanh lý'));
    expect(clearance).toMatch(/Chỉ bao test.*thỏa thuận/);
    expect(clearance).not.toMatch(/7 ngày|\d+ tháng/);
    expect(cards.find(text => text.startsWith('Máy mới'))).toMatch(/like new nguyên hộp.*Theo từng máy.*nơi tiếp nhận/);
  });

  it('distinguishes a new display fault during the trial from a device delivered in the wrong condition', () => {
    expect(copy).toMatch(/Sau khi giao máy.*sửa có phí.*7 ngày bao test.*tem còn nguyên/i);
    expect(copy).toMatch(/Ngay lúc giao máy.*khác mô tả.*hoàn tiền.*đổi máy đúng mô tả.*máy thanh lý và máy mua giá giảm/i);
  });

  it('keeps the claim conditions, repair discount and contact instructions visible', () => {
    expect(copy).toMatch(/Zalo trên phiếu bán/);
    expect(copy).toMatch(/mã phiếu hoặc IMEI/);
    expect(copy).toMatch(/cộng bù vào thời hạn bảo hành/);
    expect(copy).toMatch(/hạng mục có tem bị rách.*do rơi, va đập hay vào nước/);
    expect(copy).toMatch(/thỏa thuận mức giảm.*chỉ sửa khi khách đồng ý/);
  });

  it('offers one warranty lookup action and limits the admin shortcut to admin preview', () => {
    expect(copy.match(/Tra cứu bảo hành bằng số điện thoại/g)).toHaveLength(1);
    expect(copy).toContain('Theo dõi sửa chữa');
    expect(copy).not.toContain('Về bảng quản trị');
    expect(visibleText(renderPolicy({ isAdminViewing: true, onNavigate: () => {} }))).toContain('Về bảng quản trị');
  });

  it('retains the public route, its history handling and links from both customer lookups and admin navigation', () => {
    const clientSource = (file: string) => fs.readFileSync(path.resolve('src/client', file), 'utf8');
    const app = clientSource('App.tsx');
    expect(app).toContain("path === '/chinh-sach'");
    expect(app).toContain("prev === 'chinh-sach'");
    expect(app).toContain("window.addEventListener('popstate'");
    expect(app).toContain("window.history.pushState({}, '', '/chinh-sach')");
    const server = fs.readFileSync(path.resolve('src/server/server.ts'), 'utf8');
    expect(server).toContain("app.use('/images/*', serveStatic({ root: './dist' }))");
    for (const file of ['pages/PublicWarrantyTrackPage.tsx', 'pages/PublicRepairTrackPage.tsx', 'components/Sidebar.tsx', 'components/MobileNav.tsx']) {
      expect(clientSource(file)).toContain('chinh-sach');
    }
  });
});
