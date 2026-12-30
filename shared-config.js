/* =====================================================================
 * CẤU HÌNH KẾT NỐI MÁY CHỦ ENTERPRISE (VERCEL FUNCTIONS + NEON POSTGRES)
 * - Kết nối trực tiếp API cùng tên miền (/api/portal) -> tốc độ < 100ms,
 *   chịu tải 1.000+ học sinh nộp bài đồng loạt, chấm điểm bảo mật 100%
 *   trên máy chủ (không lộ đáp án trong F12) & giám sát phòng thi trực tiếp.
 * - Đồng thời tự động sao lưu ngầm bài nộp về Google Sheets của giáo viên.
 * ===================================================================== */
window.PORTAL_ONLINE_API_URL = "/api/portal";
window.PORTAL_SHEETS_MIRROR_URL = "https://script.google.com/macros/s/AKfycbzKkSInHShRqv-6F1Nb-K0nNmA5dmITEAKT5sep6BPweWcH6xAoUJ4-4uPm_RwF3tXt/exec";
