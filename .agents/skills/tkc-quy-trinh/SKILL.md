---
name: tkc-quy-trinh
description: Quy trình phát triển và bàn giao dự án TKC Tech. Dùng khi tiếp tục một phiên, lập kế hoạch, sửa hoặc rà soát code, kiểm thử nghiệp vụ và cập nhật hai sổ dự án.
---

# Làm việc trên TKC Tech

Các đường dẫn dưới đây tính từ thư mục chứa `package.json` của ứng dụng cửa hàng. Báo cáo cho chủ cửa hàng bằng tiếng Việt, giải thích kết quả bằng thao tác mua bán, sửa chữa hoặc bảo hành mà họ kiểm tra được.

## Nhận việc và phản biện

1. Đọc mốc bàn giao mới nhất trong `docs/so-tri-thuc/02-So-lam-viec.md`. Với quy trình cửa hàng, đọc quyết định liên quan ở `docs/so-tri-thuc/01-So-quyet-dinh.md`. Đối chiếu với mã hiện tại. Nếu công việc là sửa ứng dụng, xác định đúng ứng dụng chính hoặc bản demo tĩnh trước khi mở tệp.
2. Dùng yêu cầu mới nhất làm mục tiêu. Khi người dùng nói “làm tiếp”, tìm việc dang dở gần nhất và kiểm tra nó còn tồn tại. Nếu họ chỉ yêu cầu phân tích hoặc lên kế hoạch, bàn giao phân tích hoặc kế hoạch ở bước này.
3. Trước một lựa chọn có ảnh hưởng, tự hỏi có cách tốt hơn không. So sánh phương án thực tế nhất với cách đang định làm theo công sức, dữ liệu cũ và rủi ro cho cửa hàng. Chia việc thành các giai đoạn có kết quả quan sát được và ca nghiệm thu. Với thay đổi nhỏ, một câu mục tiêu và một phép kiểm tra là đủ.

## Sửa trên nhánh riêng

- Kiểm tra gốc kho, nhánh và phần sửa dở bằng `git rev-parse --show-toplevel`, `git branch --show-current` và `git status --short --branch`. Dùng lại nhánh đúng việc hoặc tạo nhánh riêng từ mốc ổn định. Không sửa mã trên nhánh chính. Nếu nhiều phiên chạy song song, dùng worktree và SQLite thử riêng cho từng phiên.
- Nếu thư mục hiện tại chưa có Git, tìm kho chính đã ghi trong sổ. Nếu đây là bản duy nhất, làm theo mục **Tạo mốc gốc** trong sổ làm việc trước khi chỉnh mã. Giữ dữ liệu cửa hàng, khóa và bản sao lưu ngoài lịch sử Git. Bảo toàn thay đổi dở của người khác.
- Tìm hàm, service và test hiện có trước khi viết. Một quy tắc tính tiền, tồn hoặc hạn bảo hành nên có một nơi chịu trách nhiệm. Giữ tệp mã viết tay mới trong giới hạn 500 dòng. Với tệp cũ quá ngưỡng mà tác vụ cần sửa, xác định phần có thể tách theo trách nhiệm, bảo toàn luồng gọi và ghi việc còn dở nếu chưa tách hết trong phạm vi tác vụ.

## Kiểm thử và bàn giao

- Chạy ca kiểm thử liên quan trên dữ liệu giả. Khi thay đổi mã ứng dụng, kiểm tra bản build và chạy bộ test hồi quy phù hợp trước khi đề xuất gộp. Trên Windows, dự án có `npm.cmd test` và `npm.cmd run build`. Tra `package.json` nếu các lệnh đã thay đổi.
- Chọn phép kiểm tra theo tác động. Bán ngay cần đối chiếu tiền, kho, nợ và quyền bảo hành của cùng một đơn. Sửa ngày hết hạn cần thử ngày cuối và ngày kế tiếp. Thay mẫu in cần kiểm tra khổ giấy và QR. Ghi rõ phép thử nào chỉ chạy qua API, phép thử nào đã chạy trên giao diện hoặc giấy thật.
- Sau mỗi mốc có ý nghĩa, cập nhật `docs/so-tri-thuc/02-So-lam-viec.md` với nhánh hoặc commit hiện có, tệp đã đổi, kết quả thực đo, việc còn vướng và bước tiếp theo. Cập nhật sơ đồ khi đổi đường đi giữa màn hình, API và dữ liệu. Ghi quy tắc dài hạn vào `01-So-quyet-dinh.md` khi chủ cửa hàng chốt. Các ý tưởng đang bàn giữ trạng thái đề xuất.
- Trước khi gộp, xem diff và kết quả kiểm thử. Nếu yêu cầu chỉ là sửa hoặc rà soát local, bàn giao trên nhánh đang làm. Việc đưa mã lên kho từ xa, gộp vào nhánh chính hoặc xuất bản demo tuân theo phạm vi người dùng giao.
