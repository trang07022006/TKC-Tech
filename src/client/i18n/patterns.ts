// Dynamic pattern translator for counts, dates, units, seed items & status messages
export interface PatternRule {
  regex: RegExp;
  en: string | ((...args: string[]) => string);
  zhTw: string | ((...args: string[]) => string);
}

export const PATTERN_RULES: PatternRule[] = [
  // Counts + Vietnamese units
  { regex: /^(\d+)\s+máy$/i, en: '$1 units', zhTw: '$1 台' },
  { regex: /^(\d+)\s+phiếu$/i, en: '$1 tickets', zhTw: '$1 單' },
  { regex: /^(\d+)\s+hồ sơ$/i, en: '$1 claims', zhTw: '$1 件' },
  { regex: /^(\d+)\s+đơn$/i, en: '$1 orders', zhTw: '$1 單' },
  { regex: /^(\d+)\s+đối tác$/i, en: '$1 partners', zhTw: '$1 位聯絡人' },
  { regex: /^(\d+)\s+bảo hành sắp hết hạn$/i, en: '$1 warranties expiring soon', zhTw: '$1 筆保固即將到期' },
  { regex: /^\(?Còn\s+(\d+)\s+ngày\)?$/i, en: '($1 days left)', zhTw: '（剩餘 $1 天）' },
  { regex: /^cho số\s+(.+)$/i, en: 'for $1', zhTw: '（電話：$1）' },

  // Pagination & Table Summaries
  {
    regex: /^Trang\s+(\d+)\s*\/\s*(\d+)$/i,
    en: 'Page $1 / $2',
    zhTw: '第 $1 / $2 頁',
  },
  {
    regex: /^Hiển thị\s+([\d–-]+)\s+trong\s+(\d+)\s+phiếu$/i,
    en: 'Showing $1 of $2 tickets',
    zhTw: '顯示第 $1 筆，共 $2 筆',
  },
  {
    regex: /^Tất cả đối tác\s*\((\d+)\)$/i,
    en: 'All Partners ($1)',
    zhTw: '全部聯絡人 ($1)',
  },
  {
    regex: /^Điện thoại\s*\((\d+)\)$/i,
    en: 'Phones ($1)',
    zhTw: '手機 ($1)',
  },
  {
    regex: /^Linh kiện\s*&\s*Phụ kiện\s*\((\d+)\)$/i,
    en: 'Parts & Accessories ($1)',
    zhTw: '零件與配件 ($1)',
  },
  {
    regex: /^Linh Kiện\s*\((.+)\)$/i,
    en: 'Parts ($1)',
    zhTw: '維修零件 ($1)',
  },
  {
    regex: /^Nhập Xuất Tồn\s*\((.+)\)$/i,
    en: 'Stock Ledger ($1)',
    zhTw: '進銷存 ($1)',
  },
  {
    regex: /^Công Nợ\s*\((.+)\)$/i,
    en: 'Balances ($1)',
    zhTw: '往來帳款 ($1)',
  },

  // Dates & Periods
  {
    regex: /^Tháng\s+(\d{1,2})\s*[,/]\s*(\d{4})$/i,
    en: 'Month $1/$2',
    zhTw: '$2 年 $1 月',
  },
  {
    regex: /^Kỳ báo cáo:\s*Tháng\s+(\d{1,2})\/(\d{4})$/i,
    en: 'Reporting Period: $1/$2',
    zhTw: '報表期間：$2 年 $1 月',
  },
  {
    regex: /^Lãi gộp:\s*(.+)$/i,
    en: 'Gross Profit: $1',
    zhTw: '毛利：$1',
  },
  {
    regex: /^Biên lãi gộp:\s*(.+)$/i,
    en: 'Gross Margin: $1',
    zhTw: '毛利率：$1',
  },
  {
    regex: /^(\d+\/\d+)\s+bảng khớp 100%$/i,
    en: '$1 tables 100% matched',
    zhTw: '$1 張資料表 100% 吻合',
  },
  {
    regex: /^(\d+\/\d+)\s+chỉ mục đối soát khớp tuyệt đối.*$/i,
    en: '$1 reconciliation checks matched ($0 variance)',
    zhTw: '$1 項核對指標完全吻合（NT$0 差異）',
  },
  {
    regex: /^Đã chuyển\s+(.+?)\s+giữa 2 tài khoản quỹ thành công\s*\(Không ảnh hưởng P&L\)\.?$/i,
    en: 'Successfully transferred $1 between fund accounts (P&L neutral).',
    zhTw: '已成功於兩個資金帳戶間轉帳 $1（不影響損益）。',
  },
  {
    regex: /^Đã ghi nhận thanh toán công nợ\s+(.+?)\s+thành công!?$/i,
    en: 'Successfully recorded debt payment of $1!',
    zhTw: '已成功登錄帳款收付 $1！',
  },
  {
    regex: /^Đã tạo phiếu nhập kho mua hàng thành công!\s*Tổng tiền:\s*(.+)$/i,
    en: 'Stock purchase receipt created! Total: $1',
    zhTw: '已成功建立採購入庫單！總金額：$1',
  },

  // Seed / Sample Repair & Part Names
  {
    regex: /^Tồn phần mềm:\s*(\d+)$/i,
    en: 'System stock: $1',
    zhTw: '帳面庫存：$1',
  },
  {
    regex: /^IMEI:\s*Chưa gán$/i,
    en: 'IMEI: Unassigned',
    zhTw: 'IMEI：尚未登錄',
  },
  {
    regex: /^Màn hình\s+(.+?)\s+GX OLED$/i,
    en: '$1 GX OLED Display',
    zhTw: '$1 GX OLED 螢幕',
  },
  {
    regex: /^Màn hình\s+(.+?)\s+Zin 120Hz$/i,
    en: '$1 120Hz Original Display',
    zhTw: '$1 原廠 120Hz 螢幕',
  },
  {
    regex: /^Màn hình\s+(.+?)\s+Zin máy$/i,
    en: '$1 Original Pull Display',
    zhTw: '$1 原機螢幕',
  },
  {
    regex: /^Pin\s+(.+?)\s+Dung lượng cao\s*\(New\)$/i,
    en: '$1 High-Capacity Battery (New)',
    zhTw: '$1 高容量電池（全新）',
  },
  {
    regex: /^Pin\s+(.+?)\s+Zin bóc máy\s*\((.+)\)$/i,
    en: '$1 Original Pull Battery ($2)',
    zhTw: '$1 原廠拆機電池 ($2)',
  },
  {
    regex: /^Pin\s+(.+?)\s+Deji\s*\(New\)$/i,
    en: '$1 Deji Battery (New)',
    zhTw: '$1 Deji 電池（全新）',
  },
  {
    regex: /^Pin\s+([^()]+?)\s*\(New\)$/i,
    en: '$1 Battery (New)',
    zhTw: '$1 電池（全新）',
  },
  {
    regex: /^Lỗi kiểm tra mẫu ticket\s*#([\d.]+)$/i,
    en: 'Sample inspection fault #$1',
    zhTw: '測試範例故障項目 #$1',
  },
  {
    regex: /^Quản trị viên\s*\((.+)\)$/i,
    en: 'Admin ($1)',
    zhTw: '管理員 ($1)',
  },
  {
    regex: /^Màn hình\s+(.+?)\s+Zin bóc máy$/i,
    en: '$1 Original Pull Display',
    zhTw: '$1 原廠拆機螢幕',
  },
  {
    regex: /^Màn hình\s+(.+?)\s+Zin ép kính$/i,
    en: '$1 Refurbished Glass Original Display',
    zhTw: '$1 原廠壓玻璃螢幕',
  },
  {
    regex: /^Màn hình\s+(.+?)\s+Zin(.*)$/i,
    en: '$1 Original Display$2',
    zhTw: '$1 原廠螢幕$2',
  },
  {
    regex: /^Màn hình\s+(.+)$/i,
    en: '$1 Display',
    zhTw: '$1 螢幕總成',
  },
  {
    regex: /^Cáp chân sạc\s+(.+)$/i,
    en: '$1 Charging Port Flex',
    zhTw: '$1 尾插充電排線',
  },
  {
    regex: /^Cụm Camera sau\s+(.+)$/i,
    en: '$1 Rear Camera Module',
    zhTw: '$1 後置相機模組',
  },
  {
    regex: /^Cụm Loa chuông\s+(.+)$/i,
    en: '$1 Loud Speaker Module',
    zhTw: '$1 響鈴喇叭模組',
  },
  {
    regex: /^Loa trong \/ Cảm biến\s+(.+)$/i,
    en: '$1 Earpiece / Sensor Flex',
    zhTw: '$1 聽筒／感應排線',
  },
  {
    regex: /^Cục rung Taptic Engine\s+(.+)$/i,
    en: '$1 Taptic Engine',
    zhTw: '$1 震動器模組',
  },
  {
    regex: /^Vỏ sườn\s+(.+?)\s+Xanh Navy\s+(.+)$/i,
    en: '$1 Navy Housing Frame $2',
    zhTw: '$1 海軍藍中框外殼 $2',
  },
  {
    regex: /^Củ sạc nhanh\s+(.+)$/i,
    en: 'Fast Charger $1',
    zhTw: '快充充電器 $1',
  },
  {
    regex: /^Cáp sạc\s+(.+)$/i,
    en: 'Charging Cable $1',
    zhTw: '充電線 $1',
  },
  {
    regex: /^Kính cường lực\s+(.+)$/i,
    en: 'Tempered Glass $1',
    zhTw: '鋼化保護貼 $1',
  },
  {
    regex: /^Tai nghe\s+(.+?)\s+chính hãng$/i,
    en: 'Genuine $1 Earphones',
    zhTw: '原廠 $1 耳機',
  },
  {
    regex: /^Ốp lưng trong suốt hỗ trợ MagSafe$/i,
    en: 'Clear MagSafe Case',
    zhTw: 'MagSafe 透明防摔手機殼',
  },
  {
    regex: /^Sạc dự phòng\s+(.+)$/i,
    en: 'Power Bank $1',
    zhTw: '行動電源 $1',
  },
  {
    regex: /^KHÁCH ĐÃ KHỬ NHẬN DẠNG(.*)$/i,
    en: 'ANONYMIZED CUSTOMER$1',
    zhTw: '已去識別化客戶$1',
  },
  {
    regex: /^(.+)\s+trên hệ thống$/i,
    en: '$1 on system',
    zhTw: '系統操作：$1',
  },
  {
    regex: /^Xuất bán máy đơn\s+(.+)$/i,
    en: 'Sales Order Issue $1',
    zhTw: '銷售單出貨 $1',
  },
  {
    regex: /^Bàn Giao Máy & Thu Đủ Tiền\s*\((.+)\)$/i,
    en: 'Hand Over & Collect Balance ($1)',
    zhTw: '交機並結清尾款 ($1)',
  },
  {
    regex: /^Bàn Giao Máy & Thu Phí\s*\((.+)\)$/i,
    en: 'Return Device & Collect Fee ($1)',
    zhTw: '完修交機與收款 ($1)',
  },
  {
    regex: /^Trả Hàng & Hoàn Tiền\s*\((.+)\)$/i,
    en: 'Sales Return & Refund ($1)',
    zhTw: '退貨與退款處理 ($1)',
  },
  {
    regex: /^Xuất Linh Kiện Sửa Chữa\s*\((.+)\)$/i,
    en: 'Issue Repair Parts ($1)',
    zhTw: '領用維修零件 ($1)',
  },
  {
    regex: /^Cập Nhật Trạng Thái Xử Lý\s*\((.+)\)$/i,
    en: 'Update Claim Status ($1)',
    zhTw: '更新保固處理進度 ($1)',
  },
  {
    regex: /^Đổi Mật Khẩu Quản Trị\s*\((.+)\)$/i,
    en: 'Change Admin Password ($1)',
    zhTw: '變更管理員密碼 ($1)',
  },
  {
    regex: /^Chọn máy cần theo dõi\s*\((\d+)\s*thiết bị\):?$/i,
    en: 'Select device to view ($1 devices):',
    zhTw: '選擇欲查看之送修裝置（共 $1 台）：',
  },
];
