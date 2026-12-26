# Hướng dẫn bật Chế độ Trực tuyến (Google Sheets) & Khóa 1 Thiết Bị

Hệ thống cho phép học sinh **chỉ cần nhập Tên đăng nhập (không cần mật khẩu)** do cô cấp, và **tự động khóa cứng mỗi tên đăng nhập vào đúng 1 thiết bị duy nhất** ngay lần đăng nhập đầu tiên.

> **Lưu ý quan trọng:** Để tính năng khóa 1 thiết bị hoạt động giữa các điện thoại/máy tính khác nhau của cả lớp, cô hãy kết nối với **Google Sheets** theo 4 bước miễn phí dưới đây (mất ~3 phút).

### Bước 1: Tạo Google Sheet mới
1. Vào [sheets.new](https://sheets.new) để tạo bảng tính Google mới (VD: `Toan 11 - Co Mong`).
2. Trên thanh menu, chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.

### Bước 2: Dán mã nguồn
1. Xóa hết nội dung mẫu trong khung `Code.gs`.
2. Mở file `google-apps-script.gs` trong thư mục dự án, copy toàn bộ và dán vào `Code.gs`, rồi bấm **Lưu (Ctrl + S)**.

### Bước 3: Triển khai thành Web App
1. Bấm **Triển khai (Deploy)** → **Tùy chọn triển khai mới (New deployment)**.
2. Chọn loại **Ứng dụng web (Web app)**:
   - **Thực thi với tư cách (Execute as):** `Tôi (Me)`
   - **Ai có quyền truy cập (Who has access):** `Bất kỳ ai (Anyone)`
3. Bấm **Triển khai (Deploy)** → cấp quyền → copy **URL ứng dụng web** (`https://script.google.com/macros/s/.../exec`).

### Bước 4: Gắn link vào `admin.html` & phát cho cả lớp
1. Mở **`admin.html`** (mật khẩu mặc định `admin123`) → tab **☁️ Google Sheets & Bảo mật**.
2. Dán URL `.../exec` → bấm **🔌 Kiểm tra & Kết nối**.
3. Bấm **⬇ Tải file `shared-config.js`** chép đè vào thư mục chứa các file HTML.

### Cách quản lý thiết bị học sinh
- Trong sheet **`TaiKhoan`** (hoặc tab **👥 Tài khoản Học sinh** của `admin.html`), mỗi em có các cột: `username`, `name`, `className`, `active`, `boundDeviceId`, `boundDeviceInfo`, `boundAt`.
- Em nào đăng nhập lần đầu, hệ thống tự ghi mã thiết bị của em đó vào `boundDeviceId`. Mọi thiết bị khác nhập cùng mã sẽ bị **từ chối ngay lập tức**.
- Nếu học sinh đổi điện thoại hoặc bị mất máy, cô chỉ cần bấm **🔓 Gỡ thiết bị** trên dòng của em đó trong `admin.html` (hoặc xóa trống ô `boundDeviceId` trong Google Sheets) để em đăng nhập lại trên máy mới.
