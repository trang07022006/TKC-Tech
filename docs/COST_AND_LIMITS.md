# TKC Tech - Hạn Mức Miễn Phí, Dung Lượng & Kiểm Soát Chi Phí (COST_AND_LIMITS.md)

**Ngày cập nhật:** 16/11/2026  
**Mục đích:** Đặc tả chi tiết các hạn mức miễn phí (Free Tier) của Cloudflare Workers, Cloudflare D1, tính toán sức chịu tải thực tế cho cửa hàng TKC Tech, cam kết chi phí 0đ và cơ chế ngăn chặn rủi ro phát sinh cước ngoài ý muốn.

---

## 1. Bảng Hạn Mức Nền Tảng Cloudflare Free Tier

TKC Tech được thiết kế và đóng gói để vận hành trọn vẹn trong gói miễn phí không cần thẻ tín dụng của Cloudflare.

| Thông Số / Dịch Vụ | Hạn Mức Gói Miễn Phí (Free Tier) | Mức Sử Dụng Thực Tế Ước Tính (Shop 1 Cửa Hàng) | Tỷ Lệ Chiếm Dụng | Trạng Thái An Toàn |
|---|---|---|---|---|
| **Workers: Số lượng Request** | 100.000 requests / ngày (reset lúc 00:00 UTC) | 1.000 – 3.000 requests / ngày (3 nhân viên + 100 khách tra cứu) | ~1% – 3% | Rất an toàn (dư 97%) |
| **Workers: CPU Time / Request** | Tối đa 10 ms CPU time / request | ~0.8 ms – 2.5 ms CPU time (Hono tối ưu hóa, chuẩn bị query nhẹ) | 8% – 25% | Đạt chuẩn hiệu năng cao |
| **Workers: Bộ nhớ RAM** | 128 MB RAM / isolate | ~15 MB – 25 MB RAM khi xử lý batch | ~15% | Không rò rỉ bộ nhớ |
| **D1: Dung lượng lưu trữ** | 500 MB (tối đa tới 5 GB theo cụm vùng D1) | ~10 MB / năm đầu; tăng ~8 MB / năm | < 2% sau năm 1 | Đủ cho 20–50 năm vận hành |
| **D1: Lượt đọc hàng (Rows Read)** | 5.000.000 rows read / ngày | 10.000 – 50.000 rows read / ngày | < 1% | Rất an toàn |
| **D1: Lượt ghi hàng (Rows Written)** | 100.000 rows written / ngày | 150 – 500 rows written / ngày | < 0.5% | Rất an toàn |
| **D1: Khôi phục Time Travel** | Tự động lưu vết Point-in-time 7 ngày | Đi kèm miễn phí trong D1 engine | 100% khả dụng | Hỗ trợ rollback tức thì |
| **Băng thông (Data Egress)** | Miễn phí không giới hạn (Unmetered Egress) | ~2 – 5 GB / tháng (chủ yếu JSON và giao diện nén Gzip/Brotli) | 0% chi phí | Không phụ phí lưu lượng |
| **Chứng chỉ SSL / HTTPS** | Tự động cấp phát Universal SSL miễn phí | Áp dụng cho tên miền chính và tên miền con | 100% tự động | Luôn mã hóa TLS 1.3 |

---

## 2. Ước Tính Dung Lượng Dữ Liệu Thực Tế Cho TKC Tech

Mô hình hoạt động tiêu biểu của một cửa hàng nhỏ chuyên bán lẻ điện thoại, sửa chữa và bảo hành (3 nhân viên):

### 2.1. Tần suất nghiệp vụ dự kiến hàng năm
- **Bán hàng & Đổi trả:** ~150 – 200 máy / tháng ≈ 2.000 đơn hàng / năm.
- **Tiếp nhận & Sửa chữa:** ~100 – 150 máy / tháng ≈ 1.500 phiếu sửa / năm.
- **Bảo hành:** ~30 – 50 lượt xử lý / tháng ≈ 500 lượt bảo hành / năm.
- **Thu chi & Giao dịch quỹ:** ~20 giao dịch / ngày ≈ 7.000 dòng thu chi / năm.
- **Nhật ký kiểm toán (Audit Logs):** ~50 – 80 thao tác / ngày ≈ 25.000 dòng log / năm.

### 2.2. Tính toán kích thước bản ghi trên SQLite
- Bảng đơn hàng (`orders` + `order_lines`): ~300 bytes / đơn → 2.000 đơn ≈ **0.6 MB / năm**.
- Bảng sửa chữa (`repair_tickets` + `repair_quotes` + `repair_parts_used`): ~500 bytes / phiếu → 1.500 phiếu ≈ **0.75 MB / năm**.
- Bảng bảo hành (`warranty_entitlements` + `warranty_claims`): ~350 bytes / phiếu ≈ **0.35 MB / năm**.
- Sổ kho (`inventory_ledger` + `devices` + `items`): ~250 bytes / dòng ≈ **2.5 MB / năm**.
- Sổ quỹ & công nợ (`cash_transactions` + `debt_records`): ~200 bytes / dòng ≈ **1.5 MB / năm**.
- Nhật ký hệ thống (`audit_logs`): ~180 bytes / dòng ≈ **4.5 MB / năm**.
- **Tổng dung lượng tăng thêm hàng năm:** **~10.2 MB / năm** (đã bao gồm các B-tree index SQLite).

> [!TIP]
> **Khả năng đáp ứng:**  
> Với giới hạn 500 MB của Cloudflare D1 gói miễn phí, hệ thống TKC Tech có thể lưu trữ liên tục **gần 50 năm dữ liệu** mà không cần thanh toán thêm chi phí lưu trữ cơ sở dữ liệu.

---

## 3. Cơ Chế Giới Hạn Tần Suất Tra Cứu (Rate Limiting) & Bảo Vệ Dữ Liệu

Trang tra cứu bảo hành và theo dõi sửa chữa công khai lấy **Số điện thoại** làm phương thức tra cứu chính nhằm tạo sự tiện lợi tối đa cho khách hàng (không yêu cầu mật khẩu, OTP hay SMS). Để bảo vệ thông tin và tránh bị bot quét số điện thoại:

### 3.1. Thuật toán Sliding Window Rate Limit
- **Ngưỡng kiểm soát:** Tối đa **10 lượt tra cứu trong 15 phút** cho mỗi địa chỉ IP / số điện thoại.
- **Phản hồi khi vượt ngưỡng:** Trả mã lỗi `HTTP 429 Too Many Requests` chuẩn RFC 9457 Problem Details:
  ```json
  {
    "type": "https://api.tkctech.vn/errors/rate-limit-exceeded",
    "title": "Quá giới hạn tra cứu",
    "status": 429,
    "detail": "Bạn đã vượt quá giới hạn tra cứu (10 lần / 15 phút). Vui lòng thử lại sau.",
    "retry_after_seconds": 900
  }
  ```
- **Bộ nhớ đệm:** Lưu vết sliding-window trong bộ nhớ cache Worker, tự động xóa sạch khi hết cửa sổ thời gian. Không tiêu tốn dung lượng ghi D1.

### 3.2. Che dấu thông tin cá nhân (PII Masking)
- Tuyệt đối không trả về: Họ tên đầy đủ, địa chỉ nhà, IMEI đầy đủ (chỉ hiển thị 4 số cuối: `**** 8421`), chi phí nhập linh kiện, giá vốn máy, hoặc ghi chú kỹ thuật nội bộ.
- DTO phản hồi công khai chỉ chứa:
  - Thiết bị: Hãng, Model, Màu sắc, 4 số cuối IMEI.
  - Hạng mục bảo hành / dịch vụ sửa chữa.
  - Ngày tiếp nhận, ngày hết hạn bảo hành, ngày hẹn trả dự kiến.
  - Trạng thái hiện tại (Đang kiểm tra, Chờ linh kiện, Đã sửa xong, Đang bảo hành, Đã bàn giao).

---

## 4. Cam Kết Chi Phí 0đ & Biện Pháp Chặn Rủi Ro Phát Sinh Cước

1. **Không yêu cầu thẻ tín dụng khi khởi tạo:**  
   Toàn bộ cấu hình Cloudflare Pages, Workers và D1 ban đầu có thể tạo trên tài khoản Cloudflare Free mà không cần nhập thẻ ngân hàng quốc tế, loại trừ 100% rủi ro bị trừ tiền tự động.
2. **Cơ chế Hard-Cap (Chặn cứng khi chạm ngưỡng):**  
   Trên gói miễn phí của Cloudflare, nếu vượt quá 100.000 requests/ngày, hệ thống sẽ trả về lỗi `HTTP 429` thay vì tự động chuyển sang tính tiền theo khối lượng phát sinh (Pay-as-you-go).
3. **Chi phí duy nhất phát sinh (Tùy chọn):**  
   - Tên miền website (Domain): Cửa hàng tự đăng ký tên miền quốc gia như `.vn` hoặc `.io.vn` từ các nhà đăng ký chính thức tại Việt Nam (chi phí khoảng 50.000 – 250.000 VND / năm).
   - Chi phí hạ tầng vận hành: **0 VND / tháng**.
4. **Không phụ thuộc nhà cung cấp (Zero Vendor Lock-In):**  
   Dữ liệu được lưu trữ chuẩn SQLite 3. Chức năng `Sao lưu dữ liệu` trong mục Cài đặt cho phép xuất toàn bộ cơ sở dữ liệu và nhật ký sang định dạng JSON / SQL chuẩn mở bất kỳ lúc nào để chuyển sang máy chủ cục bộ hoặc VPS nếu cần.

