# TKC Tech — Hệ Thống Quản Lý Bán Điện Thoại, Sửa Chữa và Bảo Hành

Hệ thống ứng dụng web chuyên dụng cho cửa hàng nhỏ **TKC Tech** (Điện thoại • Sửa chữa • Bảo hành), tích hợp quản lý kho theo từng chiếc (Serial/IMEI) và theo số lượng linh kiện, tài chính thu chi, công nợ và báo cáo lợi nhuận quản trị.

Toàn bộ ứng dụng sẵn sàng 100% cho **Demo Offline / Local**, chi phí 0đ, không phát sinh cước SMS hay OTP, bảo vệ toàn vẹn dữ liệu.

---

## 1. Thông Tin Tài Khoản & Môi Trường Demo Local

### 1.1. Ba tài khoản Quản trị viên (Quyền hạn ngang nhau, không phân cấp)
Hệ thống thiết lập đúng 3 tài khoản quản trị viên độc lập. Mọi thao tác lập phiếu, sửa đơn, ghi sổ quỹ đều lưu nhật ký kiểm toán (Audit Log) theo từng người thao tác:

| Tài khoản (Username) | Mật khẩu (Password) | Quyền hạn |
|---|---|---|
| `admin1` | `TkcTech@Admin1_2026` | Toàn quyền nghiệp vụ (Quản trị viên 1) |
| `admin2` | `TkcTech@Admin2_2026` | Toàn quyền nghiệp vụ (Quản trị viên 2) |
| `admin3` | `TkcTech@Admin3_2026` | Toàn quyền nghiệp vụ (Quản trị viên 3) |

### 1.2. Dữ liệu khách hàng mẫu để tra cứu
- **Khách hàng 1:** `0901000001` (Phạm Hoàng Nam — có cả quyền bảo hành mua máy và phiếu bảo hành linh kiện).
- **Khách hàng 2:** `0901000002` (Lê Thị Thu Thảo — có phiếu sửa chữa và bảo hành).
- **Khách hàng 3:** `0901000003` (Trần Minh Tuấn — nhiều thiết bị bảo hành).

---

## 2. Hướng Dẫn Khởi Chạy Trên Máy Local (Windows PowerShell)

> [!TIP]
> Trên môi trường Windows PowerShell, luôn sử dụng lệnh `npm.cmd` để tránh bị chặn bởi chính sách thực thi script của PowerShell.

### Bước 1: Khởi tạo database và chạy Migration
Lệnh sau áp dụng các tệp migration `0001` đến `0003` an toàn (hỗ trợ comment stripping, idempotent columns):
```powershell
npm.cmd run migrate
```

### Bước 2: Nạp dữ liệu mẫu đối soát (Seed Data)
Nạp dữ liệu chuẩn hóa, đối soát 100% dòng tiền (25.000.000đ tiền mặt + 85.000.000đ tài khoản ngân hàng), khởi tạo 15 máy tồn kho, 26 mặt hàng linh kiện/phụ kiện, 8 phiếu sửa chữa và quyền bảo hành:
```powershell
npm.cmd run seed
```

### Bước 3: Khởi chạy máy chủ phát triển
```powershell
npm.cmd run dev -- --host 127.0.0.1
```
Mở trình duyệt truy cập: **`http://127.0.0.1:5173`** hoặc **`http://localhost:5173`**

### Bước 4: Chạy kiểm thử tự động (158 bài kiểm thử)
```powershell
npm.cmd test
```
Kiểm tra bản build tĩnh sẵn sàng đóng gói:
```powershell
npm.cmd run build
```

---

## 3. Kịch Bản Demo Trọn Vẹn Quy Trình Nghiệp Vụ Cửa Hàng

### Kịch bản 1: Bán ngay (Giao máy) & Thu tiền tức thì
1. Đăng nhập vào hệ thống với tài khoản `admin1` / `TkcTech@Admin1_2026`.
2. Vào mục **Bán hàng** (`/sales`). Bấm **+ Tạo Đơn Bán Mới**.
3. Chọn khách hàng (ví dụ: *Lê Thị Thu Thảo* hoặc tạo mới), chọn điện thoại có sẵn trong kho (ví dụ: *iPhone 14 Pro 128GB*).
4. Chọn hình thức **Bán ngay (Giao máy)**, chọn phương thức thanh toán **Tiền mặt** hoặc **Chuyển khoản** đủ 100% số tiền.
5. Bấm **Xác Nhận Tạo Đơn**:
   - Hệ thống tự động xuất kho chiếc máy (`OUT_SALE`), chuyển vị trí sang `RETURNED_CUSTOMER`.
   - Ghi nhận phiếu thu quỹ vào tài khoản tương ứng, công nợ đơn bằng 0đ.
   - Trạng thái đơn đổi thành **ĐÃ THANH TOÁN** / **ĐÃ GIAO**.
   - Tự động kích hoạt quyền bảo hành điện tử chính thức và phát hành mã token tra cứu.
6. Bấm **In Phiếu / Hóa Đơn**:
   - Phiếu in A4/A5 hiển thị đầy đủ thông tin máy, bảo hành và **mã QR quét thực tế** dẫn về liên kết tra cứu trên trình duyệt di động.
   - Giá vốn máy và ghi chú nội bộ được che hoàn toàn, bảo vệ dữ liệu nhạy cảm.

### Kịch bản 2: Tra cứu bảo hành điện tử bằng Số Điện Thoại
1. Mở mục **Cổng khách hàng** trên menu bên trái -> chọn **Tra cứu bảo hành** (hoặc truy cập `http://localhost:5173/track/warranty`).
2. Ô nhập mặc định ghi rõ: **"Nhập số điện thoại của bạn"**.
3. Nhập số điện thoại khách hàng vừa mua máy hoặc số mẫu `0901000001` -> bấm **Tra cứu bảo hành**.
4. Giao diện trả về danh sách các quyền bảo hành hợp lệ:
   - Tên thiết bị, hạng mục bảo hành, ngày nhận, thời hạn bảo hành đến ngày nào, số ngày bảo hành còn lại.
   - Tuyệt đối không để lộ họ tên đầy đủ, IMEI nguyên bản hay dữ liệu giá vốn nội bộ.
5. Chuyển sang tab **Mã QR / Mã bí mật (Bổ sung)** để quét mã QR in trên hóa đơn.

### Kịch bản 3: Tiếp nhận sửa chữa & Liên hệ Zalo thủ công (0đ SMS/OTP)
1. Vào mục **Sửa chữa** (`/repairs`). Bấm **+ Tiếp Nhận Sửa Chữa**.
2. Nhập số điện thoại người mang máy đến gửi (`contact_phone`). Nếu khác chủ máy cũ, hệ thống tự động lưu số liên hệ riêng biệt.
3. Trong danh sách phiếu sửa chữa, số liên hệ `contact_phone` được ưu tiên hiển thị trước số điện thoại khách cũ.
4. Bấm nút **Gửi Zalo**:
   - Khung hội thoại soạn sẵn mẫu thông báo tiếp nhận / báo giá với đường link theo dõi chứa domain động của cửa hàng.
   - Nhân viên bấm **Sao chép nội dung** để dán sang Zalo cá nhân gửi cho khách.
   - Bấm **Đã Liên Hệ Thành Công**: hệ thống ghi nhận nhật ký liên lạc vào bảng `contact_logs` lưu trữ vĩnh viễn phục vụ đối soát.

### Kịch bản 4: Xử lý bảo hành theo thiết kế giao diện chuẩn
1. Vào mục **Bảo hành** (`/warranties`).
2. Giao diện hiển thị 4 thẻ chỉ số KPI: *Còn hiệu lực*, *Đang xử lý*, *Chờ trả khách*, *Sắp hết hạn*.
3. Bảng dữ liệu hiển thị trạng thái phân loại màu sắc: Đang xử lý (xanh lá), Chờ linh kiện (cam), Chờ trả khách (xanh dương), Đang kiểm tra (xám).
4. Chọn một phiếu để xem cột chi tiết bên phải (hình ảnh máy, IMEI 4 số cuối, tiến trình tiếp nhận, nút Cập nhật xử lý).
5. Khi xử lý bảo hành cần thay linh kiện: chọn linh kiện từ kho, hệ thống xuất kho linh kiện bảo hành đúng nguyên tắc.

### Kịch bản 5: Báo cáo tài chính & Khóa kỳ kế toán
1. Vào mục **Thu chi & Báo cáo** (`/finance`).
2. Kiểm tra **Sổ quỹ**: Số dư khớp tuyệt đối với thực tế tiền mặt và ngân hàng.
3. Xem **Báo cáo Lãi/Lỗ (P&L)**: Doanh thu ghi nhận đúng thời điểm giao máy, trừ giá vốn xuất kho và chi phí linh kiện.
4. Kiểm tra chức năng **Khóa sổ kỳ kế toán**: Kỳ đã khóa ngăn chặn mọi giao dịch hồi tố ngày cũ để bảo vệ số liệu kế toán.

---

## 4. Cấu Trúc Thư Mục Dự Án

```text
├── src/
│   ├── client/          # Giao diện người dùng React, Tailwind CSS, Lucide icons, Vite
│   │   ├── pages/       # 11 màn hình nghiệp vụ (Sales, Repairs, Warranties, Finance...)
│   │   ├── components/  # Modal, Header, Sidebar, PrintInvoice (QR Code thực tế)
│   │   └── api.ts       # Client API tự động gắn Idempotency-Key chống gửi đúp
│   ├── server/          # Backend Hono framework (Cloudflare Workers / Node Local)
│   │   ├── routes/      # Các routes quản trị và public tra cứu SĐT
│   │   └── services/    # Nghiệp vụ bán hàng nguyên tử, kho NXT, thu chi, bảo hành
│   └── domain/          # Quy tắc tính tiền VND, chuẩn hóa ngày giờ VN, giá vốn
├── migrations/          # Tệp SQL migration SQLite (0001, 0002, 0003 hardening)
├── scripts/             # migrate.ts (bộ bóc tách SQL an toàn), seed.ts (nạp dữ liệu đối soát)
├── tests/               # 39 file kiểm thử (158 test case đạt 100%)
└── README.md            # Tài liệu hướng dẫn chi tiết
```

---

## 5. Cam Kết Kỹ Thuật

- **An toàn dữ liệu:** Không xóa hay ghi đè cơ sở dữ liệu hiện có trong thư mục nếu không có yêu cầu.
- **Tính nguyên tử (ACID):** Mọi giao dịch bán ngay / giao máy / thanh toán tiền / phát hành bảo hành thực hiện trong 1 giao dịch cơ sở dữ liệu duy nhất.
- **Tiêu chuẩn UI:** Giữ nguyên 100% giao diện tiếng Việt thân thiện, rõ ràng, tối ưu hiển thị cả trên máy tính và điện thoại.
