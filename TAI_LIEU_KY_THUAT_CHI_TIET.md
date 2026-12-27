# BẢN ĐẶC TẢ KỸ THUẬT CHI TIẾT — HỆ THỐNG CỔNG KIỂM TRA & LUYỆN THI TOÁN 11 (CÔ MỘNG)

> **Mục đích tài liệu:** Tài liệu kỹ thuật đầy đủ (Technical Architecture & Deep-Dive Specification) mô tả toàn bộ thiết kế hiện tại, giao thức nội bộ, cấu trúc dữ liệu, cơ chế chống gian lận, phân tích điểm yếu bảo mật / giới hạn tải (Threat Model & Bottlenecks) và đề xuất lộ trình nâng cấp v4 — sẵn sàng để gửi cho **Gemini Pro** (hoặc đội ngũ kỹ sư) phản biện, kiểm toán bảo mật và tối ưu kiến trúc chuyên sâu.
>
> - **Phiên bản hệ thống:** `v3-proctor` (Commit `main`: `ab46271` trên GitHub `vynguyen-gif/toan11-de-kiem-tra`)
> - **Production URL:** https://toan11-de-kiem-tra.vercel.app (Admin: https://toan11-de-kiem-tra.vercel.app/admin.html)
> - **Kiến trúc triển khai:** Zero-build Static Web App (HTML/CSS/Vanilla JS) trên **Vercel Edge CDN** + Optional Serverless Backend trên **Google Apps Script + Google Sheets**.

---

## 1. Tổng quan Hệ thống & Triết lý Kiến trúc

Hệ thống phục vụ tổ chức luyện tập và kiểm tra trực tuyến môn Toán 11 (theo cấu trúc đề mới của Bộ GD&ĐT gồm 4 phần: 12 câu TN nhiều lựa chọn, 2 câu Đúng/Sai, 4 câu Trả lời ngắn, 4 câu Tự luận quy đổi trả lời ngắn — tổng 22 câu / 10 điểm), ưu tiên **tối giản thao tác cho học sinh THPT trên điện thoại** và **triển khai 0 đồng (zero-cost) cho giáo viên**.

### Hai chế độ vận hành song song (Dual-Mode)
1. **Chế độ Nội bộ (Offline / Local-first):** Khi `window.PORTAL_ONLINE_API_URL === ""` trong `shared-config.js`, toàn bộ cấu hình, tài khoản học sinh, trạng thái làm bài và bảng điểm lưu trên `localStorage` của trình duyệt (dùng để chạy thử, dạy trực tiếp trên 1 máy hoặc kiểm thử nhanh).
2. **Chế độ Trực tuyến (Online / Google Sheets Serverless):** Khi giáo viên dán Web App URL (`.../exec`) của `google-apps-script.gs` vào `admin.html` và cập nhật `shared-config.js`, mọi thiết bị học sinh đồng bộ tập trung về 1 Google Sheet duy nhất (tài khoản, khóa thiết bị, cấu hình phòng thi, giám sát, bảng điểm và chi tiết 22 câu).

---

## 2. Kiểm kê Mã nguồn & Chính sách Cache (`Repository Inventory`)

| Tệp | Kích thước | Số dòng | Vai trò kỹ thuật | Cache Header (`vercel.json`) |
|---|---:|---:|---|---|
| `index.html` | 41.2 KB | 974 | Cổng học sinh tối giản: đăng nhập không mật khẩu + khóa 1 thiết bị, tab `Đề 1`/`Đề 2`/`Điểm`, quản lý đa `iframe` cache, máy tính Casio nổi, chuyển tiếp sự kiện giám sát | `no-cache` |
| `admin.html` | 122.0 KB | 2,319 | Cổng quản trị giáo viên (5 tab): cấu hình phòng thi, công tắc giám sát chặt chẽ, hẹn giờ mở/đóng đề, quản lý mã HS & gỡ khóa thiết bị, kết quả + xem bài 22 câu + phân tích câu hay sai, bảng đáp án MathJax, kết nối Google Sheets | `no-cache` |
| `exam-proctor.js` | 37.7 KB | 893 | Module giám sát dùng chung: nội quy bắt đầu, đếm chuyển tab/rời cửa sổ, tự thu bài, Fullscreen guard (tự bỏ qua iOS), chống copy/phím tắt, watermark SVG chéo, khóa tạm dừng đồng hồ, giới hạn lượt làm, ẩn đáp án sau nộp, hẹn giờ mở/đóng đề, sinh mảng chi tiết 22 câu chuẩn hóa | `no-cache` |
| `de-tham-khao-toan-11-de-1.html` | 143.6 KB | 3,350 | Đề kiểm tra 1 (22 câu, MathJax v3, trộn câu & trộn đáp án, chế độ tập trung từng câu, mục lục dọc siêu gọn bên trái, tích hợp `exam-proctor.js`) | `no-cache` |
| `de-tham-khao-toan-11-de-2.html` | 155.9 KB | 3,292 | Đề kiểm tra 2 (22 câu + 4 hình vẽ hình học/đồ thị động **JSXGraph** nạp lười & co giãn theo màn hình) | `no-cache` |
| `casio580.html` | 2,841.4 KB | 22,951 | Giả lập máy tính **Casio fx-580VN X** độc lập (nhúng 5 skin SVG base64 đã tùy biến nhãn `Cô Mộng`), nạp lười qua `iframe` (`?v=3`) khi học sinh bấm nút `🧮 Casio` | Mặc định CDN |
| `google-apps-script.gs` | 14.0 KB | 372 | Backend serverless (`v3-proctor`) chạy trên Google Apps Script, quản lý 3 sheet (`TaiKhoan`, `KetQua`, `CauHinh`) với khóa đồng thời `LockService` | Không public runtime |
| `shared-config.js` | 0.6 KB | 9 | Khai báo toàn cục `window.PORTAL_ONLINE_API_URL` dùng chung cho toàn bộ trang | `no-cache, no-store, must-revalidate` |
| `vercel.json` | 0.5 KB | 24 | Khai báo `Cache-Control` cho `shared-config.js`, `exam-proctor.js` và `*.html` | Config deploy |
| `HUONG_DAN_GOOGLE_SHEETS.md` | 2.5 KB | 31 | Tài liệu hướng dẫn 4 bước cài đặt Apps Script Web App cho giáo viên | Static |
| `README.md` | 1.0 KB | 11 | Mô tả nhanh dự án & đường dẫn | Static |

---

## 3. Kiến trúc Tổng thể & Luồng Tương tác

### 3.1 Sơ đồ Kiến trúc Thành phần

```mermaid
flowchart TD
    subgraph ClientStudent["Trình duyệt Học sinh (Mobile / Desktop)"]
        IDX["index.html (Top Window Shell)"]
        CASIO["casio580.html (Floating iframe)"]
        HOST["#exam-frames-host (Cached Exam iframes)"]
        DE1["de-tham-khao-toan-11-de-1.html?embed=1&v=9"]
        DE2["de-tham-khao-toan-11-de-2.html?embed=1&v=9"]
        PROC["exam-proctor.js (Proctor & Schedule Engine)"]
        LS[("localStorage / sessionStorage")]

        IDX --> CASIO
        IDX --> HOST
        HOST --> DE1
        HOST --> DE2
        DE1 --> PROC
        DE2 --> PROC
        IDX <-->|"postMessage (examReady / proctorLeave / Return / FS)"| DE1
        IDX <-->|"postMessage (examReady / proctorLeave / Return / FS)"| DE2
        IDX <--> LS
        DE1 <--> LS
        DE2 <--> LS
    end

    subgraph ClientAdmin["Trình duyệt Giáo viên"]
        ADM["admin.html (5-Tab Control Center)"]
    end

    subgraph ExternalCDN["CDN Bên thứ ba"]
        MJX["MathJax v3 (jsDelivr CDN)"]
        JXG["JSXGraph (Lazy CDN cho Đề 2)"]
    end

    subgraph CloudBackend["Serverless Backend (Tùy chọn)"]
        GAS["Google Apps Script Web App (doGet / doPost + LockService)"]
        GS[("Google Sheets: TaiKhoan | KetQua | CauHinh")]
        GAS <--> GS
    end

    DE1 -.-> MJX
    DE2 -.-> MJX
    DE2 -.-> JXG
    ADM -.-> MJX

    IDX <-->|"POST text/plain JSON"| GAS
    DE1 -->|"POST submitExam"| GAS
    DE2 -->|"POST submitExam"| GAS
    ADM <-->|"POST adminVerify / SaveConfig / SaveStudents"| GAS
```

### 3.2 Luồng Đăng nhập, Giám sát & Nộp bài

```mermaid
sequenceDiagram
    participant S as Học sinh (index.html)
    participant E as Exam iframe (de-1/de-2 + exam-proctor.js)
    participant G as Google Apps Script (LockService)
    participant A as Giáo viên (admin.html)

    S->>S: Đọc/sinh deviceId (DEV-XXXXXXXX)
    S->>G: POST studentLogin(username, deviceId, deviceInfo)
    G->>G: Kiểm tra active & boundDeviceId (khóa cứng máy đầu tiên)
    G-->>S: { ok, student, config (proctoring+schedule+retryGrants), mySubmissions }
    S->>S: Lưu config vào localStorage, tạo iframe Đề 1 (opacity:0)
    E->>E: Inline head script gắn html.embed-mode + html.embed-loading
    E->>E: DOMContentLoaded -> renderQuiz() -> ExamProctor.init()
    E-->>S: postMessage({ type: "examReady", examId })
    S->>S: Hiện iframe Đề 1 (0ms FOUC)

    Note over S,E: Học sinh bấm "Đồng ý & Bắt đầu làm bài" -> pr.started = true
    S->>E: visibilitychange(hidden) / blur (bỏ qua nếu focus vào Casio/Exam iframe) -> postMessage("proctorLeave")
    E->>E: Debounce 1200ms -> leaves++ -> lưu localStorage -> cảnh báo hoặc tự thu bài nếu leaves >= maxTabLeaves
    S->>E: focus / visibilitychange(visible) -> postMessage("proctorReturn")
    E->>E: Tính awaySec -> cộng dồn totalLeaveSec & cập nhật log

    E->>E: submitExam() -> chấm 22 câu -> buildSubmissionDetails(EXAM_PARTS) -> ẩn đáp án nếu hideAnswersAfterSubmit
    E->>G: POST submitExam(username, deviceId, submission + proctor + details)
    G-->>E: { ok: true, id }

    A->>G: POST adminVerify(adminPass)
    G-->>A: Toàn bộ submissions (kèm proctorLogs & 22-question details)
    A->>A: Hiển thị cột Giám sát, Modal Xem bài 22 câu & Top 5 câu hay sai
```

---

## 4. Kiến trúc Giao diện Học sinh, Chống chớp (FOUC) & Tối ưu Di động

### 4.1 Cơ chế Chống chớp giao diện (Zero-FOUC Embedding)
Vấn đề ban đầu trên mạng di động: khi bấm tab `Đề 2`, trình duyệt kịp vẽ giao diện độc lập (banner xanh lớn, nút `Trang chủ`, `Casio 580`, `In`, `P2: Chuẩn Bộ GD`) trước khi `DOMContentLoaded` thêm class `embed-mode`.

**Giải pháp 2 tầng hiện tại:**
1. **Tầng 1 (Synchronous `<head>` Script trong `de-1` và `de-2`):** Chạy ngay đầu `<head>` trước cả khi parser đọc `<body>`:
   - Kiểm tra `window.self !== window.top || location.search.indexOf("embed=1") !== -1`.
   - Gắn ngay `document.documentElement.classList.add("embed-mode", "embed-loading")` và đồng bộ `data-theme` từ `localStorage`.
   - Toàn bộ CSS rút gọn dùng selector `html.embed-mode ...` và `html.embed-loading body { visibility: hidden !important; }`.
   - Có fallback an toàn `setTimeout(..., 2500)` để tránh kẹt ẩn nếu có lỗi mạng bất thường.
   - Ngay khi `renderQuiz()` + `initExamProctor()` hoàn tất trong `DOMContentLoaded`, gỡ `embed-loading` và gửi `postMessage({ type: "examReady", examId })` lên `index.html`.
2. **Tầng 2 (Multi-iframe Caching trong `index.html`):**
   - Container `#exam-frames-host` tạo riêng 1 `<iframe class="exam-frame" data-exam-id="...">` cho mỗi đề khi mở lần đầu (lazy creation để không chạy đồng hồ của Đề 2 khi đang làm Đề 1).
   - Iframe mới ở trạng thái `opacity: 0` kèm chữ mờ `Đang mở Đề ...`, chỉ bật `.ready` (`opacity: 1`) khi nhận `examReady` hoặc `load`.
   - Chuyển qua lại `Đề 1` ↔ `Đề 2` sau đó chỉ đổi `.active` (`display: block/none`) → **0ms tức thì**, giữ nguyên câu đang xem và không tải lại mạng.
   - Khi bấm `Thoát` (`studentLogout()`), `clearExamFrames()` xóa toàn bộ iframe cũ khỏi DOM để phiên đăng nhập tiếp theo luôn sạch.

### 4.2 Bố cục Mục lục dọc bên trái siêu gọn & Chống che đầu câu hỏi
- **Breakpoint cột trái (`.page-layout` đặt SAU `html.embed-mode` để tránh bị ghi đè độ ưu tiên):**
  - Desktop (`> 768px`): `grid-template-columns: 74px minmax(0, 1fr); gap: 12px;` (hiện `Mục lục`, `Phần 1..4`, `Câu 1..12`).
  - Tablet / Màn hình vừa (`≤ 768px`): `40px minmax(0, 1fr); gap: 6px;` — rút gọn nhãn thành `CÂU`, `P1..P4`, số `1..12`; tắt thanh cuộn nội bộ mục lục (`overflow-x: hidden; scrollbar-width: none`); ẩn nút `Nộp` thừa ở sidebar.
  - Điện thoại nhỏ (`≤ 420px`, ví dụ 360px–375px): `34px minmax(0, 1fr); gap: 5px; padding: 0 4px;` → nhường **~87.5% chiều ngang màn hình** cho đề bài; cả 22 câu hiển thị trọn trên 1 chiều cao màn hình điện thoại mà không cần cuộn mục lục.
- **Khắc phục lỗi cuộn che mất tiêu đề câu khi bấm mục lục:**
  - Đồng bộ động biến CSS `--topbar-h` qua `syncTopbarHeight()` + `ResizeObserver` trên `.topbar`.
  - Thay `activeDot.scrollIntoView()` (từng làm nhảy cuộn toàn trang) bằng hàm `scrollSidebarDotIntoView(dot)` chỉ chỉnh `sidebar.scrollTop`.
  - Khi bấm câu ở chế độ tập trung từng câu (`embed-mode` chưa nộp), `scrollToActiveQuestion()` gọi `window.scrollTo(0, 0)` bên trong `requestAnimationFrame` để câu mới luôn nằm gọn ngay dưới thanh đồng hồ.
  - Sửa thanh cuộn dọc thừa trên phân số đáp án bằng `.option-label > span:last-child { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }`.

### 4.3 Tích hợp Casio fx-580VN X (`casio580.html`)
- **Bài học kỹ thuật đã xử lý:** Áp CSS `transform: scale(...)` trực tiếp lên thẻ `<iframe>` trên Chromium làm lệch tọa độ hit-testing chuột khiến phím máy tính không bấm được.
- **Giải pháp áp dụng:** Đặt trực tiếp `iframe.style.width` / `iframe.style.height` theo tỉ lệ thu phóng và gán `iframe.contentDocument.documentElement.style.zoom = scale` bên trong tài liệu cùng nguồn; khi kéo thả cửa sổ Casio, tạm đặt `pointer-events: none` lên iframe để kéo mượt.

---

## 5. Xác thực Không mật khẩu & Khóa cứng 1 Thiết bị

- **Định danh thiết bị (`getOrCreateDeviceId()`):** Sinh ngẫu nhiên 8 ký tự không gây nhầm lẫn (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) có tiền tố `DEV-` (VD: `DEV-MV5VBSKY`), lưu bền vững tại `localStorage["toan11_device_id_v1"]`, kèm nhãn mô tả trình duyệt/HĐH (`Chrome • Android`, `Safari • iOS`, `Edge • Windows`).
- **Quy tắc gắn cứng thiết bị:**
  - Lần đầu học sinh nhập `username` hợp lệ (`active !== false`) và `boundDeviceId === ""` → hệ thống tự ghi `boundDeviceId`, `boundDeviceInfo`, `boundAt` (dưới `LockService.getScriptLock()` nếu chạy Online để chống race condition 2 máy đăng nhập cùng mili-giây).
  - Mọi lần đăng nhập sau từ thiết bị có `deviceId !== boundDeviceId` đều bị chặn và báo rõ tên thiết bị đang giữ tài khoản.
  - Giáo viên gỡ khóa từng học sinh (`🔓 Gỡ thiết bị`) hoặc toàn lớp (`🔓 Gỡ khóa tất cả thiết bị`) trong `admin.html`.
- **Cô lập trạng thái làm bài theo học sinh:** Mỗi học sinh có khóa lưu riêng `BASE_STORAGE_KEY + "__" + username.toLowerCase()` (VD: `toan11_gk1_de1_v2__hs01`), tránh lẫn bài nếu thử nhiều mã trên cùng 1 máy.

---

## 6. Động cơ Giám sát chặt chẽ & Lịch thi (`exam-proctor.js`)

### 6.1 Hợp đồng giao tiếp `window.EXAM_BRIDGE`
Mỗi file đề chỉ cần nạp `<script src="exam-proctor.js?v=1"></script>` và gọi `ExamProctor.init(bridge)`:
```js
{
  getExamId: () => "de1" | "de2",
  getState: () => state,
  saveState: () => void,
  showToast: (msg) => void,
  getSession: () => studentSession | null,
  isTeacherPreview: () => boolean,
  getPortalConfig: () => portalConfig | null,
  pauseTimerForGate: (paused: boolean) => void,
  forceAutoSubmit: (reason: string) => void
}
```
> **Quy tắc miễn trừ Giáo viên:** Khi `sessionStorage["toan11_admin_auth_session"] === "1"`, `isTeacherPreview()` trả `true` — toàn bộ cổng chặn lịch thi, chặn copy, đếm rời tab và giới hạn lượt làm được bỏ qua để cô xem thử đề bất cứ lúc nào.

### 6.2 Giao thức `postMessage` & Chống báo nhầm khi mở Casio
Khi đề chạy bên trong `iframe` của `index.html`, việc học sinh bấm nút **`🧮 Casio`** ở cửa sổ cha sẽ làm mất focus của `iframe` (bắn `iframeWindow.blur`). Để **không phạt oan học sinh**:
- Khi ở chế độ nhúng (`window.self !== window.top`), `exam-proctor.js` **không** nghe `window.blur` cục bộ mà lắng nghe thông điệp từ `index.html`:
  - `proctorLeave`: phát từ `index.html` khi `document.hidden === true`, hoặc khi `topWindow.blur` xảy ra mà `document.activeElement.tagName !== "IFRAME"` (sau trễ `60ms`).
  - `proctorReturn`: phát từ `index.html` khi `visibilitychange` (visible) hoặc `topWindow.focus`.
  - `proctorFullscreenExit`: phát từ `index.html` khi thoát Fullscreen trên cửa sổ cha.
  - `proctorRequestFullscreen`: phát từ `exam-proctor.js` lên `index.html` khi học sinh bấm nút bắt đầu ở chế độ Toàn màn hình.
- **Chống đếm trùng (Debounce):** Cửa sổ `1200ms` và cờ `isAway` đảm bảo cặp sự kiện `blur` + `visibilitychange` bắn sát nhau chỉ tính **đúng 1 lần rời màn hình**.
- **Lưu bền vững vi phạm:** Số lần rời (`leaves`), tổng thời gian rời (`totalLeaveSec`) và tối đa 60 dòng `logs` lưu thẳng vào `state.proctor` trong `localStorage` → học sinh F5 tải lại trang **không xóa được số lần vi phạm**.

### 6.3 Toàn bộ 9 Quy tắc Giám sát & Lịch thi
1. **Màn hình nội quy trước khi tính giờ (`#proctor-start-overlay`):** Dùng `gatePaused = true` tạm giữ đồng hồ cho tới khi học sinh bấm `Đồng ý & Bắt đầu làm bài` (`pr.started = true`), tránh đếm oan trong lúc trang đang tải và tạo user-gesture hợp lệ cho Fullscreen API.
2. **Phát hiện rời tab / chuyển app & Tự thu bài:** Đếm `leaves` + `totalLeaveSec`, hiện cảnh báo đỏ; khi `maxTabLeaves > 0 && leaves >= maxTabLeaves` gọi ngay `forceAutoSubmit(reason)`.
3. **Toàn màn hình (`requireFullscreen`):** Kích hoạt trên `top.document.documentElement` (để vẫn mở được Casio bên trong Fullscreen). Tự động phát hiện `/iPhone|iPod/i` để bỏ qua vì Safari iOS không hỗ trợ Fullscreen API cho web.
4. **Chặn sao chép & Phím tắt (`blockCopyAndShortcuts`):** Class `body.proctor-no-copy` tắt `user-select` trên đề bài nhưng **giữ `user-select: text` trên `input/textarea/.short-answer-input`**; chặn `contextmenu`, `copy`, `cut`, `dragstart`, `F12`, `Ctrl+Shift+I/J/C`, `Ctrl+U`, `Ctrl+C/A/X/S/P`, `PrintScreen` và ghi log.
5. **Watermark chống chụp ảnh (`watermark`):** Phủ nền `position: fixed; inset: 0; pointer-events: none; z-index: 240` bằng SVG data-URI lặp chéo `-24deg` mang `Họ tên • (Mã HS) • Mã thiết bị`, tự đổi màu theo theme Sáng/Tối.
6. **Khóa nút tạm dừng đồng hồ (`lockTimerPause`):** Ẩn `#timer-toggle` và chặn hàm `toggleTimer()`.
7. **Giới hạn số lượt nộp (`maxAttempts`) & Cấp quyền làm lại (`retryGrants`):** Tính `allowed = maxAttempts + (cfg.retryGrants[username__examId] || 0)`. Khi `used >= allowed`, ẩn nút `Làm lại`/`Trộn đề` và chặn `confirmRetry()`/`retryExam()`. Giáo viên bấm `🔄 Làm lại` trong `admin.html` để cộng `+1` vào `retryGrants`.
8. **Ẩn đáp án / ẩn điểm sau nộp (`hideAnswersAfterSubmit` / `hideScoreAfterSubmit`):** Gắn class `body.proctor-hidden-answers` ẩn toàn bộ `#quiz-container`, `#sidebar`, `#score-breakdown`, `.review-bar`; đặt cờ `st.solutionsHiddenByProctor = true` để ngay khi cô bật **Công bố đáp án** và học sinh tải lại trang, toàn bộ lời giải tự động hiện trở lại.
9. **Khung giờ thi tự động (`schedule`):** Kiểm tra mỗi `1s`: trước `startAt` hiện đồng hồ đếm ngược tự mở khi tới giờ; trong khung giờ tự cắt gọn `remainingSec` nếu gần `endAt`; chạm `endAt` tự thu bài (`autoSubmitAtEnd`) nếu đang làm dở hoặc khóa phòng thi nếu chưa vào.

---

## 7. Động cơ Đề thi, Chấm điểm Toán học & Vẽ hình JSXGraph

### 7.1 Trộn đề & Bảo toàn Mã câu gốc (Canonical Question Mapping)
- Bộ câu hỏi gốc nằm trong hằng số bất biến `EXAM_PARTS` với mã định danh chuẩn: `p1q1`..`p1q12`, `p2q1`..`p2q2`, `p3q1`..`p3q4`, `p4q1`..`p4q4`.
- `buildFreshParts()` clone sâu `EXAM_PARTS`, trộn Fisher-Yates thứ tự câu trong từng phần và trộn 4 phương án A/B/C/D của câu MCQ (cập nhật lại chỉ số `q.correct`).
- Khi nộp bài, `ExamProctor.buildSubmissionDetails(EXAM_PARTS, state.parts, state.answers, state.checked)` duyệt theo thứ tự **chuẩn hóa của `EXAM_PARTS`** và ghi kèm nội dung phương án thực tế học sinh đã chọn → đảm bảo **Phân tích câu hay sai (Item Analysis)** trong `admin.html` gom đúng cùng một câu hỏi trên cả lớp dù mỗi em bị trộn thứ tự khác nhau.

### 7.2 Chuẩn hóa & Chấm điểm Đáp án số ngắn (`parseNumericAnswer`)
Xử lý chặt chẽ chuẩn số Việt Nam & Quốc tế, tránh lỗi phổ biến của `parseFloat()`:
1. Chuyển dấu trừ Unicode (`\u2212`) sang `-`, xóa khoảng trắng bên trong số (`"2 438 000"` → `"2438000"`).
2. Định dạng Việt Nam đầy đủ `/^[+-]?\d{1,3}(\.\d{3})+,\d+$/` → bỏ dấu chấm nghìn, đổi `,` thành `.`.
3. Dấu chấm phân tách hàng nghìn nguyên `/^[+-]?\d{1,3}(\.\d{3})+$/` (VD: `"2.438.000"`) → `"2438000"`.
4. Dấu phẩy thập phân đơn `/^[+-]?\d*,\d+$/` (VD: `"-1,24"`) → `"-1.24"`.
5. Kiểm tra nghiêm ngặt `/^[+-]?(\d+(\.\d+)?|\.\d+)$/` (từ chối `"4abc"`, `"4+1"`).
6. So sánh sai số dấu phẩy động `Math.abs(userNum - expectedNum) < 1e-9`.

### 7.3 Thang điểm Phần 2 (Đúng/Sai)
- **Chuẩn Bộ GD&ĐT (từ 2025, `tfMode = "moet"`):** Đúng `0 → 0%`, `1 → 10% (0,1đ)`, `2 → 25% (0,25đ)`, `3 → 50% (0,5đ)`, `4 → 100% (1,0đ)`.
- **Tuyến tính (`tfMode = "linear"`):** Mỗi ý đúng `25%` (`0,25đ`).

### 7.4 Nạp lười & Co giãn JSXGraph (Đề 2)
- Vì chế độ mặc định là tập trung từng câu (`.single-hidden` dùng `display: none`), việc khởi tạo JSXGraph trên thẻ ẩn sẽ tạo SVG kích thước `0×0`.
- `ensureDiagramRendered(q)` chỉ gọi `JXG.JSXGraph.initBoard` khi `el.offsetParent !== null`.
- `applyResponsiveDiagramHeight(el, cfg)` đọc `el.parentElement.clientWidth` (khắc phục việc JSXGraph ghi cứng inline `style="width: ...px"` ngăn co nhỏ khi xoay ngang → dọc điện thoại) và tính chiều cao tỉ lệ để giữ đúng tỷ lệ hình tròn/đồ thị, gọi `board.resizeContainer()` mỗi khi `resize`.

---

## 8. Mô hình Dữ liệu & Lưu trữ (Storage & Database Schemas)

### 8.1 Khóa `localStorage` & `sessionStorage`

| Khóa | Scope | Nội dung |
|---|---|---|
| `toan11_portal_config_v1` | `localStorage` | Đối tượng cấu hình phòng thi (`examMode`, `proctoring`, `schedule`, `retryGrants`, `exams`, ...) |
| `toan11_student_accounts_v1` | `localStorage` | Danh sách tài khoản học sinh cục bộ + thông tin thiết bị gắn |
| `toan11_student_session_v1` | `sessionStorage` + `localStorage` | Phiên đăng nhập học sinh hiện tại (`username`, `name`, `className`, `deviceId`, `mode`) |
| `toan11_device_id_v1` | `localStorage` | Mã thiết bị cố định dạng `DEV-XXXXXXXX` |
| `toan11_exam_submissions_v1` | `localStorage` | Mảng các bản ghi bài nộp (kèm `proctor` & `details`) |
| `toan11_gk1_de1_v2__<user>` | `localStorage` | Trạng thái làm bài riêng từng HS ở Đề 1 (`parts`, `answers`, `checked`, `remainingSec`, `proctor`, `submissionRecorded`) |
| `toan11_gk1_de2_v1__<user>` | `localStorage` | Trạng thái làm bài riêng từng HS ở Đề 2 |
| `toan11_online_api_url_v1` | `localStorage` | URL Web App Google Apps Script ghi đè cục bộ trên máy admin |
| `toan11_admin_pass_v1` | `localStorage` | Mật khẩu admin cục bộ (mặc định `"admin123"`) |
| `toan11_admin_auth_session` | `sessionStorage` | Cờ `"1"` xác nhận phiên Giáo viên (dùng cho Teacher Preview) |
| `toan11_portal_theme_v1` | `localStorage` | `"light"` hoặc `"dark"` |

### 8.2 Schema JSON cấu hình (`toan11_portal_config_v1`)
```json
{
  "portalTitle": "Toán 11 — Cô Mộng",
  "teacherName": "Cô Mộng",
  "academicYear": "Năm học 2026 – 2027 • Giữa học kỳ I",
  "examMode": "practice | exam",
  "allowCasio": true,
  "requireStudentLogin": true,
  "defaultTfMode": "moet | linear",
  "defaultViewMode": "single | all",
  "durationMin": 90,
  "proctoring": {
    "enabled": false,
    "detectTabSwitch": true,
    "maxTabLeaves": 3,
    "requireFullscreen": false,
    "blockCopyAndShortcuts": true,
    "watermark": true,
    "lockTimerPause": true,
    "maxAttempts": 1,
    "hideAnswersAfterSubmit": false,
    "hideScoreAfterSubmit": false
  },
  "schedule": {
    "enabled": false,
    "startAt": "2026-12-27T08:00",
    "endAt": "2026-12-27T09:30",
    "autoSubmitAtEnd": true
  },
  "retryGrants": {
    "hs01__de1": 1
  },
  "exams": [
    {
      "id": "de1",
      "code": "ĐỀ 1",
      "title": "...",
      "file": "de-tham-khao-toan-11-de-1.html",
      "storageKey": "toan11_gk1_de1_v2",
      "questionsCount": 22,
      "hasDiagrams": false,
      "enabled": true
    }
  ]
}
```

### 8.3 Schema JSON Bài nộp (`submission`)
```json
{
  "id": "sub_1798341155000_ab12",
  "studentUsername": "hs01",
  "studentName": "Nguyễn Minh Anh",
  "studentClass": "11A1",
  "examId": "de1",
  "examTitle": "Đề 1 — Toán 11 Giữa HK I",
  "score": 8.25,
  "partScores": { "p1": 2.75, "p2": 1.5, "p3": 1.5, "p4": 2.5 },
  "correctCount": 18,
  "partialCount": 1,
  "wrongCount": 3,
  "durationSec": 2140,
  "tfMode": "moet",
  "deviceId": "DEV-MV5VBSKY",
  "submittedAt": 1798341155000,
  "proctor": {
    "enabled": true,
    "leaves": 1,
    "totalLeaveSec": 6,
    "status": "clean | warn | auto_submitted",
    "autoSubmitted": false,
    "autoReason": "",
    "logs": [
      { "at": "08:14:22", "ts": 1798340000000, "type": "tab_leave", "detail": "Chuyển tab hoặc thoát ứng dụng (6 giây)" }
    ]
  },
  "details": [
    {
      "qid": "p1q1",
      "part": "p1",
      "label": "P1 - Câu 1",
      "type": "mcq",
      "status": "correct",
      "earned": 0.25,
      "max": 0.25,
      "ans": "B) 3pi/5",
      "correctAns": "B) 3pi/5"
    }
  ]
}
```

### 8.4 Cấu trúc 3 Sheet trong Google Sheets (`google-apps-script.gs` `v3-proctor`)
- **`TaiKhoan` (7 cột):** `username | name | className | active | boundDeviceId | boundDeviceInfo | boundAt`
- **`KetQua` (25 cột — tự động nâng cấp tương thích ngược từ bản 19 cột):** `id | submittedAtISO | submittedAtMs | username | studentName | studentClass | examId | examTitle | score | p1 | p2 | p3 | p4 | correctCount | partialCount | wrongCount | durationSec | tfMode | deviceId | tabLeaves | leaveSec | proctorStatus | autoReason | proctorLogsJson | detailsJson`
- **`CauHinh` (2 cột key-value):** `adminPass`, `portalConfig` (chuỗi JSON).

---

## 9. Đặc tả API Google Apps Script (`v3-proctor`)

- **CORS Strategy:** Mọi request `POST` gửi với `Content-Type: text/plain;charset=utf-8` (Simple Request) để tránh trình duyệt bắn `OPTIONS` preflight (do Google Apps Script Web App không hỗ trợ phản hồi header CORS tùy biến cho `OPTIONS`).
- **Concurrency Control:** Toàn bộ `doPost` chạy bên trong `LockService.getScriptLock().waitLock(15000)` nhằm bảo vệ tính nguyên tử khi gắn `boundDeviceId` và ghi dòng mới vào `KetQua`.

| Method | `action` | Xác thực | Chức năng |
|---|---|---|---|
| `GET` | `ping` / `getPublicConfig` | Công khai | Trả phiên bản dịch vụ (`toan11-portal-gas-v3-proctor`) & `portalConfig` |
| `POST` | `studentLogin` | `username` + `deviceId` | Kiểm tra tài khoản, khóa cứng thiết bị đầu tiên, trả `student`, `config`, `mySubmissions` |
| `POST` | `studentGetHistory` | `username` + `deviceId` khớp | Lấy lại danh sách bài nộp riêng của học sinh và `config` mới nhất |
| `POST` | `submitExam` | `username` + `deviceId` khớp | Ghi 1 dòng 25 cột vào `KetQua` (điểm, phần, giám sát, `detailsJson`) |
| `POST` | `adminVerify` | `adminPass` | Xác thực giáo viên, trả toàn bộ `config`, `students`, `submissions` |
| `POST` | `adminSaveConfig` | `adminPass` | Lưu `portalConfig` vào `CauHinh` |
| `POST` | `adminSaveStudents` | `adminPass` | Ghi đè toàn bộ bảng `TaiKhoan` |
| `POST` | `adminDeleteSubmission` | `adminPass` | Xóa 1 bài nộp theo `id` |
| `POST` | `adminClearSubmissions` | `adminPass` | Xóa toàn bộ dòng dữ liệu trong `KetQua` |
| `POST` | `adminChangePass` | `adminPass` | Đổi mật khẩu quản trị |

---

## 10. Phân tích Bảo mật, Rủi ro & Giới hạn Hệ thống (Threat Model cho Gemini Pro)

Phần này tổng hợp **trung thực và thẳng thắn** các giới hạn kiến trúc hiện tại để Gemini Pro đánh giá mức độ phù hợp theo ngữ cảnh (ôn tập / kiểm tra 15 phút / thi lấy điểm chính thức) và đề xuất giải pháp khắc phục:

| # | Rủi ro / Giới hạn | Mức độ | Nguyên nhân kỹ thuật hiện tại | Hệ quả nếu gặp học sinh am hiểu IT |
|---|---|---|---|---|
| 1 | **Đáp án nằm ở phía Client** | Cao (với thi chính thức) | Mảng `EXAM_PARTS` (chứa `correct` & `solution`) nhúng trực tiếp trong `de-1.html` / `de-2.html` để chấm điểm offline nhanh | Học sinh mở DevTools / View Source trên PC có thể đọc đáp án trước khi nộp |
| 2 | **Chấm điểm & Giám sát phía Client** | Cao (với thi chính thức) | Điểm số (`score`), `leaves`, `details`, `remainingSec` đều tính trên trình duyệt rồi gửi lên `submitExam` | Có thể sửa payload `POST submitExam` hoặc sửa `localStorage` trước khi nộp nếu không có kiểm tra phía máy chủ |
| 3 | **Đồng hồ lịch thi phụ thuộc đồng hồ máy học sinh** | Trung bình | `checkSchedule()` so sánh `Date.now()` của máy học sinh với `startAt`/`endAt` | Học sinh đổi giờ hệ thống điện thoại/PC có thể mở đề sớm hoặc kéo dài giờ đóng đề |
| 4 | **Khóa 1 thiết bị dựa trên `localStorage`** | Trung bình | `toan11_device_id_v1` là UUID sinh ngẫu nhiên lưu trên trình duyệt, không phải hardware fingerprint | Nếu học sinh xóa dữ liệu web / đổi sang tab Ẩn danh sẽ sinh `deviceId` mới (bị chặn — tốt ở chiều chống máy lạ, nhưng học sinh dùng cùng máy mà lỡ xóa cache sẽ phải nhờ cô gỡ khóa); ngược lại nếu cố tình copy `toan11_device_id_v1` sang máy khác có thể giả lập cùng thiết bị |
| 5 | **Giới hạn lượt làm chưa ép cứng ở Backend** | Trung bình | `maxAttempts` & `retryGrants` hiện kiểm tra ở client (`exam-proctor.js`), `doPost("submitExam")` chưa đếm số dòng hiện có trong `KetQua` để từ chối lượt vượt quá | Học sinh xóa `localStorage` hoặc gửi thẳng request `submitExam` nhiều lần vẫn ghi được thêm dòng trên Sheet |
| 6 | **Xác thực Admin bằng mật khẩu thô** | Trung bình | `adminPass` lưu plaintext trong sheet `CauHinh` / `localStorage`, gửi trực tiếp trong JSON body qua HTTPS | An toàn đường truyền nhờ HTTPS, nhưng ai có quyền xem Google Sheet hoặc mở `sessionStorage` trên máy cô đều thấy mật khẩu; chưa có rate-limit chống brute-force |
| 7 | **Tải đồng thời trên Google Apps Script** | Trung bình – Cao (khi >40 HS nộp cùng lúc) | GAS giới hạn ~30 thực thi đồng thời/tài khoản, `LockService` xếp hàng tuần tự (`waitLock(15000)`), mỗi lần `getDataRange()` + `appendRow()` tốn ~0.4–1.2s | Nếu 45–100 học sinh bị `autoSubmitAtEnd` tự thu bài đúng cùng 1 giây, một phần request có thể chạm timeout 15s (hiện chưa có retry jitter + queue đồng bộ lại) |
| 8 | **Kích thước file `casio580.html` (2.84 MB)** | Thấp – Trung bình | Toàn bộ máy tính + 5 skin SVG base64 đóng gói trong 1 file HTML 2.84 MB | Nạp lười nên không làm chậm lúc mở đề, nhưng lần đầu bấm `🧮 Casio` trên mạng 4G yếu sẽ mất vài giây; cần cache lâu dài (`immutable` với `?v=3`) |
| 9 | **Trùng lặp mã giữa `de-1.html` và `de-2.html`** | Kỹ thuật / Bảo trì | Cả 2 file đề (~3,300 dòng mỗi file) đều chứa chung toàn bộ CSS + engine hiển thị + chấm điểm | Khi thêm Đề 3, Đề 4 sẽ khó bảo trì đồng loạt nếu không tách thành 1 `exam-runner.html` + các file dữ liệu `exams/de1.json`, `exams/de2.json` |
| 10 | **Phát hiện chia đôi màn hình / Thiết bị thứ 2** | Bản chất Web | Web app không thể biết học sinh dùng 1 chiếc điện thoại thứ 2 đặt cạnh bên để tra cứu, và không nên bắt `resize` chiều cao trên mobile vì bàn phím ảo làm co chiều cao viewport | Chỉ giảm mạnh gian lận trên cùng thiết bị, không thay thế hoàn toàn giám thị trực tiếp |

---

## 11. Đề xuất Lộ trình Nâng cấp Kiến trúc (`v4 Roadmap`)

Để chuyển hệ thống từ mức **"xuất sắc cho ôn tập & kiểm tra thường xuyên"** lên mức **"đạt chuẩn thi lấy điểm chính thức quy mô cả khối (200–500 HS cùng lúc)"**, kiến trúc mục tiêu nên đi theo 4 bước:

1. **Bước 1 — Tách Template & Dữ liệu đề (Zero-Duplication Refactor):**
   - Tạo 1 trang duy nhất `exam.html?id=de1` + thư mục dữ liệu `data/de1.json`, `data/de2.json` (và module vẽ hình `diagrams.js`). Thêm đề mới chỉ cần thêm 1 file JSON và 1 dòng khai báo.
2. **Bước 2 — Chuyển Backend sang Vercel Functions + Database thật (Neon Postgres / Supabase) hoặc GAS v4 có Server-side Grading:**
   - **Chấm điểm phía máy chủ:** Client chỉ nhận đề bài **không chứa trường `correct` và `solution`**; khi nộp bài, client gửi `answers` lên API `/api/submit`, server chấm điểm, kiểm tra `maxAttempts`, kiểm tra đồng hồ server (`serverTime`), lưu DB và chỉ trả lời giải khi `hideAnswersAfterSubmit === false`.
   - **Phiên JWT / HttpOnly Cookie & Hash mật khẩu (`bcrypt`/`scrypt`):** Thay thế mật khẩu thô `adminPass`; cấp phiên ngắn hạn cho học sinh kèm `deviceId` ký chữ ký số.
3. **Bước 3 — Chống nghẽn cổ chai khi thu bài đồng loạt (Thundering Herd Mitigation):**
   - Thêm **random jitter (`0–8s`)** khi tự động thu bài cuối giờ + **hàng đợi đồng bộ lại tự động (exponential backoff retry queue)** trong `localStorage` để dù rớt mạng 4G lúc nộp, bài thi vẫn được tự gửi lại an toàn khi có mạng.
4. **Bước 4 — Bảng giám sát thời gian thực (Live Proctor Room):**
   - Học sinh gửi heartbeat nhẹ mỗi 15–30s (`đang làm câu X/22`, `leaves`, `trạng thái online/offline`), `admin.html` hiển thị sơ đồ phòng thi trực tiếp (ai đang làm, ai vừa rời tab, ai đã nộp) và cho phép giáo viên **bấm thu bài từ xa** 1 học sinh hoặc cả lớp.

---

## 12. Bộ câu hỏi Gợi ý gửi kèm cho Gemini Pro nghiên cứu sâu

Cô có thể dán trực tiếp tài liệu này cho **Gemini Pro** kèm một hoặc tất cả các yêu cầu sau:

1. **Kiểm toán bảo mật & Chống gian lận (Security Audit):** *"Dựa trên tài liệu kỹ thuật này, hãy đóng vai chuyên gia bảo mật Web & EdTech phân tích sâu các kẽ hở mà học sinh cấp 3 có thể khai thác trong chế độ giám sát chặt chẽ hiện tại (cả trên điện thoại Android/iOS lẫn máy tính), xếp hạng theo độ dễ khai thác và đề xuất phương án vá tối ưu nhất mà vẫn giữ chi phí vận hành 0 đồng hoặc thấp nhất."*
2. **Tối ưu Backend Google Apps Script vs Vercel + Neon/Supabase:** *"Với quy mô 1 lớp 45 học sinh (hoặc cả khối 300 học sinh thi cùng giờ), hãy tính toán giới hạn chịu tải thực tế của `google-apps-script.gs` (`LockService`), chỉ ra điểm nghẽn khi tự thu bài đồng loạt, và so sánh chi tiết phương án tối ưu ngay trên Google Apps Script so với chuyển sang Vercel Serverless Functions + Supabase/Neon Postgres (gói Free)."*
3. **Thiết kế Chấm điểm phía Máy chủ (Server-side Grading) không phá vỡ trải nghiệm Offline/UX:** *"Hãy thiết kế kiến trúc v4 cho phép ẩn hoàn toàn đáp án khỏi mã nguồn HTML của học sinh, vẫn hỗ trợ trộn đề/trộn đáp án A-B-C-D, chấm chuẩn thang Bộ GD 2025, đồng bộ đồng hồ chuẩn từ server, và đảm bảo không mất bài nếu điện thoại học sinh rớt mạng lúc nộp."*
4. **Tái cấu trúc mã nguồn & Tự động hóa ngân hàng đề Toán 11:** *"Hãy đề xuất cấu trúc JSON chuẩn hóa để tách dữ liệu đề (kèm MathJax và cấu hình hình vẽ JSXGraph) ra khỏi giao diện HTML, giúp giáo viên có thể nhập đề mới từ Word/LaTeX nhanh nhất mà không cần sửa code."*
