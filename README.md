# Cổng Kiểm Tra & Luyện Thi Toán 11 — Cô Mộng (`v3.1-hardened`)

Hệ thống web luyện thi & kiểm tra Toán 11 trực tuyến (Zero-build HTML/CSS/Vanilla JS trên Vercel + tùy chọn Google Apps Script/Google Sheets 0 đồng).

## Liên kết chính
- **Cổng học sinh:** `index.html` (Production: https://toan11-de-kiem-tra.vercel.app)
- **Cổng quản trị giáo viên:** `admin.html` (mật khẩu mặc định lần đầu: `admin123`)
- **Trang chạy đề dùng chung:** `exam.html?id=de1` và `exam.html?id=de2` (các link cũ `de-tham-khao-toan-11-de-1.html` / `de-2.html` tự động chuyển hướng giữ nguyên tham số).

## Nâng cấp nổi bật trong bản `v3.1-hardened`
1. **Chống mất bài khi thu bài đồng loạt (`submission-sync.js`):**
   - Thêm **Random Jitter** (`0.5s – 10s`) khi tự động thu bài cuối giờ để giảm tải đồng thời lên Google Apps Script.
   - Thêm **Hàng đợi đồng bộ lại (`toan11_pending_submissions_v1`)** với Exponential Backoff (`3s → 6s → 12s → 24s`), tự động gửi lại khi có mạng (`online` event) và hiển thị thanh thông báo chờ đồng bộ trên `index.html`.
2. **Gia cố Backend (`google-apps-script.gs` — `v3.1-hardened`) & Đồng bộ giờ Server:**
   - **Idempotency:** Chống ghi trùng dòng khi học sinh hoặc Retry Queue gửi lại cùng `submission.id`.
   - **Ép cứng giới hạn lượt làm ở Backend:** Kiểm tra `maxAttempts` + `retryGrants` trực tiếp từ sheet `CauHinh` & `KetQua` (trả mã `MAX_ATTEMPTS_EXCEEDED` nếu vượt lượt).
   - **Đồng bộ đồng hồ chuẩn (`serverTime` / `getTrustedNow()`):** Chống chỉnh giờ máy học sinh để mở đề sớm hoặc kéo dài giờ đóng đề.
   - ⚠️ **Lưu ý cho Giáo viên:** Nếu cô đang dùng chế độ Trực tuyến (Google Sheets), hãy copy lại nội dung mới nhất của `google-apps-script.gs` vào Apps Script và chọn **Triển khai → Quản lý các bản triển khai → Chỉnh sửa → Phiên bản mới** để kích hoạt các tính năng bảo vệ phía máy chủ.
3. **Tối ưu Cache cho Casio fx-580VN X (`vercel.json`):**
   - Cấu hình `Cache-Control: public, max-age=31536000, immutable` riêng cho `/casio580.html` (2.84 MB) để học sinh chỉ tải 1 lần duy nhất và tái sử dụng từ bộ nhớ đệm trình duyệt.
4. **Tái cấu trúc Zero-Duplication:**
   - Tách toàn bộ dữ liệu đề sang `data/de1.json`, `data/de2.json`, tách module hình vẽ JSXGraph sang `diagrams.js`, và chạy chung qua 1 file `exam.html`. Thêm đề mới chỉ cần thêm file JSON trong `data/`.
