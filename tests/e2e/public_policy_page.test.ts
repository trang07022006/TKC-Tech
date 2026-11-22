import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Public Sales & Warranty Policy Page (/chinh-sach)', () => {
  const policyPagePath = path.resolve(process.cwd(), 'src/client/pages/PublicPolicyPage.tsx');
  const appPath = path.resolve(process.cwd(), 'src/client/App.tsx');
  const warrantyTrackPath = path.resolve(process.cwd(), 'src/client/pages/PublicWarrantyTrackPage.tsx');
  const repairTrackPath = path.resolve(process.cwd(), 'src/client/pages/PublicRepairTrackPage.tsx');
  const sidebarPath = path.resolve(process.cwd(), 'src/client/components/Sidebar.tsx');
  const mobileNavPath = path.resolve(process.cwd(), 'src/client/components/MobileNav.tsx');

  it('1. PublicPolicyPage file exists and adheres to line limit (< 500 lines)', () => {
    expect(fs.existsSync(policyPagePath)).toBe(true);
    const content = fs.readFileSync(policyPagePath, 'utf-8');
    const lines = content.split('\n').length;
    expect(lines).toBeLessThan(500);
  });

  it('2. App.tsx routes /chinh-sach publicly without authentication and supports popstate', () => {
    const content = fs.readFileSync(appPath, 'utf-8');
    expect(content).toContain("path === '/chinh-sach' || path.startsWith('/chinh-sach')");
    expect(content).toContain("PublicPolicyPage");
    expect(content).toContain("window.addEventListener('popstate'");
    expect(content).toContain("window.history.pushState({}, '', '/chinh-sach')");
  });

  it('3. Section A: Cam kết giao máy đúng mô tả', () => {
    const content = fs.readFileSync(policyPagePath, 'utf-8');
    expect(content.toLowerCase()).toContain('cam kết giao đúng mô tả');
    expect(content).toContain('đúng chiếc máy và đúng tình trạng đã mô tả');
    expect(content).toContain('đối chiếu với phiếu bán');
    expect(content).toContain('Tên máy');
    expect(content).toContain('IMEI hoặc số sê-ri');
    expect(content.toLowerCase()).toContain('tình trạng hiển thị và cảm ứng');
    expect(content.toLowerCase()).toContain('lỗi đã biết');
    expect(content.toLowerCase()).toContain('linh kiện đã thay');
    expect(content.toLowerCase()).toContain('phụ kiện thực giao');
    expect(content).toContain('hộp đi kèm có trùng IMEI hoặc số sê-ri');
    expect(content).toContain('hoàn tiền');
    expect(content).toContain('đổi máy đúng mô tả');
    expect(content).toContain('máy thanh lý và máy cũ mua giá giảm');
  });

  it('4. Section B: Bảng bao test và bảo hành theo 4 loại máy', () => {
    const content = fs.readFileSync(policyPagePath, 'utf-8');
    expect(content).toContain('Thời hạn theo loại máy');
    expect(content).toContain('bang-thoi-han');

    // 4 machine categories
    expect(content).toContain('Máy cũ');
    expect(content).toContain('Máy dựng theo yêu cầu');
    expect(content).toContain('Máy thanh lý');
    expect(content).toContain('Máy mới & like new nguyên hộp');

    // Machine 1: Máy cũ 7 ngày bao test, 6 tháng BH, mua giá giảm vẫn được test 7 ngày
    expect(content).toContain('6 tháng tại TKC Tech');
    expect(content).toContain('vẫn được bao test 7 ngày');

    // Machine 2: Máy dựng theo yêu cầu 7 ngày test, 1 tháng BH
    expect(content).toContain('1 tháng tại TKC Tech');

    // Machine 3: Máy thanh lý (dựng thanh lý theo hiện trạng)
    expect(content).toContain('Thời hạn và chức năng được test do hai bên thống nhất');
    expect(content).toContain('Không mặc định nhóm này có 7 ngày bao test');

    // Machine 4: Máy mới & like new nguyên hộp
    expect(content).toContain('Xác nhận theo từng máy trước khi mua');
    expect(content).toContain('Phiếu bán ghi thời hạn, phạm vi và đơn vị tiếp nhận bảo hành của chính chiếc máy đó');
    expect(content).toContain('Không tự đặt một thời hạn chung hoặc mặc định tất cả đều có bảo hành hãng');

    // Responsive: 4 cards grid (Desktop: 4 cols, Tablet: 2 cols, Mobile: 1 col)
    expect(content).toContain('grid-cols-1 md:grid-cols-2 lg:grid-cols-4');
  });

  it('5. Highlight Frame: Lưu ý về hiển thị màn hình phân biệt 2 tình huống cụ thể', () => {
    const content = fs.readFileSync(policyPagePath, 'utf-8');
    expect(content.toLowerCase()).toContain('lưu ý về hiển thị màn hình');

    // Tình huống 1: Lỗi mới phát sinh sau giao (ngày thứ 3 xuất hiện sọc)
    expect(content).toContain('sọc màn, đốm, chảy mực hoặc mất hình');
    expect(content).toContain('ngày thứ ba');
    expect(content).toContain('chỉ hỗ trợ sửa chữa có tính phí theo thỏa thuận');
    expect(content).toContain('kể cả khi tem còn nguyên và máy không có dấu hiệu rơi hoặc vào nước');

    // Tình huống 2: Sọc đã có ngay lúc giao
    expect(content).toContain('đã có sọc ngay lúc bàn giao');
    expect(content).toContain('cam kết giao đúng mô tả');

    // Scope boundary: Giữ đúng phạm vi lỗi hiển thị
    expect(content).toContain('lỗi hiển thị');
    expect(content).toContain('Không tự mở rộng điều khoản thành loại trừ mọi lỗi cảm ứng hoặc mọi linh kiện thuộc cụm màn hình');
  });

  it('6. Section C, D, E, F, G: Đặt máy, phát sinh lỗi bao test, tem rách, rơi vỡ, hỗ trợ sửa ngoài BH và cách liên hệ', () => {
    const content = fs.readFileSync(policyPagePath, 'utf-8');
    
    // C: Đặt máy dựng máy
    expect(content.toLowerCase()).toContain('đặt máy và dựng máy theo yêu cầu');
    expect(content).toContain('nhận được sự đồng ý của khách trước khi tiếp tục');

    // D: Phát sinh lỗi bao test
    expect(content.toLowerCase()).toContain('khi máy phát sinh lỗi trong thời gian bao test');
    expect(content).toContain('Không diễn giải “bao test” thành cam kết đổi trả vô điều kiện');

    // E: Tem rách, rơi vỡ, vào nước
    expect(content.toLowerCase()).toContain('tem bảo hành, rơi vỡ và vào nước');
    expect(content).toContain('giải thích cho khách căn cứ từ chối bảo hành');
    expect(content).toContain('rơi, va đập hoặc chất lỏng xâm nhập');

    // F: Sửa chữa ngoài bảo hành
    expect(content.toLowerCase()).toContain('hỗ trợ sửa chữa ngoài bảo hành');
    expect(content).toContain('thỏa thuận riêng với từng khách và từng lỗi');
    expect(content).toContain('Không tự ghi một tỷ lệ giảm hoặc số tiền giảm cố định lên website');

    // G: Cách yêu cầu hỗ trợ
    expect(content.toLowerCase()).toContain('cách yêu cầu hỗ trợ');
    expect(content).toContain('liên hệ qua số điện thoại hay Zalo ghi trên phiếu bán');
    expect(content).toContain('Thời gian thực hiện bảo hành không tính vào thời hạn bảo hành');
    expect(content).not.toContain('0900.000.000'); // Does NOT leak fake demo phone
  });

  it('7. Header features studio iPhone image, quick jump anchor and warranty lookup CTA', () => {
    const content = fs.readFileSync(policyPagePath, 'utf-8');
    expect(content).toContain('policy-iphone-hero.png');
    expect(content).toContain('Mặt trước iPhone và cụm 3 camera sau');
    expect(content).toContain('Xem thời hạn ↓');
    expect(content).toContain('Tra cứu bảo hành');
    expect(content).toContain('Theo dõi sửa chữa');
  });

  it('8. Links integrated in PublicWarrantyTrackPage and PublicRepairTrackPage', () => {
    const warrantyContent = fs.readFileSync(warrantyTrackPath, 'utf-8');
    expect(warrantyContent).toContain('Chính sách bán hàng & bảo hành tại TKC Tech');
    expect(warrantyContent).toContain('handleGoToPolicy');

    const repairContent = fs.readFileSync(repairTrackPath, 'utf-8');
    expect(repairContent).toContain('Chính sách bán hàng & bảo hành');
    expect(repairContent).toContain('/chinh-sach');

    const sidebarContent = fs.readFileSync(sidebarPath, 'utf-8');
    expect(sidebarContent).toContain('chinh-sach');

    const mobileNavContent = fs.readFileSync(mobileNavPath, 'utf-8');
    expect(mobileNavContent).toContain('chinh-sach');
  });

  it('9. Acceptance Q&A Validation directly answered by policy content', () => {
    const content = fs.readFileSync(policyPagePath, 'utf-8');

    // Question 1: Mua máy cũ giá giảm thì còn được test mấy ngày?
    // Answer: 7 ngày
    expect(content).toMatch(/vẫn được bao test 7 ngày/);

    // Question 2: Máy xuất hiện sọc vào ngày thứ ba thì xử lý thế nào?
    // Answer: Ngoài phạm vi bảo hành, chỉ hỗ trợ sửa chữa có tính phí theo thỏa thuận
    expect(content).toMatch(/ngày thứ ba.*chỉ hỗ trợ sửa chữa có tính phí/s);

    // Question 3: Máy đã có sọc lúc giao nhưng phiếu ghi màn bình thường thì sao?
    // Answer: Xử lý theo cam kết giao đúng mô tả (hoàn tiền, đổi máy)
    expect(content).toMatch(/đã có sọc ngay lúc bàn giao.*cam kết giao đúng mô tả/s);
  });
});
