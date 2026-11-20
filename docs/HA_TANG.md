# TKC Tech - Đánh Giá Nền Tảng Hạ Tầng và Chi Phí Vận Hành (HA_TANG.md)

**Ngày kiểm tra & xác minh:** 14/11/2026  
**Mục tiêu:** Xác định giải pháp hạ tầng tối ưu chi phí (tiệm cận 0đ trong hạn mức), đảm bảo tính toàn vẹn dữ liệu, giao dịch nguyên tử, hoạt động ổn định và tuân thủ điều khoản thương mại.

---

## 1. So Sánh và Lựa Chọn Các Nền Tảng Khả Thi

| Tiêu Chí | Phương Án Được Chọn:<br>**Cloudflare Workers + D1** | Phương Án Loại Bỏ 1:<br>**Vercel (Gói Hobby)** | Phương Án Loại Bỏ 2:<br>**Supabase (Gói Free)** |
|---|---|---|---|
| **Điều kiện sử dụng thương mại** | ✅ **Cho phép thương mại** trên gói Free (Terms of Service Cloudflare không cấm dùng cho hoạt động kinh doanh quy mô nhỏ). | ❌ **Cấm sử dụng thương mại:** Điều khoản Vercel Hobby quy định rõ chỉ dành cho mục đích cá nhân, phi thương mại (Personal / Non-commercial use). | ⚠️ Cho phép thương mại nhưng có nhiều giới hạn kỹ thuật ở gói Free. |
| **Cơ chế tạm dừng (Hibernation / Inactivity Pause)** | ✅ **Không bao giờ bị tạm dừng:** Workers và D1 luôn ở trạng thái sẵn sàng, không bị "ngủ đông" sau chu kỳ không truy cập. | ✅ Không ngủ đông đối với static / serverless cơ bản. | ❌ **Nguy cơ tạm dừng:** Supabase Free tự động pause dự án sau 1 tuần không có truy cập API, gây gián đoạn nghiêm trọng khi khách quét QR tra cứu. |
| **Hạn mức tài nguyên miễn phí (Free Tier Limits)** | - Workers: 100.000 requests/ngày.<br>- D1: 5.000.000 hàng đọc/ngày, 100.000 hàng ghi/ngày.<br>- Dung lượng D1: 5 GB.<br>- Băng thông Cloudflare: Không giới hạn (unmetered). | - Vercel Hobby: 100GB bandwidth, giới hạn function execution time. | - Database: 500 MB storage.<br>- Egress: 2 GB/tháng.<br>- Tạm dừng sau 7 ngày không active. |
| **Giao dịch nguyên tử (Atomic Transactions)** | ✅ Hỗ trợ **`db.batch([stmt1, stmt2, ...])`**: Thực thi toàn bộ câu lệnh trong một SQLite transaction duy nhất. Đảm bảo tính ACID tại edge. | Phụ thuộc database bên ngoài kết nối tới. | ✅ Hỗ trợ PostgreSQL ACID transactions & RPC functions. |
| **Cơ chế sao lưu & Phục hồi (Backup & Restore)** | ✅ Hỗ trợ sao lưu Time Travel (lưu vết thay đổi) + lệnh export SQL toàn bộ dữ liệu qua `wrangler d1 export` hoặc script API tự động lưu trữ định kỳ. | N/A (chỉ là hosting, không có DB tích hợp). | ⚠️ Gói Free chỉ giữ 7 ngày sao lưu tự động và không hỗ trợ khôi phục Point-in-time trực tiếp qua giao diện nếu không nâng cấp Pro ($25/tháng). |
| **Chi phí khi vượt hạn mức** | Workers Paid: $5/tháng (nếu cửa hàng mở rộng quy mô lớn vượt 100k requests/ngày). | Phải nâng lên Vercel Pro ($20/user/tháng). | Phải nâng lên Supabase Pro ($25/tháng). |

---

## 2. Kết Luận Lựa Chọn Kỹ Thuật

1. **Lý do chọn Cloudflare Workers + Cloudflare D1:**
   - Hoàn toàn hợp pháp về mặt thương mại cho cửa hàng TKC Tech mà không mất chi phí cố định ban đầu.
   - Không bị rủi ro tạm dừng database như Supabase Free.
   - Hạn mức 5 triệu lượt đọc và 100.000 lượt ghi mỗi ngày của D1 là dư dả cho quy mô 1 cửa hàng nhỏ (với 3 nhân sự và vài trăm lượt khách/ngày, lưu lượng thực tế ước tính < 2.000 ghi/ngày).
   - D1 chạy SQLite engine đồng nhất giữa môi trường dev cục bộ (`miniflare` / local SQLite) và production trên Cloudflare Edge.
2. **Chi phí dự kiến thực tế cho cửa hàng:**
   - **Hạ tầng máy chủ & cơ sở dữ liệu:** 0 VND/tháng (nằm trọn trong Free tier Cloudflare).
   - **Tên miền website:** Dự kiến ~50.000 - 150.000 VND/năm (ví dụ tên miền quốc gia `.io.vn` hoặc `.vn` giá rẻ; phí gia hạn hàng năm thấp).
   - **Lưu trữ ảnh hiện trạng:** Tận dụng Cloudflare R2 Free Tier (10 GB miễn phí/tháng, 10M lượt đọc Class B/tháng) hoặc nén ảnh tối ưu lưu dạng attachment.
   - **Dịch vụ SMS / Zalo:** 0 VND (hệ thống sử dụng cơ chế soạn sẵn nội dung để người dùng tự gửi bằng Zalo cá nhân).

---

## 3. Tài Liệu Tham Khảo và Liên Kết Kiểm Tra

- Cloudflare Workers Limits & Pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Cloudflare D1 Limits & Batch API: https://developers.cloudflare.com/d1/platform/limits/
- Cloudflare D1 Client API (`db.batch`): https://developers.cloudflare.com/d1/build-with-d1/d1-client-api/#dbbatch
- Vercel Terms of Service (Section 5.3 - Hobby non-commercial restriction): https://vercel.com/terms
- Supabase Project Pausing Policy: https://supabase.com/docs/guides/platform/pausing

