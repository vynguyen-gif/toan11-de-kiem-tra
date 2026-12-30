/**
 * =========================================================================
 * EXAM-PROCTOR.JS — HỆ THỐNG GIÁM SÁT CHẶT CHẼ & HẸN GIỜ THI TOÁN 11 (CÔ MỘNG)
 * Dùng chung cho cả Đề 1, Đề 2 và các đề thêm mới.
 * =========================================================================
 */
(function () {
    "use strict";

    const DEFAULT_PROCTOR = {
        enabled: false,
        detectTabSwitch: true,
        maxTabLeaves: 3,
        requireFullscreen: false,
        blockCopyAndShortcuts: true,
        watermark: true,
        lockTimerPause: true,
        maxAttempts: 1,
        hideAnswersAfterSubmit: true,
        hideScoreAfterSubmit: false
    };

    const DEFAULT_SCHEDULE = {
        enabled: false,
        startAt: "",
        endAt: "",
        autoSubmitAtEnd: true
    };

    let bridge = null;
    let isAway = false;
    let isSplitScreen = false;
    let awayStartTs = 0;
    let lastLeaveTs = 0;
    let lastSplitWarnTs = 0;
    let scheduleTicker = null;
    let focusWatchdog = null;
    let liveHeartbeatTimer = null;
    let liveStartedAtMs = Date.now();
    let lastLiveSentAt = 0;
    let lastHandledCommandId = "";
    let unfocusedStreak = 0;
    let baselineArea = 0;
    let splitResizeTimer = null;
    let eventsBound = false;
    let warningPendingMsg = "";

    const SERVER_TIME_OFFSET_KEY = "toan11_server_time_offset_ms";

    function syncServerTimeOffset(serverTime) {
        const st = Number(serverTime);
        if (Number.isFinite(st) && st > 1577836800000) {
            try { sessionStorage.setItem(SERVER_TIME_OFFSET_KEY, String(Math.round(st - Date.now()))); } catch (e) {}
        }
    }

    function getTrustedNow() {
        let offset = 0;
        try { offset = Number(sessionStorage.getItem(SERVER_TIME_OFFSET_KEY) || 0) || 0; } catch (e) {}
        return Date.now() + offset;
    }

    function getPortalApiUrl() {
        const fromFile = (typeof window.PORTAL_ONLINE_API_URL === "string") ? window.PORTAL_ONLINE_API_URL.trim() : "";
        return fromFile || (localStorage.getItem("toan11_online_api_url_v1") || "").trim();
    }

    async function refreshOnlineConfigFromServer() {
        const apiUrl = getPortalApiUrl();
        if (!apiUrl) return false;
        try {
            const resp = await fetch(apiUrl + "?action=getPublicConfig");
            const data = await resp.json();
            if (data && data.serverTime) {
                syncServerTimeOffset(data.serverTime);
            }
            if (data && data.ok) {
                if (data.config) {
                    localStorage.setItem("toan11_portal_config_v1", JSON.stringify(data.config));
                } else {
                    localStorage.removeItem("toan11_portal_config_v1");
                }
                if (bridge) {
                    if (typeof bridge.onConfigRefreshed === "function") bridge.onConfigRefreshed();
                    renderWatermark();
                    updateProctorPill();
                    updateTimerPauseLock();
                    updateRetryButtonsVisibility();
                    checkSchedule();
                    if (bridge.getState().submitted) applySubmittedVisibility();
                }
                return true;
            }
        } catch (e) {}
        return false;
    }

    async function ensureServerTimeSyncedIfOnline() {
        await refreshOnlineConfigFromServer();
    }

    function getProctorCfg() {
        const cfg = (bridge && bridge.getPortalConfig()) || {};
        return Object.assign({}, DEFAULT_PROCTOR, cfg.proctoring || {});
    }

    function getScheduleCfg() {
        const cfg = (bridge && bridge.getPortalConfig()) || {};
        return Object.assign({}, DEFAULT_SCHEDULE, cfg.schedule || {});
    }

    function isIOSDevice() {
        const ua = navigator.userAgent || "";
        return /iPhone|iPod/i.test(ua);
    }

    function supportsFullscreen() {
        if (isIOSDevice()) return false;
        const el = document.documentElement;
        return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen));
    }

    function isInFullscreen() {
        try {
            if (window.self !== window.top && window.top && window.top.document) {
                return !!(window.top.document.fullscreenElement || window.top.document.webkitFullscreenElement);
            }
        } catch (e) {}
        return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function requestFullscreenSafe() {
        if (!supportsFullscreen()) return;
        try {
            if (window.self !== window.top && window.parent) {
                window.parent.postMessage({ type: "proctorRequestFullscreen" }, "*");
            }
        } catch (e) {}
        try {
            const target = (window.self !== window.top && window.top && window.top.document)
                ? window.top.document.documentElement
                : document.documentElement;
            if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
            else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
        } catch (e) {}
    }

    function ensureProctorState() {
        const st = bridge.getState();
        if (!st.proctor || typeof st.proctor !== "object") {
            st.proctor = {
                started: false,
                leaves: 0,
                totalLeaveSec: 0,
                autoSubmitted: false,
                autoReason: "",
                logs: []
            };
        }
        if (!Array.isArray(st.proctor.logs)) st.proctor.logs = [];
        return st.proctor;
    }

    function nowTimeLabel() {
        const d = new Date();
        const pad = n => String(n).padStart(2, "0");
        return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    function formatDateTimeVN(ms) {
        try {
            return new Date(ms).toLocaleString("vi-VN", {
                hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric"
            });
        } catch (e) { return ""; }
    }

    function formatCountdown(sec) {
        const s = Math.max(0, Math.floor(sec));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const r = s % 60;
        const pad = n => String(n).padStart(2, "0");
        return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
    }

    function injectStyles() {
        if (document.getElementById("exam-proctor-styles")) return;
        const style = document.createElement("style");
        style.id = "exam-proctor-styles";
        style.textContent = `
            body.proctor-no-copy .question-card,
            body.proctor-no-copy .part-header,
            body.proctor-no-copy .solution-box,
            body.proctor-no-copy .hint-box {
                -webkit-user-select: none !important;
                user-select: none !important;
            }
            body.proctor-no-copy input,
            body.proctor-no-copy textarea,
            body.proctor-no-copy .short-answer-input {
                -webkit-user-select: text !important;
                user-select: text !important;
            }
            .proctor-pill {
                display: none;
                align-items: center;
                gap: 5px;
                padding: 4px 10px;
                border-radius: 999px;
                font-size: 12.5px;
                font-weight: 800;
                border: 1.5px solid #93c5fd;
                background: #eff6ff;
                color: #1d4ed8;
                white-space: nowrap;
            }
            .proctor-pill.show { display: inline-flex; }
            .proctor-pill.warn { background: #fef3c7; border-color: #f59e0b; color: #92400e; }
            .proctor-pill.danger { background: #fee2e2; border-color: #dc2626; color: #991b1b; }
            [data-theme="dark"] .proctor-pill { background: #1e3a5f; border-color: #3b82f6; color: #bfdbfe; }
            [data-theme="dark"] .proctor-pill.warn { background: #3b2a0a; border-color: #f59e0b; color: #fde68a; }
            [data-theme="dark"] .proctor-pill.danger { background: #3f151b; border-color: #ef4444; color: #fecaca; }

            @media (max-width: 640px) {
                .proctor-pill { padding: 3px 7px; font-size: 11px; }
            }

            .proctor-watermark {
                position: fixed;
                inset: 0;
                pointer-events: none !important;
                z-index: 240;
                background-repeat: repeat;
                opacity: 1;
            }

            .proctor-overlay {
                display: none;
                position: fixed;
                inset: 0;
                z-index: 480;
                background: rgba(15, 23, 42, 0.86);
                backdrop-filter: blur(8px);
                align-items: center;
                justify-content: center;
                padding: 16px;
            }
            .proctor-overlay.open { display: flex; }
            .proctor-card {
                background: var(--surface, #ffffff);
                color: var(--text, #1e293b);
                border: 1px solid var(--border, #cbd5e1);
                border-radius: 16px;
                width: 100%;
                max-width: 470px;
                padding: 24px 22px;
                text-align: center;
                box-shadow: 0 24px 55px rgba(0, 0, 0, 0.42);
            }
            .proctor-card h2 { margin: 8px 0 8px; font-size: 19px; font-weight: 800; }
            .proctor-card p { margin: 0 0 14px; font-size: 13.8px; color: var(--text-muted, #64748b); line-height: 1.55; }
            .proctor-rules {
                text-align: left;
                background: var(--surface-soft, #f8fafc);
                border: 1px solid var(--border-soft, #e2e8f0);
                border-radius: 10px;
                padding: 11px 14px;
                margin: 0 0 16px;
                font-size: 13px;
                line-height: 1.65;
            }
            .proctor-rules ul { margin: 4px 0 0; padding-left: 18px; }
            .proctor-countdown {
                font-size: 32px;
                font-weight: 900;
                color: var(--primary, #1d4ed8);
                font-variant-numeric: tabular-nums;
                margin: 8px 0 14px;
            }
            .proctor-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                width: 100%;
                padding: 11px 18px;
                border-radius: 10px;
                border: none;
                background: var(--primary, #1d4ed8);
                color: #ffffff;
                font-size: 14.5px;
                font-weight: 800;
                cursor: pointer;
                font-family: inherit;
            }
            .proctor-btn.warn-btn { background: #dc2626; }
            .proctor-btn:hover { opacity: 0.94; }

            .proctor-submitted-notice {
                margin-top: 14px;
                padding: 14px 16px;
                border-radius: 10px;
                background: #eff6ff;
                border: 1px solid #bfdbfe;
                color: #1e3a8a;
                font-size: 13.5px;
                line-height: 1.6;
                text-align: left;
            }
            .proctor-submitted-notice.danger {
                background: #fee2e2;
                border-color: #fca5a5;
                color: #991b1b;
            }
            [data-theme="dark"] .proctor-submitted-notice { background: #1e293b; border-color: #334155; color: #cbd5e1; }
            [data-theme="dark"] .proctor-submitted-notice.danger { background: #3f151b; border-color: #ef4444; color: #fecaca; }

            .proctor-hidden-answers #quiz-container,
            .proctor-hidden-answers #question-pager,
            .proctor-hidden-answers #sidebar,
            .proctor-hidden-answers #score-breakdown,
            .proctor-hidden-answers .review-bar {
                display: none !important;
            }
            .proctor-hidden-answers .page-layout {
                grid-template-columns: 1fr !important;
                max-width: 720px;
            }

            /* Màn chắn làm mờ tức thì khi phát hiện mất tiêu điểm / lớp phủ AI / chia đôi màn hình */
            body.proctor-blur-shield main,
            body.proctor-blur-shield #sidebar {
                filter: blur(20px) !important;
                opacity: 0.12 !important;
                pointer-events: none !important;
                user-select: none !important;
            }
            .proctor-shield-banner {
                display: none;
                position: fixed;
                inset: 0;
                z-index: 470;
                background: rgba(15, 23, 42, 0.78);
                backdrop-filter: blur(12px);
                align-items: center;
                justify-content: center;
                padding: 20px;
                text-align: center;
            }
            body.proctor-blur-shield .proctor-shield-banner { display: flex; }
            .proctor-shield-box {
                background: #0f172a;
                color: #f8fafc;
                border: 2px solid #ef4444;
                border-radius: 14px;
                max-width: 400px;
                width: 100%;
                padding: 22px 20px;
                box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
            }
            .proctor-shield-box h3 { margin: 8px 0 6px; font-size: 17px; color: #fca5a5; }
            .proctor-shield-box p { margin: 0; font-size: 13px; color: #cbd5e1; line-height: 1.55; }
        `;
        document.head.appendChild(style);
    }

    function ensureOverlayDOM() {
        if (!document.getElementById("proctor-schedule-overlay")) {
            const ov = document.createElement("div");
            ov.id = "proctor-schedule-overlay";
            ov.className = "proctor-overlay";
            ov.innerHTML = `<div class="proctor-card" id="proctor-schedule-card"></div>`;
            document.body.appendChild(ov);
        }
        if (!document.getElementById("proctor-start-overlay")) {
            const ov = document.createElement("div");
            ov.id = "proctor-start-overlay";
            ov.className = "proctor-overlay";
            ov.innerHTML = `<div class="proctor-card" id="proctor-start-card"></div>`;
            document.body.appendChild(ov);
        }
        if (!document.getElementById("proctor-warn-overlay")) {
            const ov = document.createElement("div");
            ov.id = "proctor-warn-overlay";
            ov.className = "proctor-overlay";
            ov.innerHTML = `<div class="proctor-card" id="proctor-warn-card"></div>`;
            document.body.appendChild(ov);
        }
        if (!document.getElementById("proctor-shield-banner")) {
            const sh = document.createElement("div");
            sh.id = "proctor-shield-banner";
            sh.className = "proctor-shield-banner";
            sh.innerHTML = `<div class="proctor-shield-box">
                <div style="font-size:34px;">🛡️</div>
                <h3 id="proctor-shield-title">Đề thi đang được che bảo vệ</h3>
                <p id="proctor-shield-desc">Hệ thống phát hiện màn hình mất tiêu điểm (lớp phủ AI / cửa sổ nổi / chia đôi màn hình). Hãy quay lại màn hình làm bài ngay!</p>
            </div>`;
            document.body.appendChild(sh);
        }
        const topLeft = document.querySelector(".topbar-left");
        if (topLeft && !document.getElementById("proctor-pill")) {
            const pill = document.createElement("span");
            pill.id = "proctor-pill";
            pill.className = "proctor-pill";
            topLeft.appendChild(pill);
        }
    }

    function renderWatermark() {
        const old = document.getElementById("proctor-watermark");
        const p = getProctorCfg();
        if (!p.enabled || !p.watermark || bridge.isTeacherPreview()) {
            if (old) old.remove();
            return;
        }
        const sess = bridge.getSession() || {};
        const devId = (localStorage.getItem("toan11_device_id_v1") || "").trim();
        const label = [sess.name || sess.username || "Học sinh", sess.username ? `(${sess.username})` : "", devId].filter(Boolean).join(" • ");
        const safeLabel = label.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        const isDark = document.documentElement.getAttribute("data-theme") === "dark";
        const fill = isDark ? "rgba(226,232,240,0.06)" : "rgba(15,23,42,0.055)";
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="190"><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" transform="rotate(-24 160 95)" fill="${fill}" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700">${safeLabel}</text></svg>`;
        const url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;

        let wm = old;
        if (!wm) {
            wm = document.createElement("div");
            wm.id = "proctor-watermark";
            wm.className = "proctor-watermark";
            document.body.appendChild(wm);
        }
        wm.style.backgroundImage = url;
    }

    function updateProctorPill() {
        const pill = document.getElementById("proctor-pill");
        if (!pill) return;
        const p = getProctorCfg();
        const pr = ensureProctorState();
        if (!p.enabled) {
            pill.className = "proctor-pill";
            return;
        }
        const max = Number(p.maxTabLeaves) || 0;
        const leaves = Number(pr.leaves) || 0;
        pill.className = "proctor-pill show" + (max > 0 && leaves >= max ? " danger" : (leaves > 0 ? " warn" : ""));
        pill.textContent = max > 0 ? `🛡️ ${leaves}/${max}` : `🛡️ ${leaves}`;
        pill.title = `Chế độ giám sát chặt chẽ — Đã rời màn hình: ${leaves} lần (${pr.totalLeaveSec || 0}s)` + (max > 0 ? ` / tối đa ${max} lần` : "");
    }

    function updateTimerPauseLock() {
        const p = getProctorCfg();
        const cfg = bridge.getPortalConfig() || {};
        const locked = !bridge.isTeacherPreview() && ((p.enabled && p.lockTimerPause !== false) || cfg.examMode === "exam");
        const btn = document.getElementById("timer-toggle");
        if (btn) btn.style.display = locked ? "none" : "";
        return locked;
    }

    function getUsedAttemptsCount() {
        const sess = bridge.getSession();
        const uname = sess && sess.username ? String(sess.username).toLowerCase() : "";
        const examId = bridge.getExamId();
        let count = 0;
        try {
            const local = JSON.parse(localStorage.getItem("toan11_exam_submissions_v1") || "[]");
            if (Array.isArray(local)) {
                count = local.filter(s =>
                    s.examId === examId &&
                    (!uname || String(s.studentUsername || "").toLowerCase() === uname)
                ).length;
            }
        } catch (e) {}
        const st = bridge.getState();
        if (st && st.submitted && count === 0) count = 1;
        return count;
    }

    function canStudentRetry() {
        if (bridge.isTeacherPreview()) return true;
        const p = getProctorCfg();
        const maxA = Number(p.maxAttempts) || 0;
        if (!p.enabled || maxA <= 0) return true;
        const cfg = bridge.getPortalConfig() || {};
        const grants = cfg.retryGrants || {};
        const sess = bridge.getSession();
        const uname = sess && sess.username ? String(sess.username).toLowerCase() : "";
        const grantKey = `${uname}__${bridge.getExamId()}`;
        const extra = Number(grants[grantKey]) || 0;
        const allowed = maxA + extra;
        const used = getUsedAttemptsCount();
        return used < allowed;
    }

    function updateRetryButtonsVisibility() {
        const allowed = canStudentRetry();
        const st = bridge.getState();
        // Nút trộn đề ở sidebar & nút làm lại ở bảng điểm
        document.querySelectorAll('button[onclick*="confirmRetry"]').forEach(btn => {
            if (!allowed && (st.submitted || getProctorCfg().enabled)) {
                btn.style.display = "none";
            } else {
                btn.style.display = "";
            }
        });
    }

    function showStartOverlayIfNeeded() {
        const ov = document.getElementById("proctor-start-overlay");
        const card = document.getElementById("proctor-start-card");
        if (!ov || !card) return false;
        const p = getProctorCfg();
        const st = bridge.getState();
        const pr = ensureProctorState();

        if (!p.enabled || st.submitted || pr.started || bridge.isTeacherPreview()) {
            ov.classList.remove("open");
            return false;
        }

        const needFs = !!(p.requireFullscreen && supportsFullscreen());
        const rules = [];
        if (p.detectTabSwitch !== false) {
            rules.push(p.maxTabLeaves > 0
                ? `Không chuyển tab, không gọi trợ lý AI (Gemini), cửa sổ nổi hay chia đôi màn hình — vượt quá <strong>${p.maxTabLeaves} lần</strong> sẽ <strong>tự động thu bài</strong>.`
                : `Mọi lần chuyển tab, mở lớp phủ AI hoặc rời màn hình đều được ghi nhật ký gửi giáo viên.`);
        }
        if (needFs) rules.push(`Bài thi mở ở chế độ <strong>Toàn màn hình</strong> — nhấn Esc thoát sẽ tính 1 lần vi phạm.`);
        if (p.blockCopyAndShortcuts !== false) rules.push(`Khóa sao chép đề, chuột phải và phím tắt chụp/soi mã.`);
        if (p.lockTimerPause !== false) rules.push(`Đồng hồ đếm ngược chạy liên tục, không thể tạm dừng.`);
        if (p.maxAttempts > 0) rules.push(`Giới hạn tối đa <strong>${p.maxAttempts} lượt nộp bài</strong> (trừ khi cô cấp quyền làm lại).`);
        if (p.hideAnswersAfterSubmit) rules.push(`Đáp án và lời giải chi tiết sẽ tạm ẩn sau khi nộp cho đến khi cô công bố.`);

        card.innerHTML = `
            <div style="font-size:36px;">🛡️</div>
            <h2>Chế độ Kiểm tra Giám sát chặt chẽ</h2>
            <p>Vui lòng đọc kỹ quy định phòng thi trước khi bắt đầu tính giờ:</p>
            <div class="proctor-rules">
                <strong>Quy định áp dụng:</strong>
                <ul>${rules.map(r => `<li>${r}</li>`).join("")}</ul>
            </div>
            <button type="button" class="proctor-btn" id="proctor-btn-begin">
                ${needFs ? "🖥️ Đồng ý & Bắt đầu (Toàn màn hình)" : "✅ Đồng ý & Bắt đầu làm bài"}
            </button>
        `;
        ov.classList.add("open");
        bridge.pauseTimerForGate(true);

        const beginBtn = document.getElementById("proctor-btn-begin");
        if (beginBtn) {
            beginBtn.onclick = () => {
                pr.started = true;
                captureBaselineViewport();
                bridge.saveState();
                ov.classList.remove("open");
                if (needFs) requestFullscreenSafe();
                bridge.pauseTimerForGate(false);
                setTimeout(checkSplitScreenViolation, 600);
            };
        }
        return true;
    }

    function showWarningModal(title, htmlBody, needFsReenter) {
        const ov = document.getElementById("proctor-warn-overlay");
        const card = document.getElementById("proctor-warn-card");
        if (!ov || !card) return;
        card.innerHTML = `
            <div style="font-size:38px;">⚠️</div>
            <h2 style="color:#dc2626;">${title}</h2>
            <p style="color:var(--text);">${htmlBody}</p>
            <button type="button" class="proctor-btn warn-btn" id="proctor-btn-ack">
                ${needFsReenter ? "🖥️ Quay lại Toàn màn hình & Tiếp tục" : "Tôi đã hiểu — Tiếp tục làm bài"}
            </button>
        `;
        ov.classList.add("open");
        const ack = document.getElementById("proctor-btn-ack");
        if (ack) {
            ack.onclick = () => {
                ov.classList.remove("open");
                if (needFsReenter) requestFullscreenSafe();
            };
        }
    }

    function recordViolation(type, detail) {
        const p = getProctorCfg();
        const st = bridge.getState();
        if (!p.enabled || st.submitted || bridge.isTeacherPreview()) return;
        const pr = ensureProctorState();
        if (!pr.started) return;

        pr.leaves = (Number(pr.leaves) || 0) + 1;
        const logEntry = { at: nowTimeLabel(), ts: Date.now(), type: type, detail: detail };
        pr.logs.push(logEntry);
        if (pr.logs.length > 60) pr.logs = pr.logs.slice(-60);
        updateProctorPill();
        bridge.saveState();
        sendLiveHeartbeat({ urgent: true, lastViolation: detail });

        const max = Number(p.maxTabLeaves) || 0;
        if (max > 0 && pr.leaves >= max) {
            const reason = `Tự thu bài: Vượt giới hạn ${max} lần rời màn hình / vi phạm giám sát`;
            pr.autoSubmitted = true;
            pr.autoReason = reason;
            pr.logs.push({ at: nowTimeLabel(), ts: Date.now(), type: "auto_submit", detail: reason });
            bridge.saveState();
            isSplitScreen = false;
            setBlurShield(false);
            const warnOv = document.getElementById("proctor-warn-overlay");
            if (warnOv) warnOv.classList.remove("open");
            bridge.forceAutoSubmit(reason);
            return;
        }

        const remainText = max > 0
            ? `Nếu vượt quá <strong>${max} lần</strong>, hệ thống sẽ <strong>tự động thu bài ngay lập tức</strong>.`
            : `Mọi lần rời màn hình đều được lưu trong nhật ký gửi giáo viên.`;
        const countLabel = max > 0 ? `Lần ${pr.leaves} / ${max}` : `Lần thứ ${pr.leaves}`;
        const needFs = !!(p.requireFullscreen && supportsFullscreen() && !isInFullscreen());
        warningPendingMsg = `Hệ thống ghi nhận: <strong>${detail}</strong>.<br>${remainText}`;
        showWarningModal(`Cảnh báo giám sát (${countLabel})`, warningPendingMsg, needFs);
    }

    function isMonitoringActive() {
        if (!bridge) return false;
        const p = getProctorCfg();
        const st = bridge.getState();
        if (!p.enabled || !p.detectTabSwitch || st.submitted || bridge.isTeacherPreview()) return false;
        const pr = ensureProctorState();
        return !!pr.started;
    }



    function playStudentAlertTone() {
        try {
            if (navigator.vibrate) navigator.vibrate([180, 80, 180]);
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.value = 780;
            gain.gain.value = 0.09;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.22);
        } catch (e) {}
    }

    function handleRemoteTeacherCommand(cmd) {
        if (!cmd || !cmd.id || !cmd.type || !bridge) return;
        const st = bridge.getState ? bridge.getState() : {};
        if (st.submitted || bridge.isTeacherPreview()) return;
        const pr = ensureProctorState();
        if (cmd.id === lastHandledCommandId || cmd.id === pr.lastHandledCmdId) return;

        lastHandledCommandId = cmd.id;
        pr.lastHandledCmdId = cmd.id;
        bridge.saveState();
        sendLiveHeartbeat({ urgent: true, ackCommandId: cmd.id });

        const msgText = String(cmd.message || "").trim();
        if (cmd.type === "warn") {
            playStudentAlertTone();
            const detail = "Nhắc nhở từ giáo viên: " + (msgText || "Hãy tập trung làm bài, không rời khỏi màn hình!");
            pr.logs.push({ at: nowTimeLabel(), ts: Date.now(), type: "teacher_warn", detail });
            if (pr.logs.length > 60) pr.logs = pr.logs.slice(-60);
            bridge.saveState();
            const safeMsg = detail.replace(/</g, "&lt;").replace(/>/g, "&gt;");
            showWarningModal("📢 Nhắc nhở trực tiếp từ giáo viên", `<strong style="font-size:15px;">${safeMsg}</strong><br><br>Giáo viên đang theo dõi trực tiếp phòng thi. Em vui lòng chấp hành nghiêm túc quy định!`, false);
        } else if (cmd.type === "force_submit") {
            playStudentAlertTone();
            const reason = "Giáo viên thu bài trực tiếp từ xa" + (msgText ? ": " + msgText : "");
            pr.autoSubmitted = true;
            pr.autoReason = reason;
            pr.logs.push({ at: nowTimeLabel(), ts: Date.now(), type: "auto_submit", detail: reason });
            bridge.saveState();
            isSplitScreen = false;
            setBlurShield(false);
            const warnOv = document.getElementById("proctor-warn-overlay");
            if (warnOv) warnOv.classList.remove("open");
            bridge.forceAutoSubmit(reason);
        }
    }

    function sendLiveHeartbeat(extra) {
        try {
            if (!bridge || bridge.isTeacherPreview()) return;
            const sess = bridge.getSession && bridge.getSession();
            if (!sess || !sess.username) return;
            const apiUrl = getPortalApiUrl();
            if (!apiUrl || !apiUrl.startsWith("/api/")) return;
            const now = Date.now();
            const isUrgent = !!(extra && extra.urgent);
            if (!isUrgent && now - lastLiveSentAt < 2500) return;
            lastLiveSentAt = now;

            const st = bridge.getState ? bridge.getState() : {};
            const pr = ensureProctorState();
            const tel = (typeof bridge.getLiveTelemetry === "function") ? bridge.getLiveTelemetry() : {};
            const payload = {
                username: sess.username,
                studentName: sess.name || sess.username,
                studentClass: sess.className || "",
                grade: tel.grade || "11",
                examId: bridge.getExamId ? bridge.getExamId() : "",
                examTitle: tel.examTitle || "",
                deviceId: sess.deviceId || "",
                status: (extra && extra.status) || (st.submitted ? "submitted" : "active"),
                currentQIdx: tel.currentQIdx || 0,
                currentQLabel: tel.currentQLabel || "",
                answeredCount: tel.answeredCount || 0,
                totalQuestions: tel.totalQuestions || 22,
                remainingSec: Math.max(0, Number(st.remainingSec) || 0),
                tabLeaves: Number(pr.leaves) || 0,
                leaveSec: Number(pr.totalLeaveSec) || 0,
                lastViolation: (extra && extra.lastViolation) || "",
                lastViolationAt: (extra && extra.lastViolation) ? now : 0,
                blurActive: document.body.classList.contains("proctor-blur-shield") && !st.submitted,
                startedAtMs: liveStartedAtMs,
                submittedScore: (extra && extra.submittedScore != null) ? extra.submittedScore : null,
                ackCommandId: (extra && extra.ackCommandId) ? String(extra.ackCommandId) : ""
            };
            fetch("/api/live", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                keepalive: true
            }).then(r => r.ok ? r.json() : null).then(data => {
                if (data && data.ok && data.command) {
                    handleRemoteTeacherCommand(data.command);
                }
            }).catch(() => {});
        } catch (e) {}
    }

    function setBlurShield(on, mode) {
        if (!on || !isMonitoringActive()) {
            document.body.classList.remove("proctor-blur-shield");
            return;
        }
        const desc = document.getElementById("proctor-shield-desc");
        if (desc) {
            if (mode === "split" || isSplitScreen) {
                desc.textContent = "Hệ thống phát hiện chia đôi màn hình hoặc thu nhỏ cửa sổ làm bài. Hãy tắt chia đôi màn hình / phóng to trình duyệt để tiếp tục!";
            } else {
                desc.textContent = "Hệ thống phát hiện màn hình mất tiêu điểm (lớp phủ AI / cửa sổ nổi / chuyển ứng dụng). Hãy quay lại màn hình làm bài ngay!";
            }
        }
        const wasOn = document.body.classList.contains("proctor-blur-shield");
        document.body.classList.add("proctor-blur-shield");
        if (!wasOn) sendLiveHeartbeat({ urgent: true });
    }

    function isPortalFocused() {
        try {
            if (document.hidden) return false;
            if (window.top && window.top.document) {
                if (window.top.document.hidden) return false;
                if (typeof window.top.document.hasFocus === "function") {
                    return window.top.document.hasFocus();
                }
            }
        } catch (e) {}
        return typeof document.hasFocus === "function" ? document.hasFocus() : true;
    }

    function getTopViewportMetrics() {
        let topWin = window;
        try { if (window.top && window.top.innerWidth) topWin = window.top; } catch (e) {}
        const ow = Number(topWin.outerWidth || topWin.innerWidth) || 0;
        const oh = Number(topWin.outerHeight || topWin.innerHeight) || 0;
        const sw = Number((topWin.screen && (topWin.screen.availWidth || topWin.screen.width)) || 0);
        const sh = Number((topWin.screen && (topWin.screen.availHeight || topWin.screen.height)) || 0);
        return { ow, oh, sw, sh, area: ow * oh, screenArea: sw * sh };
    }

    function captureBaselineViewport() {
        const m = getTopViewportMetrics();
        if (m.area > 0) baselineArea = m.area;
    }

    function isTouchMobileDevice() {
        const ua = navigator.userAgent || "";
        return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    }

    function checkSplitScreenViolation() {
        if (!isMonitoringActive()) return;
        // Không báo oan khi học sinh bấm vào ô nhập đáp án (mở bàn phím ảo)
        const act = document.activeElement;
        if (act && ["INPUT", "TEXTAREA", "SELECT"].includes((act.tagName || "").toUpperCase())) return;

        const m = getTopViewportMetrics();
        if (m.area <= 0 || m.screenArea <= 0) return;
        const areaRatio = m.area / m.screenArea;
        const shrunkFromStart = baselineArea > 0 && (m.area < baselineArea * 0.70);
        const isMobileSplit = isTouchMobileDevice() && areaRatio < 0.66;
        const isDesktopSplit = !isTouchMobileDevice() && shrunkFromStart && areaRatio < 0.62;

        if (isMobileSplit || isDesktopSplit) {
            isSplitScreen = true;
            const now = Date.now();
            setBlurShield(true, "split");
            if (now - lastSplitWarnTs < 6000) return;
            lastSplitWarnTs = now;
            recordViolation("split_screen", "Phát hiện chia đôi màn hình hoặc thu nhỏ cửa sổ làm bài");
        } else {
            isSplitScreen = false;
            if (isPortalFocused() && !isAway) {
                setBlurShield(false);
            }
        }
    }

    function handleLeave(reason) {
        if (!isMonitoringActive()) return;
        const act = document.activeElement;
        if (!document.hidden && act && (act.tagName || "").toUpperCase() === "SELECT") return;
        setBlurShield(true, "focus");

        const now = Date.now();
        if (isAway || (now - lastLeaveTs < 1200)) return;
        isAway = true;
        awayStartTs = now;
        lastLeaveTs = now;
        recordViolation("tab_leave", reason || "Rời khỏi màn hình làm bài");
    }

    function handleReturn() {
        if (isPortalFocused() && !isSplitScreen) setBlurShield(false);
        if (!isAway) return;
        isAway = false;
        unfocusedStreak = 0;
        const sec = Math.max(1, Math.round((Date.now() - awayStartTs) / 1000));
        const pr = ensureProctorState();
        pr.totalLeaveSec = (Number(pr.totalLeaveSec) || 0) + sec;
        // Cập nhật thời lượng vào bản ghi rời tab gần nhất
        for (let i = pr.logs.length - 1; i >= 0; i--) {
            if (pr.logs[i].type === "tab_leave" && !pr.logs[i].detail.includes("giây")) {
                pr.logs[i].detail += ` (${sec} giây)`;
                break;
            }
        }
        updateProctorPill();
        bridge.saveState();
        sendLiveHeartbeat({ urgent: true });
    }

    function handleFullscreenExited() {
        const p = getProctorCfg();
        const st = bridge.getState();
        if (!p.enabled || !p.requireFullscreen || !supportsFullscreen() || st.submitted || bridge.isTeacherPreview()) return;
        const pr = ensureProctorState();
        if (!pr.started) return;
        if (!isInFullscreen()) {
            const now = Date.now();
            if (now - lastLeaveTs < 1000) return;
            lastLeaveTs = now;
            recordViolation("fullscreen_exit", "Thoát chế độ toàn màn hình");
        }
    }

    function checkSchedule() {
        const ov = document.getElementById("proctor-schedule-overlay");
        const card = document.getElementById("proctor-schedule-card");
        if (!ov || !card) return "open";
        const sc = getScheduleCfg();
        const st = bridge.getState();

        if (!sc.enabled || bridge.isTeacherPreview()) {
            ov.classList.remove("open");
            return "open";
        }

        const now = getTrustedNow();
        const startMs = sc.startAt ? new Date(sc.startAt).getTime() : 0;
        const endMs = sc.endAt ? new Date(sc.endAt).getTime() : Infinity;

        if (startMs && now < startMs && !st.submitted) {
            const diffSec = Math.ceil((startMs - now) / 1000);
            card.innerHTML = `
                <div style="font-size:38px;">⏰</div>
                <h2>Đề thi chưa đến giờ mở</h2>
                <p>Thời gian mở đề: <strong>${formatDateTimeVN(startMs)}</strong>${endMs < Infinity ? `<br>Thời gian đóng đề: <strong>${formatDateTimeVN(endMs)}</strong>` : ""}</p>
                <div class="proctor-countdown">${formatCountdown(diffSec)}</div>
                <p style="font-size:12.5px; margin-bottom:0;">Trang sẽ tự động mở ngay khi đến giờ, em không cần tải lại.</p>
            `;
            ov.classList.add("open");
            bridge.pauseTimerForGate(true);
            return "before";
        }

        if (endMs < Infinity && now >= endMs) {
            if (!st.submitted) {
                const pr = ensureProctorState();
                const hasWork = pr.started || Object.keys(st.answers || {}).length > 0;
                if (hasWork && sc.autoSubmitAtEnd !== false) {
                    const reason = `Hết khung giờ đóng đề (${formatDateTimeVN(endMs)})`;
                    pr.autoSubmitted = true;
                    pr.autoReason = reason;
                    pr.logs.push({ at: nowTimeLabel(), ts: Date.now(), type: "auto_submit", detail: reason });
                    bridge.saveState();
                    isSplitScreen = false;
                    setBlurShield(false);
                    ov.classList.remove("open");
                    bridge.forceAutoSubmit(reason);
                    return "submitted";
                }
                card.innerHTML = `
                    <div style="font-size:38px;">🔒</div>
                    <h2>Đã hết thời gian mở đề</h2>
                    <p>Khung giờ làm bài đã kết thúc lúc <strong>${formatDateTimeVN(endMs)}</strong>.<br>Vui lòng liên hệ giáo viên nếu em cần mở lại đề.</p>
                `;
                ov.classList.add("open");
                bridge.pauseTimerForGate(true);
                return "after";
            }
        }

        // Trong khung giờ thi: đồng bộ thời gian còn lại nếu gần đến giờ đóng đề
        if (endMs < Infinity && !st.submitted) {
            const remainUntilClose = Math.max(0, Math.floor((endMs - now) / 1000));
            if (remainUntilClose < st.remainingSec) {
                st.remainingSec = remainUntilClose;
            }
        }

        if (ov.classList.contains("open")) {
            ov.classList.remove("open");
            const startBlocked = showStartOverlayIfNeeded();
            if (!startBlocked) bridge.pauseTimerForGate(false);
        }
        return "open";
    }

    function applySubmittedVisibility() {
        const st = bridge.getState();
        const p = getProctorCfg();
        const pr = ensureProctorState();
        const hideAns = !!(st.submitted && p.hideAnswersAfterSubmit && !bridge.isTeacherPreview());
        const hideScore = !!(hideAns && p.hideScoreAfterSubmit);
        if (st.submitted) {
            isSplitScreen = false;
            setBlurShield(false);
        }

        document.body.classList.toggle("proctor-hidden-answers", hideAns);
        if (hideAns) {
            st.solutionsHiddenByProctor = true;
            bridge.saveState();
        } else if (st.submitted && st.solutionsHiddenByProctor) {
            st.solutionsHiddenByProctor = false;
            st.solutionsVisible = true;
            if (typeof bridge.onAnswersPublished === "function") {
                bridge.onAnswersPublished();
            } else {
                document.querySelectorAll(".solution-box").forEach(el => { el.style.display = "block"; });
                const solBtn = document.getElementById("btn-toggle-all-sol");
                if (solBtn) solBtn.textContent = "👁 Ẩn lời giải";
                bridge.saveState();
            }
        }

        const sb = document.getElementById("score-board");
        if (!sb || !st.submitted) return;

        const finalScoreEl = document.getElementById("final-score");
        const remarkEl = document.getElementById("score-remark");
        if (hideScore && finalScoreEl) {
            finalScoreEl.textContent = "🔒 Đã nộp bài";
        }
        if (hideAns && remarkEl) {
            remarkEl.textContent = "Bài làm của em đã được hệ thống ghi nhận an toàn.";
        }

        let notice = document.getElementById("proctor-submitted-notice");
        if (!notice) {
            notice = document.createElement("div");
            notice.id = "proctor-submitted-notice";
            notice.className = "proctor-submitted-notice";
            sb.appendChild(notice);
        }

        const parts = [];
        if (pr.autoSubmitted && pr.autoReason) {
            parts.push(`<strong>🚨 Lưu ý:</strong> ${pr.autoReason}.`);
        }
        if (p.enabled) {
            const leaves = Number(pr.leaves) || 0;
            const sec = Number(pr.totalLeaveSec) || 0;
            parts.push(`<strong>🛡️ Giám sát:</strong> ${leaves === 0 ? "✅ Không phát hiện rời màn hình" : `⚠️ Rời màn hình ${leaves} lần (tổng ${sec} giây)`}.`);
        }
        if (hideAns) {
            parts.push(`<strong>🙈 Đáp án & lời giải chi tiết:</strong> Đang tạm ẩn theo cài đặt của cô để bảo mật bài kiểm tra. Khi cô bấm <em>Công bố đáp án</em>, em bấm nút bên dưới (hoặc tải lại trang) để xem đầy đủ lời giải.<div style="margin-top:10px;"><button type="button" id="proctor-check-publish-btn" style="background:var(--primary,#1d4ed8); color:#fff; border:none; border-radius:8px; padding:7px 14px; font-size:13px; font-weight:700; cursor:pointer; font-family:inherit;">🔄 Kiểm tra cô đã công bố đáp án chưa</button></div>`);
        }

        if (parts.length > 0) {
            notice.className = "proctor-submitted-notice" + (pr.autoSubmitted ? " danger" : "");
            notice.innerHTML = parts.join("<br>");
            notice.style.display = "block";
            const checkBtn = document.getElementById("proctor-check-publish-btn");
            if (checkBtn) {
                checkBtn.addEventListener("click", async () => {
                    checkBtn.disabled = true;
                    checkBtn.textContent = "⏳ Đang kiểm tra...";
                    await refreshOnlineConfigFromServer();
                    const stillHidden = !!(bridge.getState().submitted && getProctorCfg().hideAnswersAfterSubmit && !bridge.isTeacherPreview());
                    if (!stillHidden) {
                        bridge.showToast("📢 Cô đã công bố đáp án & lời giải chi tiết!");
                    } else {
                        checkBtn.disabled = false;
                        checkBtn.textContent = "🔄 Kiểm tra cô đã công bố đáp án chưa";
                        bridge.showToast("⏳ Cô chưa công bố đáp án — em kiểm tra lại sau nhé!");
                    }
                });
            }
        } else {
            notice.style.display = "none";
        }

        updateRetryButtonsVisibility();
    }

    function bindProctorEvents() {
        if (eventsBound) return;
        eventsBound = true;

        const isEmbedded = window.self !== window.top;

        // 1. Visibility change (hoạt động cả khi nhúng iframe lẫn mở trực tiếp)
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) handleLeave("Chuyển tab hoặc thu nhỏ trình duyệt");
            else handleReturn();
        });

        // 2. Bắt mất tiêu điểm chính xác bằng window.top.document.hasFocus()
        //    -> Bắt nhạy lớp phủ AI (Gemini Overlay / Circle to Search), cửa sổ nổi, thanh thông báo
        //    -> KHÔNG báo oan khi bấm vào đề thi hoặc máy tính Casio 580!
        const onWindowBlurCheck = () => {
            setTimeout(() => {
                if (!isMonitoringActive()) return;
                const act = document.activeElement;
                if (act && (act.tagName || "").toUpperCase() === "SELECT") return;
                if (isPortalFocused()) return;
                handleLeave("Mất tiêu điểm màn hình (lớp phủ AI / cửa sổ nổi / chuyển ứng dụng)");
            }, 90);
        };
        window.addEventListener("blur", onWindowBlurCheck);
        window.addEventListener("focus", handleReturn);
        document.addEventListener("pointerdown", () => {
            if (isPortalFocused()) handleReturn();
        }, true);

        const scheduleSplitCheck = () => {
            if (splitResizeTimer) clearTimeout(splitResizeTimer);
            splitResizeTimer = setTimeout(checkSplitScreenViolation, 450);
        };
        window.addEventListener("resize", scheduleSplitCheck);

        if (!isEmbedded) {
            document.addEventListener("fullscreenchange", handleFullscreenExited);
            document.addEventListener("webkitfullscreenchange", handleFullscreenExited);
        } else {
            // Khi nhúng trong index.html: nhận thêm sự kiện từ cửa sổ cha
            window.addEventListener("message", (ev) => {
                const d = ev && ev.data;
                if (!d || typeof d !== "object") return;
                if (d.type === "proctorLeave") handleLeave(d.reason || "Mất tiêu điểm (lớp phủ AI / chuyển ứng dụng)");
                else if (d.type === "proctorReturn") handleReturn();
                else if (d.type === "proctorFullscreenExit") handleFullscreenExited();
                else if (d.type === "proctorParentResize") scheduleSplitCheck();
            });
        }

        // Watchdog 500ms bắt các lớp phủ hệ thống (Android Gemini Overlay) chiếm focus âm thầm không bắn blur
        if (focusWatchdog) clearInterval(focusWatchdog);
        focusWatchdog = setInterval(() => {
            if (!isMonitoringActive()) {
                unfocusedStreak = 0;
                isSplitScreen = false;
                setBlurShield(false);
                return;
            }
            const act = document.activeElement;
            if (act && (act.tagName || "").toUpperCase() === "SELECT") return;
            if (!isPortalFocused()) {
                unfocusedStreak++;
                setBlurShield(true, "focus");
                if (unfocusedStreak >= 2 && !isAway) {
                    handleLeave("Mất tiêu điểm màn hình (lớp phủ trợ lý AI / cửa sổ nổi)");
                }
            } else {
                unfocusedStreak = 0;
                if (isAway) handleReturn();
                else if (!isSplitScreen) setBlurShield(false);
                else setBlurShield(true, "split");
            }
        }, 500);

        // 3. Chặn copy / chuột phải / phím tắt gian lận
        const isEditableTarget = (el) => {
            if (!el) return false;
            const tag = (el.tagName || "").toUpperCase();
            return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
        };

        document.addEventListener("contextmenu", (e) => {
            const p = getProctorCfg();
            if (!p.enabled || !p.blockCopyAndShortcuts || bridge.isTeacherPreview() || bridge.getState().submitted) return;
            if (isEditableTarget(e.target)) return;
            e.preventDefault();
            bridge.showToast("🛡️ Đang bật giám sát — đã khóa chuột phải!");
        });

        ["copy", "cut", "dragstart"].forEach(evtName => {
            document.addEventListener(evtName, (e) => {
                const p = getProctorCfg();
                if (!p.enabled || !p.blockCopyAndShortcuts || bridge.isTeacherPreview() || bridge.getState().submitted) return;
                if (isEditableTarget(e.target)) return;
                e.preventDefault();
                bridge.showToast("🛡️ Không cho phép sao chép nội dung đề thi!");
            });
        });

        document.addEventListener("keydown", (e) => {
            const p = getProctorCfg();
            if (!p.enabled || !p.blockCopyAndShortcuts || bridge.isTeacherPreview() || bridge.getState().submitted) return;
            const k = (e.key || "").toLowerCase();
            const ctrl = e.ctrlKey || e.metaKey;
            const inInput = isEditableTarget(e.target);

            const isDevTools = (e.key === "F12") || (ctrl && e.shiftKey && ["i", "j", "c"].includes(k)) || (ctrl && k === "u");
            const isCopyOrPrint = (!inInput && ctrl && ["c", "a", "x", "s", "p"].includes(k)) || (ctrl && k === "p") || (e.key === "PrintScreen");

            if (isDevTools || isCopyOrPrint) {
                e.preventDefault();
                const pr = ensureProctorState();
                pr.logs.push({ at: nowTimeLabel(), ts: Date.now(), type: "shortcut", detail: `Chặn phím tắt (${ctrl ? "Ctrl+" : ""}${e.shiftKey ? "Shift+" : ""}${e.key})` });
                if (pr.logs.length > 60) pr.logs = pr.logs.slice(-60);
                bridge.saveState();
                bridge.showToast("🛡️ Phím tắt này bị khóa trong chế độ giám sát!");
            }
        });
    }

    function cleanHtmlText(html) {
        return String(html || "")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function buildSubmissionDetails(rawParts, currentParts, answers, checked) {
        const optionLetters = ["A", "B", "C", "D"];
        const currentById = {};
        (currentParts || []).forEach(part => {
            (part.questions || []).forEach(q => { currentById[q.id] = q; });
        });

        const details = [];
        (rawParts || []).forEach((rawPart, pIdx) => {
            (rawPart.questions || []).forEach((rawQ, qIdx) => {
                const q = currentById[rawQ.id] || rawQ;
                const res = (checked && checked[q.id]) || { status: "wrong", earned: 0, maxPoints: q.points || 0 };
                let ansText = "(Bỏ trống)";
                let correctText = "";

                if (q.type === "mcq") {
                    const chosen = answers ? answers[q.id] : undefined;
                    if (chosen !== undefined && chosen !== null && q.options && q.options[chosen] !== undefined) {
                        ansText = `${optionLetters[chosen]}) ${cleanHtmlText(q.options[chosen])}`;
                    }
                    if (q.options && q.options[q.correct] !== undefined) {
                        correctText = `${optionLetters[q.correct]}) ${cleanHtmlText(q.options[q.correct])}`;
                    }
                } else if (q.type === "tf") {
                    const tfAns = (answers && answers[q.id]) || {};
                    ansText = (q.statements || []).map(st => {
                        const v = tfAns[st.id];
                        return `${st.id}:${v === "T" ? "Đ" : (v === "F" ? "S" : "—")}`;
                    }).join(" • ");
                    correctText = (q.statements || []).map(st => `${st.id}:${st.correct === "T" ? "Đ" : "S"}`).join(" • ");
                } else if (q.type === "short") {
                    const val = answers ? String(answers[q.id] || "").trim() : "";
                    ansText = val || "(Bỏ trống)";
                    correctText = String(q.correct || "");
                }

                details.push({
                    qid: q.id,
                    part: rawPart.partKey,
                    label: `P${pIdx + 1} - Câu ${qIdx + 1}`,
                    type: q.type,
                    status: res.status || "wrong",
                    earned: Math.round(Number(res.earned || 0) * 100) / 100,
                    max: Math.round(Number(res.maxPoints || q.points || 0) * 100) / 100,
                    ans: ansText,
                    correctAns: correctText
                });
            });
        });
        return details;
    }

    function getProctorSubmissionMeta() {
        const p = getProctorCfg();
        const pr = ensureProctorState();
        const leaves = Number(pr.leaves) || 0;
        const status = pr.autoSubmitted ? "auto_submitted" : (leaves > 0 ? "warn" : "clean");
        return {
            enabled: !!p.enabled,
            leaves: leaves,
            totalLeaveSec: Number(pr.totalLeaveSec) || 0,
            status: status,
            autoSubmitted: !!pr.autoSubmitted,
            autoReason: pr.autoReason || "",
            logs: Array.isArray(pr.logs) ? pr.logs.slice(0, 60) : []
        };
    }

    function init(b) {
        bridge = b;
        injectStyles();
        ensureOverlayDOM();
        ensureProctorState();

        const p = getProctorCfg();
        document.body.classList.toggle("proctor-no-copy", !!(p.enabled && p.blockCopyAndShortcuts && !bridge.isTeacherPreview()));
        renderWatermark();
        updateProctorPill();
        updateTimerPauseLock();
        updateRetryButtonsVisibility();
        bindProctorEvents();

        const schedStatus = checkSchedule();
        if (schedStatus === "open") {
            const blockedByStart = showStartOverlayIfNeeded();
            if (!blockedByStart) {
                captureBaselineViewport();
                setTimeout(checkSplitScreenViolation, 600);
            }
        }
        ensureServerTimeSyncedIfOnline();
        if (bridge.getState().submitted) {
            setBlurShield(false);
            applySubmittedVisibility();
        }

        if (scheduleTicker) clearInterval(scheduleTicker);
        scheduleTicker = setInterval(() => {
            if (bridge) checkSchedule();
        }, 1000);
        liveStartedAtMs = Date.now();
        if (liveHeartbeatTimer) clearInterval(liveHeartbeatTimer);
        sendLiveHeartbeat({ urgent: true });
        liveHeartbeatTimer = setInterval(() => {
            if (bridge && !bridge.getState().submitted) sendLiveHeartbeat();
        }, 4000);
    }

    window.ExamProctor = {
        init,
        getTrustedNow,
        syncServerTimeOffset,
        renderWatermark,
        updateTimerPauseLock,
        canStudentRetry,
        updateRetryButtonsVisibility,
        applySubmittedVisibility,
        buildSubmissionDetails,
        getProctorSubmissionMeta,
        sendLiveHeartbeat,
        shouldHideAnswersNow() {
            if (!bridge) return false;
            const p = getProctorCfg();
            return !!(p.hideAnswersAfterSubmit && !bridge.isTeacherPreview());
        }
    };
})();
