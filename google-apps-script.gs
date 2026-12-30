/**
 * =========================================================================
 * GOOGLE APPS SCRIPT — HỆ THỐNG LUYỆN THI TOÁN 11 (CÔ MỘNG)
 * Cơ chế: Học sinh chỉ cần nhập Tên đăng nhập (không cần mật khẩu),
 * mỗi tên đăng nhập tự động khóa cứng với 1 thiết bị duy nhất (boundDeviceId).
 *
 * Cách cài: Google Sheets -> Tiện ích mở rộng -> Apps Script -> dán mã này
 * rồi Triển khai (Deploy) -> Ứng dụng web -> Thực thi: Tôi | Truy cập: Bất kỳ ai.
 * =========================================================================
 */

const SHEET_ACCOUNTS = "TaiKhoan";
const SHEET_RESULTS  = "KetQua";
const SHEET_CONFIG   = "CauHinh";
const DEFAULT_ADMIN_PASS = "admin123";

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let shAcc = ss.getSheetByName(SHEET_ACCOUNTS);
  if (!shAcc) {
    shAcc = ss.insertSheet(SHEET_ACCOUNTS);
    shAcc.appendRow(["username", "name", "className", "active", "boundDeviceId", "boundDeviceInfo", "boundAt"]);
    shAcc.getRange(1, 1, 1, 7).setFontWeight("bold").setBackground("#dbeafe");
    shAcc.appendRow(["hs01", "Nguyễn Minh Anh", "11A1", "TRUE", "", "", ""]);
    shAcc.appendRow(["hs02", "Trần Gia Bảo", "11A1", "TRUE", "", "", ""]);
  }

  let shRes = ss.getSheetByName(SHEET_RESULTS);
  const resHeaders = [
    "id", "submittedAtISO", "submittedAtMs", "username", "studentName", "studentClass",
    "examId", "examTitle", "score", "p1", "p2", "p3", "p4",
    "correctCount", "partialCount", "wrongCount", "durationSec", "tfMode", "deviceId",
    "tabLeaves", "leaveSec", "proctorStatus", "autoReason", "proctorLogsJson", "detailsJson"
  ];
  if (!shRes) {
    shRes = ss.insertSheet(SHEET_RESULTS);
    shRes.appendRow(resHeaders);
    shRes.getRange(1, 1, 1, resHeaders.length).setFontWeight("bold").setBackground("#dcfce7");
  } else if (shRes.getLastColumn() < resHeaders.length) {
    // Tự động nâng cấp cột mới cho bảng KetQua cũ (tương thích ngược)
    shRes.getRange(1, 1, 1, resHeaders.length).setValues([resHeaders]).setFontWeight("bold").setBackground("#dcfce7");
  }

  let shCfg = ss.getSheetByName(SHEET_CONFIG);
  if (!shCfg) {
    shCfg = ss.insertSheet(SHEET_CONFIG);
    shCfg.appendRow(["key", "value"]);
    shCfg.getRange(1, 1, 1, 2).setFontWeight("bold").setBackground("#fef3c7");
    shCfg.appendRow(["adminPass", DEFAULT_ADMIN_PASS]);
    shCfg.appendRow(["portalConfig", ""]);
  }

  return { ss, shAcc, shRes, shCfg };
}

function getConfigMap(shCfg) {
  const data = shCfg.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < data.length; i++) {
    const k = String(data[i][0] || "").trim();
    if (k) map[k] = String(data[i][1] || "");
  }
  return map;
}

function setConfigKey(shCfg, key, value) {
  const data = shCfg.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0] || "").trim() === key) {
      shCfg.getRange(i + 1, 2).setValue(value);
      return;
    }
  }
  shCfg.appendRow([key, value]);
}

function readAccounts(shAcc) {
  const rows = shAcc.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < rows.length; i++) {
    const u = String(rows[i][0] || "").trim();
    if (!u) continue;
    const activeRaw = String(rows[i][3] === "" ? "TRUE" : rows[i][3]).toUpperCase();
    list.push({
      rowIndex: i + 1,
      username: u,
      name: String(rows[i][1] || "").trim(),
      className: String(rows[i][2] || "").trim(),
      active: activeRaw !== "FALSE" && activeRaw !== "0" && activeRaw !== "KHOA",
      boundDeviceId: String(rows[i][4] || "").trim(),
      boundDeviceInfo: String(rows[i][5] || "").trim(),
      boundAt: String(rows[i][6] || "").trim()
    });
  }
  return list;
}

function sanitizeAccountForAdmin(a) {
  return {
    username: a.username,
    name: a.name,
    className: a.className,
    active: a.active,
    boundDeviceId: a.boundDeviceId,
    boundDeviceInfo: a.boundDeviceInfo,
    boundAt: a.boundAt
  };
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try { return JSON.parse(String(raw)); } catch (e) { return fallback; }
}

function readResults(shRes) {
  const rows = shRes.getDataRange().getValues();
  const list = [];
  for (let i = 1; i < rows.length; i++) {
    const id = String(rows[i][0] || "").trim();
    if (!id) continue;
    const leaves = Number(rows[i][19]) || 0;
    const leaveSec = Number(rows[i][20]) || 0;
    const proctorStatus = String(rows[i][21] || (leaves > 0 ? "warn" : "clean")).trim();
    const autoReason = String(rows[i][22] || "").trim();
    const logs = safeJsonParse(rows[i][23], []);
    const details = safeJsonParse(rows[i][24], []);
    list.push({
      id: id,
      submittedAt: Number(rows[i][2]) || Date.now(),
      studentUsername: String(rows[i][3] || "").trim(),
      studentName: String(rows[i][4] || "").trim(),
      studentClass: String(rows[i][5] || "").trim(),
      examId: String(rows[i][6] || "").trim(),
      examTitle: String(rows[i][7] || "").trim(),
      score: Number(rows[i][8]) || 0,
      partScores: {
        p1: Number(rows[i][9]) || 0,
        p2: Number(rows[i][10]) || 0,
        p3: Number(rows[i][11]) || 0,
        p4: Number(rows[i][12]) || 0
      },
      correctCount: Number(rows[i][13]) || 0,
      partialCount: Number(rows[i][14]) || 0,
      wrongCount: Number(rows[i][15]) || 0,
      durationSec: Number(rows[i][16]) || 0,
      tfMode: String(rows[i][17] || "moet"),
      deviceId: String(rows[i][18] || "").trim(),
      proctor: {
        leaves: leaves,
        totalLeaveSec: leaveSec,
        status: proctorStatus,
        autoReason: autoReason,
        logs: Array.isArray(logs) ? logs : []
      },
      details: Array.isArray(details) ? details : []
    });
  }
  return list;
}

function parseStoredPortalConfig(cfgMap) {
  if (!cfgMap.portalConfig) return null;
  try { return JSON.parse(cfgMap.portalConfig); } catch (e) { return null; }
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : "ping";
    const { shCfg } = ensureSheets();
    const cfgMap = getConfigMap(shCfg);
    if (action === "getPublicConfig" || action === "ping") {
      return jsonOut({
        ok: true,
        service: "toan11-portal-gas-v3.1-hardened",
        serverTime: Date.now(),
        config: parseStoredPortalConfig(cfgMap)
      });
    }
    return jsonOut({ ok: false, error: "Hành động GET không hỗ trợ." });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : "{}");
    const action = body.action || "";
    const { shAcc, shRes, shCfg } = ensureSheets();
    const cfgMap = getConfigMap(shCfg);
    const adminPass = cfgMap.adminPass || DEFAULT_ADMIN_PASS;

    // 1. Học sinh đăng nhập chỉ cần Tên đăng nhập + Khóa cứng 1 thiết bị (boundDeviceId)
    if (action === "studentLogin") {
      const u = String(body.username || "").trim().toLowerCase();
      const devId = String(body.deviceId || "").trim();
      const devInfo = String(body.deviceInfo || "Thiết bị không rõ").trim();
      if (!u || !devId) return jsonOut({ ok: false, error: "Thiếu tên đăng nhập hoặc mã thiết bị!" });

      const accounts = readAccounts(shAcc);
      const acc = accounts.find(a => a.username.toLowerCase() === u);
      if (!acc) {
        return jsonOut({ ok: false, error: "Tên đăng nhập không tồn tại. Vui lòng kiểm tra lại mã do cô cấp!" });
      }
      if (!acc.active) {
        return jsonOut({ ok: false, error: "Tài khoản này đang tạm khóa. Liên hệ giáo viên!" });
      }

      if (!acc.boundDeviceId) {
        // Lần đầu đăng nhập -> tự động gắn cố định với thiết bị này
        const nowStr = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm");
        shAcc.getRange(acc.rowIndex, 5, 1, 3).setValues([[devId, devInfo, nowStr]]);
        acc.boundDeviceId = devId;
        acc.boundDeviceInfo = devInfo;
        acc.boundAt = nowStr;
      } else if (acc.boundDeviceId !== devId) {
        // Đã gắn với thiết bị khác -> CHẶN NGAY
        return jsonOut({
          ok: false,
          error: "Tên đăng nhập \"" + acc.username + "\" đã được sử dụng trên thiết bị khác (" + (acc.boundDeviceInfo || acc.boundDeviceId) + "). Mỗi tài khoản chỉ dùng cho 1 thiết bị — liên hệ giáo viên để gỡ khóa nếu em đổi máy!"
        });
      }

      const mySubs = readResults(shRes).filter(r => r.studentUsername.toLowerCase() === acc.username.toLowerCase());
      return jsonOut({
        ok: true,
        serverTime: Date.now(),
        student: {
          username: acc.username,
          name: acc.name,
          className: acc.className,
          deviceId: devId,
          boundAt: acc.boundAt
        },
        config: parseStoredPortalConfig(cfgMap),
        mySubmissions: mySubs
      });
    }

    // 2. Học sinh lấy lịch sử riêng (xác thực đúng username + deviceId đã gắn)
    if (action === "studentGetHistory") {
      const u = String(body.username || "").trim().toLowerCase();
      const devId = String(body.deviceId || "").trim();
      const acc = readAccounts(shAcc).find(a => a.username.toLowerCase() === u && a.active && a.boundDeviceId === devId);
      if (!acc) return jsonOut({ ok: false, error: "Thiết bị hoặc tài khoản không hợp lệ." });
      const mySubs = readResults(shRes).filter(r => r.studentUsername.toLowerCase() === acc.username.toLowerCase());
      return jsonOut({ ok: true, serverTime: Date.now(), config: parseStoredPortalConfig(cfgMap), mySubmissions: mySubs });
    }

    // 3. Học sinh nộp bài -> Xác thực thiết bị, chống ghi trùng (Idempotency) & ép cứng maxAttempts ở Backend
    if (action === "submitExam") {
      const u = String(body.username || "").trim().toLowerCase();
      const devId = String(body.deviceId || "").trim();
      const acc = readAccounts(shAcc).find(a => a.username.toLowerCase() === u && a.active);
      if (!acc || (acc.boundDeviceId && acc.boundDeviceId !== devId)) {
        return jsonOut({
          ok: false,
          code: "DEVICE_MISMATCH",
          error: "Phiên đăng nhập không hợp lệ hoặc thiết bị không khớp.",
          message: "Phiên đăng nhập không hợp lệ hoặc thiết bị không khớp."
        });
      }
      if (!acc.boundDeviceId && devId) {
        const nowStr = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm");
        shAcc.getRange(acc.rowIndex, 5, 1, 3).setValues([[devId, "Auto-bound on submit", nowStr]]);
        acc.boundDeviceId = devId;
      }

      const sub = body.submission || {};
      const ps = sub.partScores || {};
      const pr = sub.proctor || {};
      const ts = Number(sub.submittedAt) || Date.now();
      const id = String(sub.id || ("sub_" + ts)).trim();
      const examId = String(sub.examId || "").trim();

      const existingRows = shRes.getDataRange().getValues();
      let existingUserExamCount = 0;

      for (let i = 1; i < existingRows.length; i++) {
        const rowId = String(existingRows[i][0] || "").trim();
        if (rowId && rowId === id) {
          // Idempotency: bài nộp đã được ghi trước đó -> không ghi thêm dòng trùng
          return jsonOut({ ok: true, id: id, duplicate: true, serverTime: Date.now() });
        }
        const rowUser = String(existingRows[i][3] || "").trim().toLowerCase();
        const rowExam = String(existingRows[i][6] || "").trim();
        if (rowUser === u && rowExam === examId) {
          existingUserExamCount++;
        }
      }

      // Ép cứng giới hạn số lượt làm (maxAttempts + retryGrants) ở Backend (hỗ trợ đa khối 10/11/12)
      const portalCfg = parseStoredPortalConfig(cfgMap);
      if (portalCfg) {
        let effectiveProctor = portalCfg.proctoring || null;
        if (portalCfg.gradeConfigs) {
          let examGrade = "11";
          const lowerId = examId.toLowerCase();
          if (lowerId.indexOf("k10") === 0 || lowerId.indexOf("10") === 0) examGrade = "10";
          else if (lowerId.indexOf("k12") === 0 || lowerId.indexOf("12") === 0) examGrade = "12";
          else if (Array.isArray(portalCfg.exams)) {
            const matchedEx = portalCfg.exams.find(ex => ex && String(ex.id) === examId);
            if (matchedEx && matchedEx.grade) examGrade = String(matchedEx.grade);
          }
          if (portalCfg.gradeConfigs[examGrade] && portalCfg.gradeConfigs[examGrade].proctoring) {
            effectiveProctor = portalCfg.gradeConfigs[examGrade].proctoring;
          }
        }
        if (effectiveProctor && effectiveProctor.enabled === true) {
          const maxAttempts = Number(effectiveProctor.maxAttempts) || 0;
          if (maxAttempts > 0) {
            const grants = portalCfg.retryGrants || {};
            const extra = Number(grants[u + "__" + examId]) || 0;
            const allowed = maxAttempts + extra;
            if (existingUserExamCount >= allowed) {
              return jsonOut({
                ok: false,
                code: "MAX_ATTEMPTS_EXCEEDED",
                error: "Bạn đã hết lượt làm bài cho đề này.",
                message: "Bạn đã hết lượt làm bài cho đề này."
              });
            }
          }
        }
      }

      const logsJson = JSON.stringify(Array.isArray(pr.logs) ? pr.logs.slice(0, 60) : []);
      const detailsJson = JSON.stringify(Array.isArray(sub.details) ? sub.details : []);

      shRes.appendRow([
        id,
        Utilities.formatDate(new Date(ts), "Asia/Ho_Chi_Minh", "dd/MM/yyyy HH:mm:ss"),
        ts,
        acc.username,
        acc.name,
        acc.className,
        examId,
        String(sub.examTitle || ""),
        Number(sub.score) || 0,
        Number(ps.p1) || 0,
        Number(ps.p2) || 0,
        Number(ps.p3) || 0,
        Number(ps.p4) || 0,
        Number(sub.correctCount) || 0,
        Number(sub.partialCount) || 0,
        Number(sub.wrongCount) || 0,
        Number(sub.durationSec) || 0,
        String(sub.tfMode || "moet"),
        devId,
        Number(pr.leaves) || 0,
        Number(pr.totalLeaveSec) || 0,
        String(pr.status || "clean"),
        String(pr.autoReason || ""),
        logsJson,
        detailsJson
      ]);
      return jsonOut({ ok: true, id: id, serverTime: Date.now() });
    }

    // ===== API DÀNH RIÊNG CHO GIÁO VIÊN (XÁC THỰC adminPass) =====
    if (String(body.adminPass || "") !== adminPass) {
      return jsonOut({ ok: false, error: "Sai mật khẩu quản trị!" });
    }

    if (action === "adminVerify") {
      return jsonOut({
        ok: true,
        config: parseStoredPortalConfig(cfgMap),
        students: readAccounts(shAcc).map(sanitizeAccountForAdmin),
        submissions: readResults(shRes)
      });
    }

    if (action === "adminSaveConfig") {
      setConfigKey(shCfg, "portalConfig", JSON.stringify(body.config || {}));
      return jsonOut({ ok: true });
    }

    if (action === "adminSaveStudents") {
      const students = Array.isArray(body.students) ? body.students : [];
      shAcc.clearContents();
      shAcc.appendRow(["username", "name", "className", "active", "boundDeviceId", "boundDeviceInfo", "boundAt"]);
      shAcc.getRange(1, 1, 1, 7).setFontWeight("bold").setBackground("#dbeafe");
      if (students.length > 0) {
        const rows = students.map(s => [
          String(s.username || "").trim(),
          String(s.name || "").trim(),
          String(s.className || "").trim(),
          s.active === false ? "FALSE" : "TRUE",
          String(s.boundDeviceId || "").trim(),
          String(s.boundDeviceInfo || "").trim(),
          String(s.boundAt || "").trim()
        ]);
        shAcc.getRange(2, 1, rows.length, 7).setValues(rows);
      }
      return jsonOut({ ok: true, count: students.length });
    }

    if (action === "adminDeleteSubmission") {
      const targetId = String(body.id || "");
      const rows = shRes.getDataRange().getValues();
      for (let i = rows.length - 1; i >= 1; i--) {
        if (String(rows[i][0]) === targetId) {
          shRes.deleteRow(i + 1);
          break;
        }
      }
      return jsonOut({ ok: true });
    }

    if (action === "adminClearSubmissions") {
      if (shRes.getLastRow() > 1) shRes.deleteRows(2, shRes.getLastRow() - 1);
      return jsonOut({ ok: true });
    }

    if (action === "adminChangePass") {
      const nextPass = String(body.newPass || "").trim();
      if (nextPass.length < 4) return jsonOut({ ok: false, error: "Mật khẩu mới cần ít nhất 4 ký tự." });
      setConfigKey(shCfg, "adminPass", nextPass);
      return jsonOut({ ok: true });
    }

    return jsonOut({ ok: false, error: "Không rõ hành động: " + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
