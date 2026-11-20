import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('data/tkc_tech_dev.db');
db.exec(`
  INSERT OR IGNORE INTO warranty_claims (
    id, claim_code, entitlement_id, device_id, claim_date, received_date, reported_fault, status, created_by
  ) VALUES
    (1, 'BH-0086', 1, 7, '2026-11-16', '2026-11-16', 'Pin tụt nhanh, máy tự tắt nguồn.', 'PROCESSING', 1),
    (2, 'BH-0085', 2, 8, '2026-11-16', '2026-11-16', 'Màn hình thỉnh thoảng sọc xanh góc phải, cảm ứng bình thường.', 'CHECKING', 1),
    (3, 'BH-0084', 3, 8, '2026-11-15', '2026-11-15', 'Camera góc rộng bị mờ khi zoom x3.', 'WAITING_CUSTOMER', 1),
    (4, 'BH-0083', 4, 2, '2026-11-15', '2026-11-15', 'Loa thoại nghe nhỏ, rè khi bật âm lượng lớn.', 'CHECKING', 1),
    (5, 'BH-0082', 1, 7, '2026-11-14', '2026-11-14', 'Báo pin bảo trì sau 2 tháng thay pin mới.', 'WAITING_CUSTOMER', 1),
    (6, 'BH-0081', 2, 8, '2026-11-14', '2026-11-14', 'Cắm sạc chập chờn, báo ẩm cổng sạc dù không vào nước.', 'PROCESSING', 1);
`);
console.log('Seeded claims in dev DB successfully.');

