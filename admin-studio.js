/* ==========================================================================
   ADMIN STUDIO v4.5 — Trình soạn/nhập đề (.docx), Điều khiển Live & Phiếu điểm Zalo
   Dùng chung cho cả Cổng Toán THPT (Cô Mộng) và Cổng Hóa THPT (Thầy Vỹ)
   ========================================================================== */
(function (global) {
    "use strict";

    function isChemistryPortal() {
        const t = (document.title || "").toLowerCase();
        return t.includes("hóa") || t.includes("hoa");
    }

    function getPortalMeta() {
        const isChem = isChemistryPortal();
        let cfg = null;
        try { if (typeof getConfig === "function") cfg = getConfig(); } catch (e) {}
        return {
            isChem,
            subject: isChem ? "Hóa học THPT" : "Toán THPT",
            subjectShort: isChem ? "Hóa" : "Toán",
            idPrefix: isChem ? "hoa" : "k",
            teacherName: (cfg && cfg.teacherName) || (isChem ? "Thầy Vỹ" : "Cô Mộng"),
            teacherPronoun: isChem ? "thầy" : "cô",
            primaryHex: isChem ? "#0f766e" : "#1d4ed8",
            accentHex: isChem ? "#0d9488" : "#0f766e",
            defaultDuration: isChem ? 50 : 90
        };
    }

    function esc(s) {
        if (typeof escapeHtml === "function") return escapeHtml(s);
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function fmtScore(n) {
        const v = Number(n) || 0;
        return v.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1").replace(".", ",");
    }

    function toast(msg) {
        if (typeof showToast === "function") showToast(msg);
        else alert(msg);
    }

    function adminPass() {
        return typeof getSessionAdminPass === "function" ? getSessionAdminPass() : "admin123";
    }

    function slugifyId(str) {
        return String(str || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d").replace(/Đ/g, "D")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 36);
    }

    /* ======================================================================
       INJECT SHARED STYLES & MODALS (ZERO DUPLICATE IDs)
       ====================================================================== */
    let uiBootstrapped = false;
    function ensureStudioUI() {
        if (uiBootstrapped) return;
        uiBootstrapped = true;

        if (!document.getElementById("admin-studio-css")) {
            const st = document.createElement("style");
            st.id = "admin-studio-css";
            st.textContent = `
                .st-backdrop {
                    display:none; position:fixed; inset:0; background:rgba(15,23,42,0.62);
                    backdrop-filter:blur(3px); z-index:1600; align-items:center; justify-content:center;
                    padding:14px; overflow-y:auto;
                }
                .st-backdrop.open { display:flex; }
                .st-modal {
                    background:var(--surface,#fff); color:var(--text,#1e293b);
                    border:1px solid var(--border,#cbd5e1); border-radius:16px;
                    width:100%; max-width:1020px; max-height:92vh;
                    display:flex; flex-direction:column; overflow:hidden;
                    box-shadow:0 24px 60px rgba(0,0,0,0.35);
                }
                .st-modal.st-sm { max-width:520px; }
                .st-modal.st-md { max-width:860px; }
                .st-head {
                    padding:14px 18px; border-bottom:1px solid var(--border-soft,#e2e8f0);
                    display:flex; align-items:center; justify-content:space-between; gap:10px;
                    background:var(--surface-soft,#f8fafc); flex-wrap:wrap;
                }
                .st-head h3 { margin:0; font-size:16px; color:var(--primary,#1d4ed8); display:flex; align-items:center; gap:8px; }
                .st-tabs {
                    display:flex; gap:6px; padding:10px 18px; border-bottom:1px solid var(--border-soft,#e2e8f0);
                    background:var(--surface,#fff); flex-wrap:wrap; align-items:center;
                }
                .st-tab {
                    border:1px solid var(--border,#cbd5e1); background:var(--surface-soft,#f8fafc);
                    color:var(--text,#1e293b); padding:7px 13px; border-radius:9px; font-weight:700;
                    font-size:13px; cursor:pointer; font-family:inherit;
                }
                .st-tab.active {
                    background:var(--primary,#1d4ed8); color:#fff; border-color:var(--primary,#1d4ed8);
                }
                .st-body { padding:16px 18px; overflow-y:auto; flex:1; }
                .st-foot {
                    padding:12px 18px; border-top:1px solid var(--border-soft,#e2e8f0);
                    background:var(--surface-soft,#f8fafc); display:flex; justify-content:space-between;
                    align-items:center; gap:10px; flex-wrap:wrap;
                }
                .st-dropzone {
                    border:2px dashed var(--primary,#1d4ed8); border-radius:12px; padding:18px;
                    text-align:center; background:var(--surface-soft,#f8fafc); margin-bottom:12px;
                }
                .st-meta-grid {
                    display:grid; grid-template-columns:110px 140px 160px 110px 1fr; gap:10px;
                    margin-bottom:12px; align-items:end;
                }
                .st-summary-bar {
                    display:flex; justify-content:space-between; align-items:center; gap:10px;
                    flex-wrap:wrap; padding:10px 12px; border-radius:10px;
                    background:var(--surface-soft,#f8fafc); border:1px solid var(--border-soft,#e2e8f0);
                    margin-bottom:12px; font-size:13px;
                }
                .st-part-box {
                    border:1px solid var(--border-soft,#e2e8f0); border-radius:12px;
                    padding:12px; margin-bottom:14px; background:var(--surface,#fff);
                }
                .st-part-head {
                    display:flex; justify-content:space-between; align-items:center; gap:8px;
                    margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid var(--border-soft,#e2e8f0);
                    flex-wrap:wrap;
                }
                .st-q-card {
                    border:1px solid var(--border-soft,#e2e8f0); border-radius:10px;
                    padding:12px; margin-bottom:10px; background:var(--surface-soft,#f8fafc);
                }
                .st-q-head {
                    display:flex; justify-content:space-between; align-items:center; gap:8px;
                    margin-bottom:8px; flex-wrap:wrap;
                }
                .st-opt-row {
                    display:flex; align-items:center; gap:8px; margin-bottom:6px;
                }
                .st-opt-row input[type="text"] { flex:1; }
                .st-tf-btn {
                    min-width:58px; padding:5px 9px; border-radius:7px; border:1px solid var(--border);
                    font-weight:800; font-size:12px; cursor:pointer; font-family:inherit;
                }
                .st-tf-btn.is-t { background:#dcfce7; color:#166534; border-color:#86efac; }
                .st-tf-btn.is-f { background:#fee2e2; color:#991b1b; border-color:#fca5a5; }
                .st-preview-q {
                    border:1px solid var(--border-soft,#e2e8f0); border-radius:10px;
                    padding:12px 14px; margin-bottom:10px; background:var(--surface,#fff);
                }
                .st-preview-opt {
                    padding:6px 10px; border-radius:7px; border:1px solid var(--border-soft,#e2e8f0);
                    margin-top:5px; font-size:13.5px;
                }
                .st-preview-opt.is-correct {
                    background:var(--success-bg,#dcfce7); color:var(--success-text,#166534);
                    border-color:#22c55e; font-weight:700;
                }
                .st-preset-btn {
                    width:100%; text-align:left; padding:9px 11px; border-radius:9px;
                    border:1px solid var(--border,#cbd5e1); background:var(--surface-soft,#f8fafc);
                    color:var(--text,#1e293b); font-size:13px; cursor:pointer; font-family:inherit;
                    margin-bottom:6px; transition:border-color .15s;
                }
                .st-preset-btn:hover { border-color:var(--primary,#1d4ed8); }
                .st-live-actions {
                    display:flex; gap:6px; flex-wrap:wrap; margin-top:9px;
                    padding-top:8px; border-top:1px dashed var(--border-soft,#e2e8f0);
                }
                .st-cmd-badge {
                    margin-top:6px; padding:4px 8px; border-radius:7px; font-size:11.5px;
                    font-weight:700; background:var(--surface-soft,#f8fafc); color:var(--text-muted,#64748b);
                    border:1px solid var(--border-soft,#e2e8f0);
                }
                .st-cmd-badge.acked { background:var(--success-bg,#dcfce7); color:var(--success-text,#166534); border-color:#86efac; }
                .st-cmd-badge.pending { background:var(--warn-bg,#fef3c7); color:var(--warn-text,#92400e); border-color:#fcd34d; }
                .st-kpi-4 {
                    display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px;
                }
                .st-kpi-box {
                    padding:11px 12px; border-radius:11px; background:var(--surface-soft,#f8fafc);
                    border:1px solid var(--border-soft,#e2e8f0);
                }
                .st-kpi-lbl { font-size:11.5px; color:var(--text-muted,#64748b); font-weight:700; }
                .st-kpi-val { font-size:20px; font-weight:900; color:var(--primary,#1d4ed8); margin-top:2px; }
                .st-chart-card {
                    border:1px solid var(--border-soft,#e2e8f0); border-radius:12px;
                    padding:12px 14px; margin-bottom:14px; background:var(--surface,#fff);
                }
                .st-bar-row { display:grid; grid-template-columns:170px 1fr 58px; gap:10px; align-items:center; margin-bottom:8px; font-size:13px; }
                .st-bar-track { height:10px; background:var(--border-soft,#e2e8f0); border-radius:999px; overflow:hidden; }
                .st-bar-fill { height:100%; border-radius:999px; transition:width .3s; }
                .st-zalo-box {
                    width:100%; min-height:118px; padding:10px 12px; border-radius:10px;
                    border:1px solid var(--border,#cbd5e1); background:var(--surface-soft,#f8fafc);
                    color:var(--text,#1e293b); font-family:inherit; font-size:12.8px; line-height:1.5;
                }
                @media (max-width: 780px) {
                    .st-meta-grid { grid-template-columns:1fr 1fr; }
                    .st-kpi-4 { grid-template-columns:repeat(2,1fr); }
                    .st-bar-row { grid-template-columns:120px 1fr 48px; font-size:12px; }
                }
            `;
            document.head.appendChild(st);
        }

        const host = document.createElement("div");
        host.id = "admin-studio-modals-host";
        host.innerHTML = `
            <!-- MODAL 1: TRÌNH SOẠN & NHẬP ĐỀ TRỰC TIẾP (NEON POSTGRES) -->
            <div class="st-backdrop" id="exam-studio-modal" onclick="if(event.target===this)ExamStudio.close()">
                <div class="st-modal">
                    <div class="st-head">
                        <h3 id="studio-modal-title">📝 Soạn & Xuất bản Đề thi trực tiếp</h3>
                        <button type="button" class="btn btn-sm" onclick="ExamStudio.close()">✕ Đóng</button>
                    </div>
                    <div class="st-tabs">
                        <button type="button" class="st-tab active" id="st-tab-import" onclick="ExamStudio.switchTab('import')">📂 1. Nhập Word (.docx) / Dán đề</button>
                        <button type="button" class="st-tab" id="st-tab-editor" onclick="ExamStudio.switchTab('editor')">✏️ 2. Chỉnh sửa từng câu</button>
                        <button type="button" class="st-tab" id="st-tab-preview" onclick="ExamStudio.switchTab('preview')">👁 3. Xem trước (MathJax)</button>
                        <span id="studio-live-pill" style="margin-left:auto; font-size:12.5px; font-weight:800; color:var(--accent,#0f766e);"></span>
                    </div>
                    <div class="st-body" id="studio-body-import">
                        <div class="st-dropzone">
                            <div style="font-size:15px; font-weight:800; margin-bottom:4px;">📄 Nạp file Word (.docx), file .txt hoặc .json trực tiếp</div>
                            <div style="font-size:12.5px; color:var(--text-muted); margin-bottom:10px;">
                                Hệ thống tự bóc tách 4 phần chuẩn THPT (Trắc nghiệm, Đúng/Sai, Trả lời ngắn, Tự luận) — giữ nguyên công thức Toán/Hóa LaTeX.
                            </div>
                            <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                                    📁 Chọn file .docx / .json / .txt
                                    <input type="file" id="studio-file-input" accept=".docx,.json,.txt" style="display:none;" onchange="ExamStudio.handleFile(event)">
                                </label>
                                <button type="button" class="btn btn-sm" onclick="ExamStudio.loadSampleText()">📋 Nạp mẫu cấu trúc chuẩn</button>
                            </div>
                            <div id="studio-file-status" style="font-size:12px; color:var(--accent); font-weight:700; margin-top:8px;"></div>
                        </div>
                        <div class="field">
                            <label>Hoặc dán trực tiếp nội dung đề thi vào khung bên dưới:</label>
                            <textarea id="studio-raw-text" class="form-textarea" style="min-height:240px; font-family:ui-monospace,Consolas,monospace; font-size:12.5px;" placeholder="PHẦN 1. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN&#10;Câu 1. Nội dung câu hỏi...&#10;*A. Phương án đúng (đánh dấu * trước đáp án đúng hoặc ghi Đáp án: A)&#10;B. Phương án B&#10;C. Phương án C&#10;D. Phương án D&#10;Lời giải: ..."></textarea>
                        </div>
                        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                            <button type="button" class="btn btn-primary" onclick="ExamStudio.parseFromTextarea()">✨ Phân tích sang Trình chỉnh sửa →</button>
                            <span style="font-size:12px; color:var(--text-muted);">Hỗ trợ: <code>*A.</code> / <code>Đáp án: A</code> / bảng đáp án cuối đề • Đúng/Sai <code>a) ... (Đ)</code> • Trả lời ngắn <code>Đáp số: 12,5</code> • <code>Gợi ý:</code> • <code>Lời giải:</code></span>
                        </div>
                    </div>
                    <div class="st-body" id="studio-body-editor" style="display:none;"></div>
                    <div class="st-body" id="studio-body-preview" style="display:none;"></div>
                    <div class="st-foot">
                        <div id="studio-foot-note" style="font-size:12.5px; color:var(--text-muted);">
                            🔒 Đáp án & lời giải được lưu riêng trong Neon Postgres, tuyệt đối không lộ ở trình duyệt học sinh.
                        </div>
                        <div style="display:flex; gap:8px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-sm" onclick="ExamStudio.downloadJson()">⬇ Tải JSON</button>
                            <button type="button" class="btn btn-primary" id="studio-publish-btn" onclick="ExamStudio.publish()">🚀 Xuất bản lên cổng Học sinh</button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- MODAL 2: ĐIỀU KHIỂN HỌC SINH TỪ XA (NHẮC NHỞ / THU BÀI) -->
            <div class="st-backdrop" id="live-warn-modal" onclick="if(event.target===this)LiveCommander.close()">
                <div class="st-modal st-sm">
                    <div class="st-head">
                        <h3 id="lc-modal-title">📢 Gửi nhắc nhở trực tiếp</h3>
                        <button type="button" class="btn btn-sm" onclick="LiveCommander.close()">✕</button>
                    </div>
                    <div class="st-body">
                        <div id="lc-target-info" style="padding:10px 12px; border-radius:10px; background:var(--surface-soft); border:1px solid var(--border-soft); margin-bottom:12px; font-size:13px;"></div>
                        <div id="lc-presets-wrap" style="margin-bottom:10px;"></div>
                        <div class="field">
                            <label id="lc-input-label">Nội dung thông báo hiện trực tiếp trên màn hình học sinh:</label>
                            <textarea id="lc-message-input" class="form-textarea" style="min-height:84px;"></textarea>
                        </div>
                    </div>
                    <div class="st-foot">
                        <button type="button" class="btn btn-sm" onclick="LiveCommander.close()">Hủy</button>
                        <button type="button" class="btn btn-primary" id="lc-send-btn" onclick="LiveCommander.submit()">📨 Gửi ngay</button>
                    </div>
                </div>
            </div>

            <!-- MODAL 3: PHIẾU BÁO ĐIỂM & BIỂU ĐỒ TIẾN BỘ (GỬI ZALO) -->
            <div class="st-backdrop" id="student-report-modal" onclick="if(event.target===this)StudentReportCard.close()">
                <div class="st-modal st-md">
                    <div class="st-head">
                        <h3 id="sr-modal-title">📈 Hồ sơ học tập & Phiếu báo điểm</h3>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-sm" onclick="StudentReportCard.copyZalo()">💬 Copy tin nhắn Zalo</button>
                            <button type="button" class="btn btn-primary btn-sm" onclick="StudentReportCard.downloadPng()">🖼️ Tải ảnh Phiếu Điểm (PNG)</button>
                            <button type="button" class="btn btn-sm" onclick="StudentReportCard.close()">✕</button>
                        </div>
                    </div>
                    <div class="st-body" id="sr-modal-body"></div>
                </div>
            </div>
        `;
        document.body.appendChild(host);
    }

    /* ======================================================================
       MODULE 1: EXAM STUDIO (WORD .DOCX PARSER + VISUAL EDITOR + POSTGRES PUBLISH)
       ====================================================================== */
    const ExamStudio = (function () {
        let draft = null;
        let isEditingExisting = false;
        let activeTab = "import";
        let mammothPromise = null;

        function makeEmptyParts() {
            return [
                { partKey: "p1", shortTitle: "Phần 1", title: "PHẦN 1. Câu trắc nghiệm nhiều phương án lựa chọn (3,0 điểm)", subtitle: "Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng (0,25 điểm/câu).", maxPoints: 3, questions: [] },
                { partKey: "p2", shortTitle: "Phần 2", title: "PHẦN 2. Câu trắc nghiệm đúng sai (2,0 điểm)", subtitle: "Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai (1,0 điểm/câu).", maxPoints: 2, questions: [] },
                { partKey: "p3", shortTitle: "Phần 3", title: "PHẦN 3. Câu trắc nghiệm trả lời ngắn (2,0 điểm)", subtitle: "Thí sinh điền kết quả số vào ô trống (0,5 điểm/câu).", maxPoints: 2, questions: [] },
                { partKey: "p4", shortTitle: "Phần 4", title: "PHẦN 4. Tự luận quy đổi trả lời ngắn (3,0 điểm)", subtitle: "Giải ra nháp rồi điền kết quả cuối cùng vào ô đáp án (0,75 điểm/câu).", maxPoints: 3, questions: [] }
            ];
        }

        function createBlankExam(grade) {
            const meta = getPortalMeta();
            const g = (grade === "10" || grade === "12") ? grade : (typeof activeSettingsGrade !== "undefined" ? activeSettingsGrade : "11");
            const rand = Math.floor(10 + Math.random() * 89);
            const id = `${meta.idPrefix}${g}-de-${rand}`;
            return {
                id,
                grade: g,
                code: `ĐỀ MỚI ${rand}`,
                examTitle: `Đề kiểm tra ${meta.subjectShort} ${g} (Đề ${rand})`,
                durationMin: meta.defaultDuration,
                enabled: true,
                parts: makeEmptyParts()
            };
        }

        function ensureFourParts(ex) {
            const defaults = makeEmptyParts();
            const byKey = {};
            (ex.parts || []).forEach(p => { if (p && p.partKey) byKey[p.partKey] = p; });
            ex.parts = defaults.map(def => {
                if (byKey[def.partKey]) {
                    const existing = byKey[def.partKey];
                    return Object.assign({}, def, existing, {
                        questions: Array.isArray(existing.questions) ? existing.questions : []
                    });
                }
                return def;
            });
            return ex;
        }

        function recalcStats(ex) {
            let totalQ = 0, totalPts = 0;
            const counts = { p1: 0, p2: 0, p3: 0, p4: 0 };
            (ex.parts || []).forEach(pt => {
                let pMax = 0;
                (pt.questions || []).forEach((q, idx) => {
                    q.id = `${pt.partKey}q${idx + 1}`;
                    const pts = Number(q.points) || 0;
                    pMax += pts;
                    totalQ++;
                    totalPts += pts;
                });
                pt.maxPoints = Math.round(pMax * 100) / 100;
                counts[pt.partKey] = (pt.questions || []).length;
            });
            return { totalQ, totalPts: Math.round(totalPts * 100) / 100, counts };
        }

        function updateLiveBadge() {
            const el = document.getElementById("studio-live-pill");
            if (!el || !draft) return;
            const st = recalcStats(draft);
            el.textContent = `${st.totalQ} câu • ${fmtScore(st.totalPts)} điểm (P1:${st.counts.p1} | P2:${st.counts.p2} | P3:${st.counts.p3} | P4:${st.counts.p4})`;
        }

        function loadMammoth() {
            if (global.mammoth) return Promise.resolve(global.mammoth);
            if (mammothPromise) return mammothPromise;
            mammothPromise = new Promise((resolve, reject) => {
                const s = document.createElement("script");
                s.src = "https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js";
                s.onload = () => global.mammoth ? resolve(global.mammoth) : reject(new Error("Không tải được bộ đọc Word"));
                s.onerror = () => reject(new Error("Không tải được thư viện đọc file .docx (kiểm tra kết nối mạng)"));
                document.head.appendChild(s);
            });
            return mammothPromise;
        }

        function extractBottomAnswerMap(lines) {
            const map = {};
            let startIdx = -1;
            for (let i = Math.max(0, lines.length - 60); i < lines.length; i++) {
                if (/^(BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN\s+THAM\s+KHẢO|ĐÁP\s+ÁN\s*[:.]?\s*$)/i.test(lines[i].trim())) {
                    startIdx = i;
                    break;
                }
            }
            if (startIdx < 0) return { map, cutLine: lines.length };
            const tail = lines.slice(startIdx + 1).join(" ");
            const re = /(?:Câu\s*)?(\d{1,2})\s*[.:)\-]?\s*([ABCD])\b/gi;
            let m;
            while ((m = re.exec(tail)) !== null) {
                map[Number(m[1])] = m[2].toUpperCase().charCodeAt(0) - 65;
            }
            return { map, cutLine: startIdx };
        }

        function splitInlineOptions(text) {
            // Tách các đáp án A. B. C. D. nằm cùng 1 dòng (tránh tách nhầm trong công thức $...$)
            const out = [];
            let inMath = false;
            let buf = "";
            for (let i = 0; i < text.length; i++) {
                const ch = text[i];
                if (ch === "$" && text[i - 1] !== "\\") inMath = !inMath;
                if (!inMath) {
                    const rest = text.slice(i);
                    const match = rest.match(/^(?:\s+)(\*?\s*\[?[A-D]\]?\s*[.)]\s+)/);
                    if (match && buf.trim()) {
                        out.push(buf.trim());
                        buf = match[1];
                        i += match[0].length - 1;
                        continue;
                    }
                }
                buf += ch;
            }
            if (buf.trim()) out.push(buf.trim());
            return out;
        }

        function buildAcceptedList(rawAns) {
            const parts = String(rawAns || "").split(/[;|]|\bhoặc\b/i).map(x => x.trim()).filter(Boolean);
            const set = new Set();
            parts.forEach(p => {
                set.add(p);
                if (p.includes(",")) set.add(p.replace(/,/g, "."));
                if (p.includes(".")) set.add(p.replace(/\./g, ","));
            });
            const list = Array.from(set);
            const first = parts[0] || "";
            const num = Number(first.replace(",", "."));
            return {
                correct: first,
                accepted: list.length ? list : [first],
                numeric: (first !== "" && Number.isFinite(num)) ? num : undefined,
                tolerance: (first !== "" && Number.isFinite(num) && /[.,]/.test(first)) ? 0.05 : undefined
            };
        }

        function parseSmartExamText(rawText, baseMeta) {
            const text = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
            const allLines = text.split("\n");
            const bottom = extractBottomAnswerMap(allLines);
            const lines = allLines.slice(0, bottom.cutLine);

            const parts = makeEmptyParts();
            const partByKey = { p1: parts[0], p2: parts[1], p3: parts[2], p4: parts[3] };
            let currentPartKey = null;
            let blocks = [];
            let curBlock = null;
            let detectedTitle = "";

            function detectPartHeading(line) {
                const u = line.trim().toUpperCase();
                if (!/^(PHẦN|PHAN)\s+/.test(u)) return null;
                if (/PHẦN\s*(IV|4)\b|TỰ\s*LUẬN/.test(u)) return "p4";
                if (/PHẦN\s*(III|3)\b|TRẢ\s*LỜI\s*NGẮN/.test(u)) return "p3";
                if (/PHẦN\s*(II|2)\b|ĐÚNG\s*[-–/]?\s*SAI/.test(u)) return "p2";
                if (/PHẦN\s*(I|1)\b|TRẮC\s*NGHIỆM/.test(u)) return "p1";
                return null;
            }

            lines.forEach(rawLine => {
                const line = rawLine.trim();
                if (!line) return;
                if (!detectedTitle && !curBlock && /^(ĐỀ\s+|KIỂM\s+TRA|ÔN\s+TẬP)/i.test(line)) {
                    detectedTitle = line;
                    return;
                }
                const pk = detectPartHeading(line);
                if (pk) {
                    currentPartKey = pk;
                    if (curBlock) { blocks.push(curBlock); curBlock = null; }
                    return;
                }
                const qStart = line.match(/^(?:Câu|Bài)\s+(\d{1,2})\s*(?:\([^)]*\))?\s*[.:)\-]?\s*(.*)$/i);
                if (qStart) {
                    if (curBlock) blocks.push(curBlock);
                    curBlock = {
                        num: Number(qStart[1]),
                        partHint: currentPartKey,
                        lines: [qStart[2] || ""]
                    };
                } else if (curBlock) {
                    curBlock.lines.push(line);
                }
            });
            if (curBlock) blocks.push(curBlock);

            let mcqSeq = 0;
            blocks.forEach(blk => {
                // Tách các dòng meta: Gợi ý / Lời giải / Đáp án
                let theory = "";
                let solution = "";
                let explicitAns = "";
                let bodyLines = [];
                let mode = "body";

                blk.lines.forEach((ln, lineIdx) => {
                    const mTheory = lineIdx > 0 ? ln.match(/^(?:Gợi\s*ý|Hướng\s*dẫn|Lý\s*thuyết)\s*:\s*(.*)$/i) : null;
                    const mSol = lineIdx > 0 ? ln.match(/^(?:Lời\s*giải|Giải\s*thích|Giải)\s*:\s*(.*)$/i) : null;
                    const mAns = lineIdx > 0 ? (
                        ln.match(/^(?:Đáp\s*án|Đáp\s*số|Kết\s*quả|ĐA)\s*:\s*(.+)$/i)
                        || ln.match(/^Chọn(?:\s*đáp\s*án)?\s*[:.]?\s*([A-D])\.?\s*$/i)
                    ) : null;
                    if (mTheory) { mode = "theory"; theory = (theory ? theory + "<br>" : "") + mTheory[1].trim(); return; }
                    if (mSol) { mode = "solution"; solution = (solution ? solution + "<br>" : "") + mSol[1].trim(); return; }
                    if (mAns && mode !== "solution") {
                        explicitAns = mAns[1].trim();
                        return;
                    }
                    if (mode === "theory") theory += (theory ? "<br>" : "") + ln;
                    else if (mode === "solution") solution += (solution ? "<br>" : "") + ln;
                    else bodyLines.push(ln);
                });

                // Nếu trong lời giải có "Chọn đáp án B" mà chưa có explicitAns
                if (!explicitAns && solution) {
                    const mPick = solution.match(/Chọn(?:\s*đáp\s*án)?\s*([A-D])\b/i);
                    if (mPick) explicitAns = mPick[1].toUpperCase();
                }

                // Tách dòng inline options nếu có
                const expandedLines = [];
                bodyLines.forEach(ln => {
                    if (/(?:^|\s)\*?\[?[A-D]\]?\s*[.)]\s+/.test(ln) && /\s+\*?\[?[B-D]\]?\s*[.)]\s+/.test(ln)) {
                        splitInlineOptions(ln).forEach(seg => expandedLines.push(seg));
                    } else {
                        expandedLines.push(ln);
                    }
                });

                const mcqOpts = [];
                const tfStmts = [];
                const stemLines = [];

                expandedLines.forEach(ln => {
                    const mMcq = ln.match(/^(\*?)\s*\[?([A-D])\]?\s*[.)]\s*(.+)$/);
                    const mTf = ln.match(/^(\*?)\s*([a-d])\s*[.)]\s*(.+)$/);
                    if (mMcq && blk.partHint !== "p2" && blk.partHint !== "p3" && blk.partHint !== "p4") {
                        mcqOpts.push({ star: mMcq[1] === "*" || /^\[[A-D]\]/.test(ln.trim()), letter: mMcq[2], text: mMcq[3].trim() });
                    } else if (mTf && blk.partHint !== "p1" && blk.partHint !== "p3" && blk.partHint !== "p4") {
                        let txt = mTf[3].trim();
                        let corr = mTf[1] === "*" ? "T" : null;
                        const mMark = txt.match(/(?:\s*[\[(]\s*(Đúng|Sai|Đ|S|T|F)\s*[\])]\s*|\s*[-–—]\s*(Đúng|Sai|Đ|S)\s*)$/i);
                        if (mMark) {
                            const tok = (mMark[1] || mMark[2] || "").toUpperCase();
                            corr = (tok === "Đ" || tok === "ĐÚNG" || tok === "T") ? "T" : "F";
                            txt = txt.slice(0, mMark.index).trim();
                        }
                        tfStmts.push({ id: mTf[2].toLowerCase(), text: `${mTf[2].toLowerCase()}) ${txt}`, correct: corr || "F" });
                    } else {
                        stemLines.push(ln);
                    }
                });

                // Xác định loại câu
                let targetPart = blk.partHint;
                if (!targetPart) {
                    if (mcqOpts.length >= 2) targetPart = "p1";
                    else if (tfStmts.length >= 2) targetPart = "p2";
                    else targetPart = "p3";
                }

                const stem = stemLines.join("<br>").trim();
                if (targetPart === "p1") {
                    mcqSeq++;
                    while (mcqOpts.length < 4) mcqOpts.push({ star: false, text: "" });
                    let correctIdx = mcqOpts.findIndex(o => o.star);
                    if (correctIdx < 0 && explicitAns) {
                        const ml = explicitAns.match(/(?:^|[\s:(\[])([A-D])(?:$|[\s.)\]])/i);
                        if (ml) correctIdx = ml[1].toUpperCase().charCodeAt(0) - 65;
                    }
                    if (correctIdx < 0 && bottom.map[blk.num] !== undefined) correctIdx = bottom.map[blk.num];
                    if (correctIdx < 0 && bottom.map[mcqSeq] !== undefined) correctIdx = bottom.map[mcqSeq];
                    if (correctIdx < 0 || correctIdx > 3) correctIdx = 0;

                    partByKey.p1.questions.push({
                        type: "mcq",
                        points: 0.25,
                        id: "",
                        text: stem,
                        options: mcqOpts.slice(0, 4).map(o => o.text),
                        correct: correctIdx,
                        theory,
                        solution
                    });
                } else if (targetPart === "p2") {
                    const letters = ["a", "b", "c", "d"];
                    while (tfStmts.length < 4) {
                        const l = letters[tfStmts.length];
                        tfStmts.push({ id: l, text: `${l}) `, correct: "F" });
                    }
                    // Hỗ trợ dòng Đáp án: Đ-S-Đ-Đ hoặc a) Đ, b) S, c) Đ, d) S
                    if (explicitAns) {
                        const toks = explicitAns.toUpperCase().match(/(ĐÚNG|SAI|Đ|S|T|F)/g);
                        if (toks && toks.length >= 4) {
                            for (let k = 0; k < 4; k++) {
                                tfStmts[k].correct = (toks[k] === "Đ" || toks[k] === "ĐÚNG" || toks[k] === "T") ? "T" : "F";
                            }
                        }
                    }
                    partByKey.p2.questions.push({
                        type: "tf",
                        points: 1,
                        id: "",
                        text: stem,
                        statements: tfStmts.slice(0, 4),
                        theory,
                        solution
                    });
                } else {
                    const ansObj = buildAcceptedList(explicitAns);
                    const qObj = {
                        type: "short",
                        points: targetPart === "p4" ? 0.75 : 0.5,
                        id: "",
                        text: stem,
                        correct: ansObj.correct,
                        accepted: ansObj.accepted,
                        placeholder: "Nhập kết quả...",
                        theory,
                        solution
                    };
                    if (ansObj.numeric !== undefined) qObj.numeric = ansObj.numeric;
                    if (ansObj.tolerance !== undefined) qObj.tolerance = ansObj.tolerance;
                    partByKey[targetPart].questions.push(qObj);
                }
            });

            const base = Object.assign({}, createBlankExam(baseMeta && baseMeta.grade), baseMeta || {});
            if (detectedTitle && (!baseMeta || !baseMeta.keepTitle)) {
                base.examTitle = detectedTitle;
            }
            base.parts = parts;
            recalcStats(base);
            return base;
        }

        function openNew() {
            ensureStudioUI();
            isEditingExisting = false;
            draft = createBlankExam();
            document.getElementById("studio-modal-title").textContent = "📝 Soạn / Nhập Đề thi mới (Lưu trực tiếp vào Neon Postgres)";
            document.getElementById("studio-raw-text").value = "";
            document.getElementById("studio-file-status").textContent = "";
            updateLiveBadge();
            switchTab("import");
            document.getElementById("exam-studio-modal").classList.add("open");
        }

        async function openEdit(examId) {
            ensureStudioUI();
            toast("Đang tải nội dung đề để chỉnh sửa...");
            try {
                const resp = await fetch("/api/exam?id=" + encodeURIComponent(examId) + "&_t=" + Date.now(), {
                    headers: { "x-admin-pass": adminPass() },
                    cache: "no-store"
                });
                const payload = await resp.json();
                const exam = (payload && payload.exam) ? payload.exam : null;
                if (!resp.ok || !exam || !Array.isArray(exam.parts)) {
                    toast("❌ Không tải được nội dung JSON của đề " + examId + " (" + ((payload && payload.error) || resp.status) + ")");
                    return;
                }
                isEditingExisting = true;
                draft = ensureFourParts(JSON.parse(JSON.stringify(exam)));
                recalcStats(draft);
                document.getElementById("studio-modal-title").textContent = `✏️ Chỉnh sửa đề: ${draft.code || draft.id} (Khối ${draft.grade || "11"})`;
                document.getElementById("studio-raw-text").value = "";
                document.getElementById("studio-file-status").textContent = "Đang sửa trực tiếp đề đã tồn tại — có thể nạp thêm đề mới ở tab 1 hoặc chỉnh từng câu ở tab 2.";
                updateLiveBadge();
                switchTab("editor");
                document.getElementById("exam-studio-modal").classList.add("open");
            } catch (e) {
                toast("❌ Lỗi kết nối máy chủ khi tải đề!");
            }
        }

        function close() {
            const m = document.getElementById("exam-studio-modal");
            if (m) m.classList.remove("open");
        }

        function switchTab(tab) {
            activeTab = tab;
            ["import", "editor", "preview"].forEach(k => {
                const btn = document.getElementById("st-tab-" + k);
                const body = document.getElementById("studio-body-" + k);
                if (btn) btn.classList.toggle("active", k === tab);
                if (body) body.style.display = k === tab ? "block" : "none";
            });
            if (tab === "editor") renderEditor();
            if (tab === "preview") renderPreview();
            updateLiveBadge();
        }

        async function handleFile(ev) {
            const file = ev.target && ev.target.files && ev.target.files[0];
            if (!file) return;
            const statusEl = document.getElementById("studio-file-status");
            const lower = file.name.toLowerCase();
            try {
                if (lower.endsWith(".json")) {
                    const txt = await file.text();
                    const parsed = JSON.parse(txt);
                    if (!parsed || !Array.isArray(parsed.parts)) throw new Error("File JSON không có mảng parts hợp lệ.");
                    const keepId = isEditingExisting && draft ? draft.id : (parsed.id || createBlankExam().id);
                    draft = ensureFourParts(Object.assign(createBlankExam(parsed.grade), parsed, { id: keepId }));
                    recalcStats(draft);
                    statusEl.textContent = `✅ Đã nạp thành công JSON "${file.name}"!`;
                    switchTab("editor");
                } else if (lower.endsWith(".docx")) {
                    statusEl.textContent = "⏳ Đang đọc nội dung file Word (.docx)...";
                    const mammoth = await loadMammoth();
                    const buf = await file.arrayBuffer();
                    const result = await mammoth.extractRawText({ arrayBuffer: buf });
                    document.getElementById("studio-raw-text").value = result.value || "";
                    statusEl.textContent = `✅ Đã trích xuất văn bản từ "${file.name}" (${(result.value || "").length} ký tự). Bấm "✨ Phân tích sang Trình chỉnh sửa" để kiểm tra!`;
                } else {
                    const txt = await file.text();
                    document.getElementById("studio-raw-text").value = txt;
                    statusEl.textContent = `✅ Đã đọc file "${file.name}". Bấm "✨ Phân tích sang Trình chỉnh sửa" để kiểm tra!`;
                }
            } catch (err) {
                statusEl.textContent = "❌ Lỗi đọc file: " + (err && err.message ? err.message : err);
            } finally {
                ev.target.value = "";
            }
        }

        function loadSampleText() {
            const meta = getPortalMeta();
            const sample = meta.isChem
                ? `ĐỀ KIỂM TRA HÓA HỌC ${draft ? draft.grade : "10"} — MẪU NHẬP NHANH\n\nPHẦN 1. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN\nCâu 1. Số oxi hóa của lưu huỳnh trong $\\ce{H2SO4}$ là:\nA. $+2$.\nB. $+4$.\n*C. $+6$.\nD. $-2$.\nGợi ý: Tổng số oxi hóa trong phân tử trung hòa bằng $0$.\nLời giải: $2(+1) + x + 4(-2) = 0 \\Rightarrow x = +6$. Chọn C.\n\nCâu 2. Dung dịch chất nào sau đây làm quỳ tím chuyển sang màu xanh?\nA. $\\ce{HCl}$.\n*B. $\\ce{NaOH}$.\nC. $\\ce{NaCl}$.\nD. $\\ce{H2SO4}$.\nLời giải: $\\ce{NaOH}$ là dung dịch base mạnh làm quỳ tím hóa xanh.\n\nPHẦN 2. TRẮC NGHIỆM ĐÚNG SAI\nCâu 1. Xét phản ứng $\\ce{Zn + 2HCl -> ZnCl2 + H2 ^}$:\na) $\\ce{Zn}$ là chất khử. (Đ)\nb) $\\ce{HCl}$ đóng vai trò chất khử. (S)\nc) Phản ứng có sự thay đổi số oxi hóa của Zn và H. (Đ)\nd) Khi hòa tan $0,1$ mol Zn thu được $2,479$ lít $\\ce{H2}$ (đkc). (Đ)\nLời giải: $\\ce{Zn}$ nhường electron (chất khử), $\\ce{H+}$ nhận electron (chất oxi hóa).\n\nPHẦN 3. TRẢ LỜI NGẮN\nCâu 1. Khối lượng mol phân tử của $\\ce{H2SO4}$ là bao nhiêu g/mol?\nĐáp số: 98\nLời giải: $M = 2\\cdot 1 + 32 + 4\\cdot 16 = 98\\text{ g/mol}$.\n\nPHẦN 4. TỰ LUẬN QUY ĐỔI TRẢ LỜI NGẮN\nCâu 1. Hòa tan hoàn toàn $6,5\\text{ g}$ Zn trong dung dịch $\\ce{HCl}$ dư thu được $V$ lít khí $\\ce{H2}$ (đkc, $24,79\\text{ L/mol}$). Tính $V$ (làm tròn 2 chữ số thập phân).\nĐáp số: 2,48 | 2.48\nLời giải: $n_{\\ce{H2}} = n_{\\ce{Zn}} = 0,1\\text{ mol} \\Rightarrow V = 2,479 \\approx 2,48\\text{ L}$.`
                : `ĐỀ KIỂM TRA TOÁN ${draft ? draft.grade : "10"} — MẪU NHẬP NHANH\n\nPHẦN 1. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN\nCâu 1. Cho tập hợp $A = \\{1; 2; 3\\}$ và $B = \\{2; 3; 4\\}$. Tập hợp $A \\cap B$ là:\n*A. $\\{2; 3\\}$.\nB. $\\{1; 4\\}$.\nC. $\\{1; 2; 3; 4\\}$.\nD. $\\varnothing$.\nGợi ý: Giao của hai tập hợp gồm các phần tử chung.\nLời giải: Phần tử chung của $A$ và $B$ là $2$ và $3$. Chọn A.\n\nCâu 2. Nghiệm của phương trình $2x - 6 = 0$ là:\nA. $x = 2$.\n*B. $x = 3$.\nC. $x = -3$.\nD. $x = 6$.\nLời giải: $2x = 6 \\Leftrightarrow x = 3$.\n\nPHẦN 2. TRẮC NGHIỆM ĐÚNG SAI\nCâu 1. Cho hàm số bậc hai $y = x^2 - 4x + 3$:\na) Đồ thị là parabol có bề lõm quay lên trên. (Đ)\nb) Tọa độ đỉnh là $I(2; -1)$. (Đ)\nc) Hàm số đồng biến trên $(-\\infty; 2)$. (S)\nd) Đồ thị cắt trục hoành tại $x = 1$ và $x = 3$. (Đ)\nLời giải: Hệ số $a = 1 > 0$, đỉnh $I(2; -1)$, nghịch biến trên $(-\\infty; 2)$.\n\nPHẦN 3. TRẢ LỜI NGẮN\nCâu 1. Cho tam giác $ABC$ vuông tại $A$ có $AB = 3$, $AC = 4$. Tính độ dài cạnh huyền $BC$.\nĐáp số: 5\nLời giải: $BC = \\sqrt{3^2 + 4^2} = 5$.\n\nPHẦN 4. TỰ LUẬN QUY ĐỔI TRẢ LỜI NGẮN\nCâu 1. Tính diện tích tam giác có độ dài 3 cạnh là $13, 14, 15$.\nĐáp số: 84\nLời giải: Nửa chu vi $p = 21 \\Rightarrow S = \\sqrt{21\\cdot 8\\cdot 7\\cdot 6} = 84$.`;
            document.getElementById("studio-raw-text").value = sample;
            document.getElementById("studio-file-status").textContent = "Đã nạp mẫu cấu trúc chuẩn 4 phần — bấm '✨ Phân tích sang Trình chỉnh sửa' để xem thử!";
        }

        function parseFromTextarea() {
            const raw = (document.getElementById("studio-raw-text").value || "").trim();
            if (!raw) { toast("Vui lòng chọn file .docx hoặc dán nội dung đề trước!"); return; }
            const parsed = parseSmartExamText(raw, {
                id: draft ? draft.id : undefined,
                grade: draft ? draft.grade : undefined,
                code: draft ? draft.code : undefined,
                durationMin: draft ? draft.durationMin : undefined,
                keepTitle: isEditingExisting
            });
            const st = recalcStats(parsed);
            if (st.totalQ === 0) {
                toast("⚠️ Không tìm thấy câu hỏi nào (mỗi câu cần bắt đầu bằng 'Câu 1.', 'Câu 2.'...).");
                return;
            }
            draft = parsed;
            updateLiveBadge();
            toast(`✨ Đã tách thành công ${st.totalQ} câu hỏi (${fmtScore(st.totalPts)} điểm)! Hãy kiểm tra và chỉnh sửa ở Tab 2.`);
            switchTab("editor");
        }

        function syncMetaFromInputs() {
            if (!draft) return;
            const gEl = document.getElementById("st-meta-grade");
            const cEl = document.getElementById("st-meta-code");
            const idEl = document.getElementById("st-meta-id");
            const dEl = document.getElementById("st-meta-dur");
            const tEl = document.getElementById("st-meta-title");
            if (gEl) draft.grade = gEl.value;
            if (cEl) draft.code = cEl.value.trim();
            if (idEl && !isEditingExisting) draft.id = slugifyId(idEl.value) || draft.id;
            if (dEl) draft.durationMin = Math.max(5, Math.min(240, Number(dEl.value) || 50));
            if (tEl) draft.examTitle = tEl.value.trim();
        }

        function autoSlugId() {
            if (isEditingExisting || !draft) return;
            const meta = getPortalMeta();
            const g = (document.getElementById("st-meta-grade") || {}).value || draft.grade;
            const code = (document.getElementById("st-meta-code") || {}).value || "";
            const sl = slugifyId(code);
            if (sl) {
                const nextId = `${meta.idPrefix}${g}-${sl}`;
                draft.id = nextId;
                const idEl = document.getElementById("st-meta-id");
                if (idEl) idEl.value = nextId;
            }
        }

        function addQuestion(partKey) {
            if (!draft) return;
            syncMetaFromInputs();
            const pt = draft.parts.find(p => p.partKey === partKey);
            if (!pt) return;
            if (partKey === "p1") {
                pt.questions.push({ type: "mcq", points: 0.25, id: "", text: "", options: ["", "", "", ""], correct: 0, theory: "", solution: "" });
            } else if (partKey === "p2") {
                pt.questions.push({
                    type: "tf", points: 1, id: "", text: "",
                    statements: [
                        { id: "a", text: "a) ", correct: "T" },
                        { id: "b", text: "b) ", correct: "F" },
                        { id: "c", text: "c) ", correct: "T" },
                        { id: "d", text: "d) ", correct: "F" }
                    ],
                    theory: "", solution: ""
                });
            } else {
                pt.questions.push({
                    type: "short", points: partKey === "p4" ? 0.75 : 0.5, id: "", text: "",
                    correct: "", accepted: [""], placeholder: "Nhập kết quả...", theory: "", solution: ""
                });
            }
            recalcStats(draft);
            renderEditor();
            updateLiveBadge();
        }

        function removeQuestion(partKey, idx) {
            if (!draft) return;
            const pt = draft.parts.find(p => p.partKey === partKey);
            if (!pt || !pt.questions[idx]) return;
            pt.questions.splice(idx, 1);
            recalcStats(draft);
            renderEditor();
            updateLiveBadge();
        }

        function moveQuestion(partKey, idx, delta) {
            if (!draft) return;
            const pt = draft.parts.find(p => p.partKey === partKey);
            if (!pt) return;
            const next = idx + delta;
            if (next < 0 || next >= pt.questions.length) return;
            const tmp = pt.questions[idx];
            pt.questions[idx] = pt.questions[next];
            pt.questions[next] = tmp;
            recalcStats(draft);
            renderEditor();
        }

        function setField(partKey, idx, field, val) {
            const pt = draft && draft.parts.find(p => p.partKey === partKey);
            if (!pt || !pt.questions[idx]) return;
            const q = pt.questions[idx];
            if (field === "points") {
                q.points = Math.max(0, Number(val) || 0);
                updateLiveBadge();
            } else if (field === "shortCorrect") {
                const ansObj = buildAcceptedList(val);
                q.correct = ansObj.correct;
                q.accepted = ansObj.accepted;
                if (ansObj.numeric !== undefined) q.numeric = ansObj.numeric;
                else delete q.numeric;
                if (ansObj.tolerance !== undefined) q.tolerance = ansObj.tolerance;
                else delete q.tolerance;
            } else {
                q[field] = val;
            }
        }

        function setMcqOption(partKey, idx, optIdx, val) {
            const pt = draft && draft.parts.find(p => p.partKey === partKey);
            if (!pt || !pt.questions[idx]) return;
            if (!Array.isArray(pt.questions[idx].options)) pt.questions[idx].options = ["", "", "", ""];
            pt.questions[idx].options[optIdx] = val;
        }

        function setMcqCorrect(partKey, idx, optIdx) {
            const pt = draft && draft.parts.find(p => p.partKey === partKey);
            if (!pt || !pt.questions[idx]) return;
            pt.questions[idx].correct = optIdx;
        }

        function setTfText(partKey, idx, sIdx, val) {
            const pt = draft && draft.parts.find(p => p.partKey === partKey);
            if (!pt || !pt.questions[idx] || !pt.questions[idx].statements[sIdx]) return;
            pt.questions[idx].statements[sIdx].text = val;
        }

        function toggleTfCorrect(partKey, idx, sIdx, btn) {
            const pt = draft && draft.parts.find(p => p.partKey === partKey);
            if (!pt || !pt.questions[idx] || !pt.questions[idx].statements[sIdx]) return;
            const st = pt.questions[idx].statements[sIdx];
            st.correct = st.correct === "T" ? "F" : "T";
            if (btn) {
                btn.className = "st-tf-btn " + (st.correct === "T" ? "is-t" : "is-f");
                btn.textContent = st.correct === "T" ? "✓ Đúng" : "✕ Sai";
            }
        }

        function renderEditor() {
            const box = document.getElementById("studio-body-editor");
            if (!box || !draft) return;
            const st = recalcStats(draft);
            const letters = ["A", "B", "C", "D"];

            const partsHtml = draft.parts.map(pt => {
                const qHtml = pt.questions.map((q, idx) => {
                    let bodyInput = "";
                    if (q.type === "mcq") {
                        const opts = Array.isArray(q.options) ? q.options : ["", "", "", ""];
                        bodyInput = `<div style="margin-top:8px;">` + [0, 1, 2, 3].map(oi => `
                            <div class="st-opt-row">
                                <input type="radio" name="st_mcq_${pt.partKey}_${idx}" ${Number(q.correct) === oi ? "checked" : ""} onchange="ExamStudio.setMcqCorrect('${pt.partKey}',${idx},${oi})" title="Chọn làm đáp án đúng">
                                <strong style="width:20px;">${letters[oi]}.</strong>
                                <input type="text" class="form-input" style="padding:6px 9px; font-size:13px;" value="${esc(opts[oi] || "")}" oninput="ExamStudio.setMcqOption('${pt.partKey}',${idx},${oi},this.value)" placeholder="Phương án ${letters[oi]}">
                            </div>
                        `).join("") + `</div>`;
                    } else if (q.type === "tf") {
                        const stmts = Array.isArray(q.statements) ? q.statements : [];
                        bodyInput = `<div style="margin-top:8px;">` + stmts.map((s, si) => `
                            <div class="st-opt-row">
                                <button type="button" class="st-tf-btn ${s.correct === "T" ? "is-t" : "is-f"}" onclick="ExamStudio.toggleTfCorrect('${pt.partKey}',${idx},${si},this)">${s.correct === "T" ? "✓ Đúng" : "✕ Sai"}</button>
                                <input type="text" class="form-input" style="padding:6px 9px; font-size:13px;" value="${esc(s.text || "")}" oninput="ExamStudio.setTfText('${pt.partKey}',${idx},${si},this.value)" placeholder="Mệnh đề ${s.id})">
                            </div>
                        `).join("") + `</div>`;
                    } else {
                        const joined = Array.isArray(q.accepted) && q.accepted.length > 1
                            ? q.accepted.join(" | ")
                            : (q.correct || "");
                        bodyInput = `
                            <div class="st-opt-row" style="margin-top:8px;">
                                <strong style="white-space:nowrap; font-size:12.5px;">🔑 Đáp án đúng:</strong>
                                <input type="text" class="form-input" style="padding:6px 9px; font-size:13px;" value="${esc(joined)}" oninput="ExamStudio.setField('${pt.partKey}',${idx},'shortCorrect',this.value)" placeholder="VD: 12,5 hoặc nhiều đáp án cách nhau bởi dấu |">
                            </div>
                        `;
                    }

                    return `
                        <div class="st-q-card">
                            <div class="st-q-head">
                                <div>
                                    <strong>Câu ${idx + 1}</strong>
                                    <span style="font-size:11.5px; color:var(--text-muted); margin-left:6px;">(${pt.shortTitle}${q.diagramId ? " • Có hình " + esc(q.diagramId) : ""})</span>
                                </div>
                                <div style="display:flex; gap:5px; align-items:center;">
                                    <label style="font-size:12px; color:var(--text-muted);">Điểm:</label>
                                    <input type="number" step="0.05" min="0" max="10" class="form-input" style="width:68px; padding:4px 6px; font-size:12.5px;" value="${Number(q.points) || 0}" oninput="ExamStudio.setField('${pt.partKey}',${idx},'points',this.value)">
                                    <button type="button" class="btn btn-sm" onclick="ExamStudio.moveQuestion('${pt.partKey}',${idx},-1)" title="Đưa lên">↑</button>
                                    <button type="button" class="btn btn-sm" onclick="ExamStudio.moveQuestion('${pt.partKey}',${idx},1)" title="Đưa xuống">↓</button>
                                    <button type="button" class="btn btn-danger btn-sm" onclick="ExamStudio.removeQuestion('${pt.partKey}',${idx})" title="Xóa câu">✕</button>
                                </div>
                            </div>
                            <textarea class="form-textarea" style="min-height:62px; font-size:13px;" oninput="ExamStudio.setField('${pt.partKey}',${idx},'text',this.value)" placeholder="Nhập nội dung câu hỏi (dùng $...$ cho công thức Toán/Hóa)...">${esc(q.text || "")}</textarea>
                            ${bodyInput}
                            <details style="margin-top:8px;">
                                <summary style="cursor:pointer; font-size:12px; font-weight:700; color:var(--text-muted);">💡 Gợi ý & Lời giải chi tiết (tùy chọn)</summary>
                                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
                                    <textarea class="form-textarea" style="min-height:54px; font-size:12.5px;" oninput="ExamStudio.setField('${pt.partKey}',${idx},'theory',this.value)" placeholder="Gợi ý kiến thức...">${esc(q.theory || "")}</textarea>
                                    <textarea class="form-textarea" style="min-height:54px; font-size:12.5px;" oninput="ExamStudio.setField('${pt.partKey}',${idx},'solution',this.value)" placeholder="Lời giải chi tiết...">${esc(q.solution || "")}</textarea>
                                </div>
                            </details>
                        </div>
                    `;
                }).join("");

                return `
                    <div class="st-part-box">
                        <div class="st-part-head">
                            <div>
                                <strong style="color:var(--primary);">${esc(pt.title)}</strong>
                                <span style="font-size:12px; color:var(--text-muted); margin-left:6px;">(${pt.questions.length} câu • ${fmtScore(pt.maxPoints)}đ)</span>
                            </div>
                            <button type="button" class="btn btn-sm" onclick="ExamStudio.addQuestion('${pt.partKey}')">➕ Thêm câu ${esc(pt.shortTitle)}</button>
                        </div>
                        ${qHtml || `<div style="font-size:12.5px; color:var(--text-muted); padding:8px 0;">Chưa có câu nào trong ${esc(pt.shortTitle)}.</div>`}
                    </div>
                `;
            }).join("");

            box.innerHTML = `
                <div class="st-meta-grid">
                    <div class="field" style="margin:0;">
                        <label>Khối</label>
                        <select id="st-meta-grade" class="form-select" onchange="ExamStudio.syncMetaFromInputs(); ExamStudio.autoSlugId();">
                            <option value="10" ${draft.grade === "10" ? "selected" : ""}>Khối 10</option>
                            <option value="11" ${draft.grade === "11" ? "selected" : ""}>Khối 11</option>
                            <option value="12" ${draft.grade === "12" ? "selected" : ""}>Khối 12</option>
                        </select>
                    </div>
                    <div class="field" style="margin:0;">
                        <label>Mã đề (hiện trên tab)</label>
                        <input id="st-meta-code" class="form-input" value="${esc(draft.code || "")}" oninput="ExamStudio.syncMetaFromInputs(); ExamStudio.autoSlugId();" placeholder="VD: ĐỀ TEST 02">
                    </div>
                    <div class="field" style="margin:0;">
                        <label>ID URL ${isEditingExisting ? "(cố định)" : "(tự tạo)"}</label>
                        <input id="st-meta-id" class="form-input" value="${esc(draft.id || "")}" ${isEditingExisting ? "readonly style='opacity:.7;'" : "oninput='ExamStudio.syncMetaFromInputs()'"} placeholder="k10-test02">
                    </div>
                    <div class="field" style="margin:0;">
                        <label>Phút</label>
                        <input id="st-meta-dur" type="number" min="5" max="240" class="form-input" value="${Number(draft.durationMin) || 50}" oninput="ExamStudio.syncMetaFromInputs()">
                    </div>
                    <div class="field" style="margin:0;">
                        <label>Tiêu đề đầy đủ của đề thi</label>
                        <input id="st-meta-title" class="form-input" value="${esc(draft.examTitle || "")}" oninput="ExamStudio.syncMetaFromInputs()" placeholder="Đề kiểm tra giữa học kỳ I...">
                    </div>
                </div>
                <div class="st-summary-bar">
                    <div>
                        <strong>Tổng kết:</strong> ${st.totalQ} câu hỏi • <strong>${fmtScore(st.totalPts)} điểm</strong>
                        ${Math.abs(st.totalPts - 10) > 0.01 ? `<span style="color:var(--warn-text); margin-left:6px;">(Lưu ý: tổng điểm hiện khác 10,0)</span>` : `<span style="color:var(--success-text); margin-left:6px;">✓ Chuẩn thang 10,0 điểm</span>`}
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm" onclick="ExamStudio.addQuestion('p1')">+ Trắc nghiệm</button>
                        <button type="button" class="btn btn-sm" onclick="ExamStudio.addQuestion('p2')">+ Đúng/Sai</button>
                        <button type="button" class="btn btn-sm" onclick="ExamStudio.addQuestion('p3')">+ Trả lời ngắn</button>
                        <button type="button" class="btn btn-sm" onclick="ExamStudio.addQuestion('p4')">+ Tự luận ngắn</button>
                    </div>
                </div>
                ${partsHtml}
            `;
        }

        function renderPreview() {
            const box = document.getElementById("studio-body-preview");
            if (!box || !draft) return;
            syncMetaFromInputs();
            const st = recalcStats(draft);
            const letters = ["A", "B", "C", "D"];
            let warnings = [];

            const html = draft.parts.filter(pt => pt.questions.length > 0).map(pt => {
                const items = pt.questions.map((q, idx) => {
                    if (!String(q.text || "").trim()) warnings.push(`${pt.shortTitle} Câu ${idx + 1}: trống nội dung câu hỏi.`);
                    let ansHtml = "";
                    if (q.type === "mcq") {
                        ansHtml = (q.options || []).map((opt, oi) => `
                            <div class="st-preview-opt ${Number(q.correct) === oi ? "is-correct" : ""}">
                                <strong>${letters[oi]}.</strong> ${opt || "<em>(trống)</em>"} ${Number(q.correct) === oi ? " ✓" : ""}
                            </div>
                        `).join("");
                    } else if (q.type === "tf") {
                        ansHtml = (q.statements || []).map(s => `
                            <div class="st-preview-opt ${s.correct === "T" ? "is-correct" : ""}">
                                <span class="pill ${s.correct === "T" ? "pill-on" : "pill-off"}" style="margin-right:6px;">${s.correct === "T" ? "Đúng" : "Sai"}</span>
                                ${s.text || ""}
                            </div>
                        `).join("");
                    } else {
                        if (!String(q.correct || "").trim()) warnings.push(`${pt.shortTitle} Câu ${idx + 1}: chưa nhập đáp án đúng.`);
                        ansHtml = `<div class="st-preview-opt is-correct">🔑 Đáp án chấp nhận: <strong>${esc((q.accepted && q.accepted.length ? q.accepted : [q.correct]).join(" | "))}</strong></div>`;
                    }
                    const solBlock = q.solution ? `<div style="margin-top:8px; padding:8px 10px; border-radius:8px; background:var(--surface-soft); font-size:12.5px;"><strong>Lời giải:</strong> ${q.solution}</div>` : "";
                    return `
                        <div class="st-preview-q">
                            <div style="font-weight:800; color:var(--primary); margin-bottom:5px;">Câu ${idx + 1} <span style="font-weight:600; font-size:12px; color:var(--text-muted);">(${fmtScore(q.points)} điểm)</span></div>
                            <div style="font-size:14px;">${q.text || "<em>(Chưa nhập đề bài)</em>"}</div>
                            ${ansHtml}
                            ${solBlock}
                        </div>
                    `;
                }).join("");
                return `<h4 style="color:var(--primary); margin:12px 0 8px;">${esc(pt.title)}</h4>${items}`;
            }).join("");

            const warnHtml = warnings.length
                ? `<div style="padding:10px 12px; border-radius:10px; background:var(--warn-bg); color:var(--warn-text); font-size:12.5px; margin-bottom:12px;"><strong>⚠️ Cần kiểm tra trước khi xuất bản:</strong><br>• ${warnings.map(esc).join("<br>• ")}</div>`
                : `<div style="padding:9px 12px; border-radius:10px; background:var(--success-bg); color:var(--success-text); font-size:12.5px; font-weight:700; margin-bottom:12px;">✅ Đề hợp lệ: ${st.totalQ} câu hỏi • Tổng ${fmtScore(st.totalPts)} điểm • Thời gian ${draft.durationMin} phút.</div>`;

            box.innerHTML = `
                <div style="text-align:center; padding-bottom:10px; border-bottom:1px solid var(--border-soft); margin-bottom:12px;">
                    <span class="pill pill-k${esc(draft.grade)}">Khối ${esc(draft.grade)}</span>
                    <strong style="margin-left:6px; font-size:16px;">${esc(draft.examTitle || draft.code)}</strong>
                    <div style="font-size:12px; color:var(--text-muted); margin-top:3px;">Mã đường dẫn: <code>exam.html?id=${esc(draft.id)}</code> • ${st.totalQ} câu • ${draft.durationMin} phút</div>
                </div>
                ${warnHtml}
                ${html || `<div style="text-align:center; padding:26px; color:var(--text-muted);">Chưa có câu hỏi nào để xem trước.</div>`}
            `;
            if (global.MathJax && typeof global.MathJax.typesetPromise === "function") {
                global.MathJax.typesetPromise([box]).catch(() => {});
            }
        }

        function downloadJson() {
            if (!draft) return;
            syncMetaFromInputs();
            recalcStats(draft);
            const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = `${draft.id || "de-thi"}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }

        async function publish() {
            if (!draft) return;
            syncMetaFromInputs();
            const st = recalcStats(draft);
            if (!draft.id || !/^[a-zA-Z0-9_-]+$/.test(draft.id)) {
                toast("Mã ID đề không hợp lệ (chỉ dùng chữ không dấu, số, dấu gạch ngang)!");
                switchTab("editor");
                return;
            }
            if (!draft.code || !draft.examTitle) {
                toast("Vui lòng nhập Mã đề và Tiêu đề đầy đủ!");
                switchTab("editor");
                return;
            }
            if (st.totalQ === 0) {
                toast("Đề thi cần có ít nhất 1 câu hỏi trước khi xuất bản!");
                return;
            }

            // Loại bỏ các phần trống hoàn toàn khi lưu để giao diện học sinh gọn đẹp
            const payloadExam = JSON.parse(JSON.stringify(draft));
            payloadExam.parts = payloadExam.parts.filter(p => Array.isArray(p.questions) && p.questions.length > 0);
            payloadExam.title = payloadExam.examTitle;

            const btn = document.getElementById("studio-publish-btn");
            if (btn) { btn.disabled = true; btn.textContent = "⏳ Đang xuất bản lên Neon Postgres..."; }
            try {
                const cfg = typeof getConfig === "function" ? getConfig() : null;
                const res = await callGasPost({
                    action: "adminSaveExam",
                    adminPass: adminPass(),
                    exam: payloadExam,
                    config: cfg
                });
                if (!res || !res.ok) {
                    toast("❌ Xuất bản thất bại: " + ((res && res.error) || "Lỗi máy chủ"));
                    return;
                }
                if (res.config && typeof saveConfigLocal === "function") saveConfigLocal(res.config);
                if (typeof EXAM_JSON_CACHE !== "undefined") delete EXAM_JSON_CACHE[res.id];
                if (typeof renderExamList === "function") renderExamList();
                if (typeof renderAnswerKeyButtons === "function") renderAnswerKeyButtons();
                if (typeof setCloudSyncBanner === "function") {
                    setCloudSyncBanner("ok", `🚀 Đã xuất bản "${payloadExam.code}" (Khối ${payloadExam.grade} • ${res.questionsCount} câu • ${fmtScore(res.totalPoints)}đ) lên Neon Postgres — học sinh thấy ngay!`);
                }
                toast(`🚀 Đã xuất bản "${payloadExam.code}" (${res.questionsCount} câu) thành công!`);
                close();
            } catch (e) {
                toast("❌ Không kết nối được máy chủ khi xuất bản đề!");
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = "🚀 Xuất bản lên cổng Học sinh"; }
            }
        }

        return {
            openNew, openEdit, close, switchTab, handleFile, loadSampleText,
            parseFromTextarea, parseSmartExamText, syncMetaFromInputs, autoSlugId,
            addQuestion, removeQuestion, moveQuestion, setField,
            setMcqOption, setMcqCorrect, setTfText, toggleTfCorrect,
            downloadJson, publish
        };
    })();

    /* ======================================================================
       MODULE 2: LIVE COMMANDER (NHẮC NHỞ & THU BÀI TỪ XA TRONG PHÒNG THI LIVE)
       ====================================================================== */
    const LiveCommander = (function () {
        let currentCmd = null;
        const sessionCache = {};

        function openModal(mode, sessionKey, studentName, studentClass, examTitle) {
            ensureStudioUI();
            const cached = sessionCache[sessionKey] || {};
            studentName = studentName || cached.studentName || cached.username || sessionKey;
            studentClass = studentClass || cached.studentClass || "";
            examTitle = examTitle || cached.examTitle || cached.examId || "";
            const meta = getPortalMeta();
            currentCmd = { mode, sessionKey, studentName, studentClass, examTitle };
            const isForce = mode === "force_submit";

            document.getElementById("lc-modal-title").textContent = isForce
                ? "🛑 Xác nhận Thu bài cưỡng bức từ xa"
                : "📢 Gửi nhắc nhở trực tiếp tới màn hình học sinh";

            document.getElementById("lc-target-info").innerHTML = `
                <div><strong>Học sinh:</strong> ${esc(studentName)} ${studentClass ? `(${esc(studentClass)})` : ""}</div>
                <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">Đề đang làm: ${esc(examTitle || sessionKey)}</div>
            `;

            const presets = isForce
                ? [
                    `Giáo viên (${meta.teacherName}) quyết định thu bài do phát hiện vi phạm quy chế phòng thi.`,
                    `Giáo viên (${meta.teacherName}) thu bài do học sinh sử dụng ứng dụng ngoài / chia đôi màn hình.`,
                    `Đã hết thời gian quy định của ca kiểm tra — hệ thống thu bài ngay.`
                ]
                : [
                    `👀 ${meta.teacherName} nhắc nhở: Em tập trung làm bài, không chuyển tab hay mở ứng dụng khác!`,
                    `⚠️ ${meta.teacherName} phát hiện em vừa rời khỏi màn hình thi — nếu tái phạm sẽ thu bài ngay!`,
                    `⏰ Còn ít phút nữa hết giờ, em kiểm tra lại bài và bấm Nộp bài sớm nhé!`
                ];

            document.getElementById("lc-presets-wrap").innerHTML =
                `<div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-bottom:6px;">Chọn nhanh mẫu thông báo:</div>` +
                presets.map((txt, i) => `<button type="button" class="st-preset-btn" onclick="LiveCommander.pickPreset(${i})">${esc(txt)}</button>`).join("");
            currentCmd.presets = presets;

            document.getElementById("lc-input-label").textContent = isForce
                ? "Lý do thu bài (hiển thị cho học sinh & lưu vào nhật ký giám sát):"
                : "Nội dung nhắc nhở (bật popup + âm báo ngay trên máy học sinh):";
            document.getElementById("lc-message-input").value = presets[0];

            const btn = document.getElementById("lc-send-btn");
            btn.textContent = isForce ? "🛑 Ép thu bài ngay lập tức" : "📢 Gửi nhắc nhở ngay";
            btn.className = isForce ? "btn btn-danger" : "btn btn-primary";

            document.getElementById("live-warn-modal").classList.add("open");
        }

        function pickPreset(idx) {
            if (!currentCmd || !currentCmd.presets || !currentCmd.presets[idx]) return;
            document.getElementById("lc-message-input").value = currentCmd.presets[idx];
        }

        function openWarn(sessionKey, studentName, studentClass, examTitle) {
            openModal("warn", sessionKey, studentName, studentClass, examTitle);
        }

        function openForceSubmit(sessionKey, studentName, studentClass, examTitle) {
            openModal("force_submit", sessionKey, studentName, studentClass, examTitle);
        }

        function close() {
            const m = document.getElementById("live-warn-modal");
            if (m) m.classList.remove("open");
        }

        async function submit() {
            if (!currentCmd) return;
            const msg = (document.getElementById("lc-message-input").value || "").trim();
            if (!msg) { toast("Vui lòng nhập nội dung thông báo!"); return; }
            const btn = document.getElementById("lc-send-btn");
            btn.disabled = true;
            btn.textContent = "⏳ Đang gửi lệnh...";
            try {
                const resp = await fetch("/api/live", {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        "x-admin-pass": adminPass()
                    },
                    body: JSON.stringify({
                        sessionKey: currentCmd.sessionKey,
                        commandType: currentCmd.mode,
                        message: msg
                    })
                });
                const data = await resp.json();
                if (!resp.ok || !data || !data.ok) {
                    toast("❌ Không gửi được lệnh: " + ((data && data.error) || resp.status));
                    return;
                }
                toast(currentCmd.mode === "force_submit"
                    ? `🛑 Đã phát lệnh THU BÀI tới ${currentCmd.studentName} (máy HS sẽ nộp trong 2–4 giây)!`
                    : `📢 Đã gửi nhắc nhở tới ${currentCmd.studentName}!`);
                close();
                if (typeof refreshLiveMonitor === "function") refreshLiveMonitor(true);
            } catch (e) {
                toast("❌ Lỗi kết nối khi gửi lệnh từ xa!");
            } finally {
                btn.disabled = false;
            }
        }

        function renderCardControls(x) {
            const sk = String(x.sessionKey || "").replace(/[^a-zA-Z0-9_.:-]/g, "");
            sessionCache[sk] = x;
            let cmdBadge = "";
            if (x.lastCommandType) {
                const timeStr = x.lastCommandAt ? new Date(x.lastCommandAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";
                const label = x.lastCommandType === "force_submit" ? "lệnh thu bài" : "nhắc nhở";
                cmdBadge = x.lastCommandAcked
                    ? `<div class="st-cmd-badge acked">✓ Học sinh đã nhận ${label}${timeStr ? " (" + timeStr + ")" : ""}</div>`
                    : `<div class="st-cmd-badge pending">⏳ Đang chuyển ${label} tới máy HS...</div>`;
            }
            if (x.liveState === "submitted") return cmdBadge;
            return `
                ${cmdBadge}
                <div class="st-live-actions">
                    <button type="button" class="btn btn-sm" style="flex:1;" onclick="LiveCommander.openWarn('${esc(sk)}')">📢 Nhắc nhở</button>
                    <button type="button" class="btn btn-danger btn-sm" style="flex:1;" onclick="LiveCommander.openForceSubmit('${esc(sk)}')">🛑 Thu bài ngay</button>
                </div>
            `;
        }

        return { openWarn, openForceSubmit, pickPreset, close, submit, renderCardControls };
    })();

    /* ======================================================================
       MODULE 3: STUDENT REPORT CARD (BIỂU ĐỒ TIẾN BỘ + MẪU ZALO + ẢNH PNG)
       ====================================================================== */
    const StudentReportCard = (function () {
        let activeReport = null;

        function computeStudentReport(username) {
            const meta = getPortalMeta();
            const students = typeof getStudents === "function" ? getStudents() : [];
            const subs = typeof getSubmissions === "function" ? getSubmissions() : [];
            const uLower = String(username || "").trim().toLowerCase();

            const stu = students.find(s => String(s.username || "").trim().toLowerCase() === uLower) || null;
            const mySubs = subs
                .filter(s => String(s.studentUsername || "").trim().toLowerCase() === uLower)
                .slice()
                .sort((a, b) => (Number(a.submittedAt) || 0) - (Number(b.submittedAt) || 0));

            const firstSub = mySubs[mySubs.length - 1] || {};
            const name = (stu && stu.name) || firstSub.studentName || username;
            const className = (stu && stu.className) || firstSub.studentClass || "—";
            const grade = typeof inferGradeFromClass === "function" ? inferGradeFromClass(className, username) : "11";

            const count = mySubs.length;
            const scores = mySubs.map(s => Number(s.score) || 0);
            const avg = count ? scores.reduce((a, b) => a + b, 0) / count : 0;
            const best = count ? Math.max(...scores) : 0;
            const latest = count ? scores[count - 1] : 0;
            const delta = count >= 2 ? (scores[count - 1] - scores[count - 2]) : null;
            const violationCount = mySubs.filter(s => {
                const pr = s.proctor || {};
                return (Number(pr.leaves) || 0) > 0 || pr.autoSubmitted || pr.status === "warn" || pr.status === "auto_submitted";
            }).length;

            // Tỷ lệ đạt từng phần (chuẩn P1:3, P2:2, P3:2, P4:3)
            const partDefs = [
                { key: "p1", name: "Phần 1: Trắc nghiệm", short: "Trắc nghiệm", stdMax: 3.0 },
                { key: "p2", name: "Phần 2: Đúng / Sai", short: "Đúng / Sai", stdMax: 2.0 },
                { key: "p3", name: "Phần 3: Trả lời ngắn", short: "Trả lời ngắn", stdMax: 2.0 },
                { key: "p4", name: "Phần 4: Tự luận ngắn", short: "Tự luận ngắn", stdMax: 3.0 }
            ];
            const partStats = partDefs.map(pd => {
                if (!count) return Object.assign({}, pd, { avgScore: 0, pct: 0 });
                const vals = mySubs.map(s => Number((s.partScores || {})[pd.key]) || 0);
                const maxSeen = Math.max(pd.stdMax, ...vals);
                const avgPart = vals.reduce((a, b) => a + b, 0) / count;
                const pct = Math.min(100, Math.round((avgPart / maxSeen) * 100));
                return Object.assign({}, pd, { avgScore: avgPart, maxBase: maxSeen, pct });
            });

            const sortedParts = partStats.slice().sort((a, b) => b.pct - a.pct);
            const strongest = count ? sortedParts[0] : null;
            const weakest = count ? sortedParts[sortedParts.length - 1] : null;

            let remark = "Chưa có dữ liệu bài làm để đánh giá.";
            if (count > 0) {
                const level = avg >= 8.5 ? "Xuất sắc" : (avg >= 8 ? "Giỏi" : (avg >= 6.5 ? "Khá" : (avg >= 5 ? "Đạt yêu cầu" : "Cần cố gắng thêm")));
                const trendTxt = delta === null
                    ? ""
                    : (delta > 0.2 ? ` Có tiến bộ rõ (+${fmtScore(delta)}đ so với bài trước).`
                        : (delta < -0.2 ? ` Điểm bài gần nhất giảm ${fmtScore(Math.abs(delta))}đ, cần ôn tập lại kiến thức.` : " Phong độ ổn định."));
                const focusTxt = weakest && weakest.pct < 75
                    ? ` Điểm mạnh: ${strongest.short} (${strongest.pct}%). Cần rèn thêm: ${weakest.short} (${weakest.pct}%).`
                    : ` Các kỹ năng làm bài khá đồng đều (nổi bật: ${strongest.short} ${strongest.pct}%).`;
                remark = `Học lực hiện tại: ${level} (TB ${fmtScore(avg)}/10).${trendTxt}${focusTxt}`;
            }

            const latestSub = mySubs[count - 1];
            const latestLine = latestSub
                ? `• Bài gần nhất: ${latestSub.examTitle || latestSub.examId} — ${fmtScore(latestSub.score)}/10 (${new Date(latestSub.submittedAt).toLocaleDateString("vi-VN")})`
                : "• Chưa có bài nộp.";
            const zaloText = [
                `📊 PHIẾU BÁO ĐIỂM MÔN ${meta.subject.toUpperCase()}`,
                `👤 Học sinh: ${name} — Lớp ${className} (Khối ${grade})`,
                `━━━━━━━━━━━━━━━━━━`,
                `• Số đợt kiểm tra đã làm: ${count} bài`,
                `• Điểm trung bình: ${fmtScore(avg)}/10 | Cao nhất: ${fmtScore(best)}/10`,
                latestLine,
                count > 0 ? `• Chi tiết kỹ năng: P1 ${partStats[0].pct}% | P2 ${partStats[1].pct}% | P3 ${partStats[2].pct}% | P4 ${partStats[3].pct}%` : "",
                violationCount > 0 ? `• Lưu ý kỷ luật thi: Có ${violationCount} bài ghi nhận cảnh báo rời màn hình.` : `• Ý thức làm bài: Nghiêm túc (100% bài sạch).`,
                `💡 Nhận xét: ${remark}`,
                `— ${meta.teacherName} (${meta.subject})`
            ].filter(Boolean).join("\n");

            return {
                meta, username, name, className, grade, count, avg, best, latest, delta,
                violationCount, partStats, strongest, weakest, remark, mySubs, zaloText
            };
        }

        function buildSvgChart(mySubs, primaryHex) {
            const W = 640, H = 205, padL = 40, padR = 24, padT = 22, padB = 34;
            const plotW = W - padL - padR;
            const plotH = H - padT - padB;
            if (!mySubs.length) {
                return `<div style="text-align:center; padding:32px 12px; color:var(--text-muted); font-size:13px;">Chưa có bài làm để vẽ biểu đồ tiến bộ.</div>`;
            }

            const yOf = sc => padT + plotH - (Math.max(0, Math.min(10, Number(sc) || 0)) / 10) * plotH;
            const xOf = i => mySubs.length === 1 ? (padL + plotW / 2) : (padL + (i / (mySubs.length - 1)) * plotW);

            const grid = [0, 5, 8, 10].map(v => {
                const y = yOf(v);
                const stroke = v === 5 ? "#f59e0b" : (v === 8 ? "#10b981" : "#cbd5e1");
                const dash = (v === 5 || v === 8) ? 'stroke-dasharray="4 4"' : "";
                return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="${stroke}" stroke-width="1" ${dash} opacity="0.65"/>
                        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#64748b">${v}</text>`;
            }).join("");

            const pts = mySubs.map((s, i) => ({
                x: xOf(i),
                y: yOf(s.score),
                score: Number(s.score) || 0,
                label: (s.examId || `Bài ${i + 1}`).toUpperCase().slice(0, 10),
                date: s.submittedAt ? new Date(s.submittedAt).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : ""
            }));

            const polyPts = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
            const areaPts = pts.length > 1
                ? `${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${polyPts} ${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`
                : "";

            const dots = pts.map(p => `
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" fill="#fff" stroke="${primaryHex}" stroke-width="3"/>
                <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="800" fill="${primaryHex}">${fmtScore(p.score)}</text>
                <text x="${p.x.toFixed(1)}" y="${H - 15}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569">${esc(p.label)}</text>
                <text x="${p.x.toFixed(1)}" y="${H - 3}" text-anchor="middle" font-size="9.5" fill="#94a3b8">${esc(p.date)}</text>
            `).join("");

            return `
                <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block;">
                    <defs>
                        <linearGradient id="stChartGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="${primaryHex}" stop-opacity="0.22"/>
                            <stop offset="100%" stop-color="${primaryHex}" stop-opacity="0.01"/>
                        </linearGradient>
                    </defs>
                    ${grid}
                    ${areaPts ? `<polygon points="${areaPts}" fill="url(#stChartGrad)"/>` : ""}
                    ${pts.length > 1 ? `<polyline points="${polyPts}" fill="none" stroke="${primaryHex}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
                    ${dots}
                </svg>
            `;
        }

        function open(username) {
            ensureStudioUI();
            if (!username) { toast("Không xác định được mã học sinh!"); return; }
            const r = computeStudentReport(username);
            activeReport = r;

            document.getElementById("sr-modal-title").textContent = `📈 Hồ sơ tiến bộ — ${r.name} (${r.className})`;
            const trendStr = r.delta === null
                ? "Bài đầu tiên"
                : (r.delta > 0 ? `+${fmtScore(r.delta)}đ ↑` : (r.delta < 0 ? `-${fmtScore(Math.abs(r.delta))}đ ↓` : "Ổn định"));
            const trendColor = r.delta > 0 ? "#16a34a" : (r.delta < 0 ? "#dc2626" : "var(--text-muted)");

            const barsHtml = r.partStats.map(p => {
                const col = p.pct >= 80 ? "#16a34a" : (p.pct >= 50 ? "#f59e0b" : "#dc2626");
                return `
                    <div class="st-bar-row">
                        <div style="font-weight:700;">${esc(p.name)}</div>
                        <div class="st-bar-track"><div class="st-bar-fill" style="width:${p.pct}%; background:${col};"></div></div>
                        <div style="text-align:right; font-weight:800; color:${col};">${p.pct}%</div>
                    </div>
                `;
            }).join("");

            const histRows = r.mySubs.slice().reverse().map((s, idx) => {
                const ps = s.partScores || {};
                const dt = s.submittedAt ? new Date(s.submittedAt).toLocaleString("vi-VN") : "—";
                const pInfo = typeof getProctorStatusInfo === "function" ? getProctorStatusInfo(s) : { cls: "pill-on", text: "✅ Sạch" };
                return `
                    <tr>
                        <td>${r.mySubs.length - idx}</td>
                        <td><strong>${esc(s.examTitle || s.examId)}</strong></td>
                        <td><span class="pill pill-score">${fmtScore(s.score)}</span></td>
                        <td style="font-size:12px; color:var(--text-muted);">P1:${fmtScore(ps.p1)} • P2:${fmtScore(ps.p2)} • P3:${fmtScore(ps.p3)} • P4:${fmtScore(ps.p4)}</td>
                        <td><span class="pill ${pInfo.cls}">${pInfo.text}</span></td>
                        <td style="font-size:12px; color:var(--text-muted);">${dt}</td>
                        <td><button type="button" class="btn btn-sm" onclick="StudentReportCard.close(); openSubmissionDetail('${esc(s.id)}');">🔍 Xem</button></td>
                    </tr>
                `;
            }).join("");

            document.getElementById("sr-modal-body").innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                    <div>
                        <span class="pill pill-k${esc(r.grade)}">Khối ${esc(r.grade)}</span>
                        <strong style="font-size:17px; margin-left:6px;">${esc(r.name)}</strong>
                        <span style="font-size:13px; color:var(--text-muted); margin-left:6px;">Lớp ${esc(r.className)} • Mã: <code>${esc(r.username)}</code></span>
                    </div>
                    <span style="font-size:12.5px; font-weight:800; color:${trendColor};">Xu hướng: ${trendStr}</span>
                </div>

                <div class="st-kpi-4">
                    <div class="st-kpi-box"><div class="st-kpi-lbl">Điểm trung bình</div><div class="st-kpi-val">${fmtScore(r.avg)}</div></div>
                    <div class="st-kpi-box"><div class="st-kpi-lbl">Điểm cao nhất</div><div class="st-kpi-val" style="color:#16a34a;">${fmtScore(r.best)}</div></div>
                    <div class="st-kpi-box"><div class="st-kpi-lbl">Tổng số bài nộp</div><div class="st-kpi-val" style="color:var(--accent);">${r.count}</div></div>
                    <div class="st-kpi-box"><div class="st-kpi-lbl">Cảnh báo giám sát</div><div class="st-kpi-val" style="color:${r.violationCount > 0 ? "#dc2626" : "#16a34a"};">${r.violationCount}</div></div>
                </div>

                <div class="st-chart-card">
                    <div style="font-weight:800; font-size:13.5px; margin-bottom:6px; color:var(--primary);">📈 Biểu đồ tiến bộ qua các đợt kiểm tra</div>
                    ${buildSvgChart(r.mySubs, r.meta.primaryHex)}
                </div>

                <div class="st-chart-card">
                    <div style="font-weight:800; font-size:13.5px; margin-bottom:10px; color:var(--primary);">🎯 Phân tích điểm mạnh & phần cần rèn thêm</div>
                    ${barsHtml}
                    <div style="margin-top:10px; padding:10px 12px; border-radius:9px; background:var(--surface-soft); font-size:13px; line-height:1.5;">
                        <strong>💡 Nhận xét tự động:</strong> ${esc(r.remark)}
                    </div>
                </div>

                <div class="st-chart-card">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                        <strong style="font-size:13.5px; color:var(--primary);">💬 Mẫu tin nhắn gửi Phụ huynh / Nhóm lớp Zalo</strong>
                        <button type="button" class="btn btn-sm" onclick="StudentReportCard.copyZalo()">📋 Sao chép ngay</button>
                    </div>
                    <textarea id="sr-zalo-text" class="st-zalo-box">${esc(r.zaloText)}</textarea>
                </div>

                <div class="st-chart-card" style="margin-bottom:0;">
                    <div style="font-weight:800; font-size:13.5px; margin-bottom:8px; color:var(--primary);">📋 Lịch sử các đợt kiểm tra (${r.count})</div>
                    ${histRows
                        ? `<div class="table-wrap"><table class="compact-table"><thead><tr><th>#</th><th>Đề thi</th><th>Điểm</th><th>Chi tiết phần</th><th>Giám sát</th><th>Nộp lúc</th><th></th></tr></thead><tbody>${histRows}</tbody></table></div>`
                        : `<div style="font-size:13px; color:var(--text-muted); padding:10px 0;">Học sinh này chưa nộp bài nào.</div>`}
                </div>
            `;

            document.getElementById("student-report-modal").classList.add("open");
        }

        function close() {
            const m = document.getElementById("student-report-modal");
            if (m) m.classList.remove("open");
        }

        async function copyZalo() {
            const ta = document.getElementById("sr-zalo-text");
            const txt = (ta && ta.value) || (activeReport && activeReport.zaloText) || "";
            if (!txt) return;
            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(txt);
                } else if (ta) {
                    ta.select();
                    document.execCommand("copy");
                }
                toast("✅ Đã sao chép mẫu tin nhắn Zalo — dán (Ctrl+V) gửi phụ huynh ngay!");
            } catch (e) {
                if (ta) { ta.select(); document.execCommand("copy"); }
                toast("✅ Đã sao chép mẫu tin nhắn Zalo!");
            }
        }

        function roundRect(ctx, x, y, w, h, r) {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
        }

        function wrapCanvasText(ctx, text, x, y, maxW, lineH) {
            const words = String(text || "").split(/\s+/);
            let line = "";
            let curY = y;
            words.forEach(w => {
                const test = line ? (line + " " + w) : w;
                if (ctx.measureText(test).width > maxW && line) {
                    ctx.fillText(line, x, curY);
                    line = w;
                    curY += lineH;
                } else {
                    line = test;
                }
            });
            if (line) { ctx.fillText(line, x, curY); curY += lineH; }
            return curY;
        }

        function downloadPng() {
            if (!activeReport) return;
            const r = activeReport;
            const W = 1080, H = 1360;
            const canvas = document.createElement("canvas");
            canvas.width = W;
            canvas.height = H;
            const ctx = canvas.getContext("2d");

            // Nền tổng thể
            ctx.fillStyle = "#f1f5f9";
            ctx.fillRect(0, 0, W, H);

            // Header gradient
            const grad = ctx.createLinearGradient(0, 0, W, 210);
            grad.addColorStop(0, r.meta.isChem ? "#0f766e" : "#1e3a8a");
            grad.addColorStop(1, r.meta.isChem ? "#059669" : "#0f766e");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, W, 215);

            ctx.fillStyle = "rgba(255,255,255,0.88)";
            ctx.font = "700 22px 'Segoe UI', Arial, sans-serif";
            ctx.fillText(`PHIẾU BÁO ĐIỂM & TIẾN BỘ HỌC TẬP • ${r.meta.subject.toUpperCase()}`, 52, 58);

            ctx.fillStyle = "#ffffff";
            ctx.font = "900 44px 'Segoe UI', Arial, sans-serif";
            ctx.fillText(r.name, 52, 118);

            ctx.fillStyle = "rgba(255,255,255,0.92)";
            ctx.font = "600 24px 'Segoe UI', Arial, sans-serif";
            ctx.fillText(`Lớp ${r.className}  •  Khối ${r.grade}  •  Ngày xuất: ${new Date().toLocaleDateString("vi-VN")}`, 52, 166);

            // 4 KPI cards
            const kpis = [
                { lbl: "ĐIỂM TRUNG BÌNH", val: fmtScore(r.avg) + "/10", col: r.meta.primaryHex },
                { lbl: "ĐIỂM CAO NHẤT", val: fmtScore(r.best) + "/10", col: "#16a34a" },
                { lbl: "SỐ ĐỢT KIỂM TRA", val: String(r.count) + " bài", col: "#0f766e" },
                { lbl: "Ý THỨC PHÒNG THI", val: r.violationCount > 0 ? `${r.violationCount} cảnh báo` : "Nghiêm túc", col: r.violationCount > 0 ? "#dc2626" : "#16a34a" }
            ];
            kpis.forEach((k, idx) => {
                const bx = 52 + idx * 249;
                const by = 240;
                ctx.fillStyle = "#ffffff";
                roundRect(ctx, bx, by, 232, 116, 16);
                ctx.fill();
                ctx.strokeStyle = "#e2e8f0";
                ctx.lineWidth = 2;
                ctx.stroke();

                ctx.fillStyle = "#64748b";
                ctx.font = "700 16px 'Segoe UI', Arial, sans-serif";
                ctx.fillText(k.lbl, bx + 20, by + 38);

                ctx.fillStyle = k.col;
                ctx.font = "900 34px 'Segoe UI', Arial, sans-serif";
                ctx.fillText(k.val, bx + 20, by + 88);
            });

            // Biểu đồ tiến bộ
            const cX = 52, cY = 382, cW = 976, cH = 305;
            ctx.fillStyle = "#ffffff";
            roundRect(ctx, cX, cY, cW, cH, 18);
            ctx.fill();
            ctx.strokeStyle = "#e2e8f0";
            ctx.stroke();

            ctx.fillStyle = "#0f172a";
            ctx.font = "800 23px 'Segoe UI', Arial, sans-serif";
            ctx.fillText("BIỂU ĐỒ TIẾN BỘ ĐIỂM SỐ", cX + 26, cY + 42);

            const pL = cX + 74, pR = cX + cW - 44, pT = cY + 72, pB = cY + cH - 56;
            const pW = pR - pL, pH = pB - pT;
            const yOf = sc => pB - (Math.max(0, Math.min(10, Number(sc) || 0)) / 10) * pH;

            [0, 5, 8, 10].forEach(v => {
                const y = yOf(v);
                ctx.save();
                ctx.strokeStyle = v === 5 ? "#f59e0b" : (v === 8 ? "#10b981" : "#cbd5e1");
                ctx.lineWidth = 1.5;
                if (v === 5 || v === 8) ctx.setLineDash([7, 6]);
                ctx.beginPath(); ctx.moveTo(pL, y); ctx.lineTo(pR, y); ctx.stroke();
                ctx.restore();
                ctx.fillStyle = "#64748b";
                ctx.font = "700 17px 'Segoe UI', Arial, sans-serif";
                ctx.textAlign = "right";
                ctx.fillText(String(v), pL - 14, y + 6);
            });
            ctx.textAlign = "left";

            if (r.mySubs.length > 0) {
                const pts = r.mySubs.slice(-10).map((s, i, arr) => ({
                    x: arr.length === 1 ? (pL + pW / 2) : (pL + (i / (arr.length - 1)) * pW),
                    y: yOf(s.score),
                    sc: Number(s.score) || 0,
                    lbl: (s.examId || `B${i + 1}`).toUpperCase().slice(0, 10)
                }));
                if (pts.length > 1) {
                    ctx.strokeStyle = r.meta.primaryHex;
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
                    ctx.stroke();
                }
                pts.forEach(p => {
                    ctx.fillStyle = "#ffffff";
                    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill();
                    ctx.strokeStyle = r.meta.primaryHex;
                    ctx.lineWidth = 4.5;
                    ctx.stroke();

                    ctx.textAlign = "center";
                    ctx.fillStyle = r.meta.primaryHex;
                    ctx.font = "800 20px 'Segoe UI', Arial, sans-serif";
                    ctx.fillText(fmtScore(p.sc), p.x, p.y - 16);

                    ctx.fillStyle = "#475569";
                    ctx.font = "700 15px 'Segoe UI', Arial, sans-serif";
                    ctx.fillText(p.lbl, p.x, pB + 28);
                });
                ctx.textAlign = "left";
            } else {
                ctx.fillStyle = "#94a3b8";
                ctx.font = "600 20px 'Segoe UI', Arial, sans-serif";
                ctx.fillText("Chưa có dữ liệu bài nộp.", pL + 20, pT + 70);
            }

            // Phân tích kỹ năng 4 phần
            const sY = 712, sH = 278;
            ctx.fillStyle = "#ffffff";
            roundRect(ctx, cX, sY, cW, sH, 18);
            ctx.fill();
            ctx.strokeStyle = "#e2e8f0";
            ctx.stroke();

            ctx.fillStyle = "#0f172a";
            ctx.font = "800 23px 'Segoe UI', Arial, sans-serif";
            ctx.fillText("PHÂN TÍCH MỨC ĐỘ THÀNH THẠO TỪNG PHẦN", cX + 26, sY + 42);

            r.partStats.forEach((p, i) => {
                const ry = sY + 76 + i * 47;
                const col = p.pct >= 80 ? "#16a34a" : (p.pct >= 50 ? "#f59e0b" : "#dc2626");
                ctx.fillStyle = "#1e293b";
                ctx.font = "700 20px 'Segoe UI', Arial, sans-serif";
                ctx.fillText(p.name, cX + 26, ry + 18);

                const barX = cX + 320, barW = 530;
                ctx.fillStyle = "#e2e8f0";
                roundRect(ctx, barX, ry + 2, barW, 20, 10);
                ctx.fill();

                if (p.pct > 0) {
                    ctx.fillStyle = col;
                    roundRect(ctx, barX, ry + 2, Math.max(20, (barW * p.pct) / 100), 20, 10);
                    ctx.fill();
                }

                ctx.fillStyle = col;
                ctx.font = "900 21px 'Segoe UI', Arial, sans-serif";
                ctx.textAlign = "right";
                ctx.fillText(`${p.pct}%`, cX + cW - 28, ry + 19);
                ctx.textAlign = "left";
            });

            // Nhận xét & Lịch sử gần nhất
            const nY = 1014, nH = 266;
            ctx.fillStyle = "#ffffff";
            roundRect(ctx, cX, nY, cW, nH, 18);
            ctx.fill();
            ctx.strokeStyle = "#e2e8f0";
            ctx.stroke();

            ctx.fillStyle = r.meta.primaryHex;
            ctx.font = "800 22px 'Segoe UI', Arial, sans-serif";
            ctx.fillText("NHẬN XÉT & ĐỊNH HƯỚNG ÔN TẬP", cX + 26, nY + 42);

            ctx.fillStyle = "#1e293b";
            ctx.font = "600 21px 'Segoe UI', Arial, sans-serif";
            let nextY = wrapCanvasText(ctx, r.remark, cX + 26, nY + 78, cW - 52, 32);

            const recent = r.mySubs.slice(-3).reverse();
            if (recent.length) {
                nextY = Math.max(nextY + 12, nY + 150);
                ctx.fillStyle = "#64748b";
                ctx.font = "700 17px 'Segoe UI', Arial, sans-serif";
                ctx.fillText("CÁC BÀI KIỂM TRA GẦN NHẤT:", cX + 26, nextY);
                recent.forEach((s, i) => {
                    const dt = s.submittedAt ? new Date(s.submittedAt).toLocaleDateString("vi-VN") : "";
                    ctx.fillStyle = "#334155";
                    ctx.font = "600 18px 'Segoe UI', Arial, sans-serif";
                    ctx.fillText(`• ${s.examTitle || s.examId} (${dt}): ${fmtScore(s.score)}/10`, cX + 26, nextY + 28 + i * 26);
                });
            }

            // Footer chữ ký giáo viên
            ctx.fillStyle = "#64748b";
            ctx.font = "700 20px 'Segoe UI', Arial, sans-serif";
            ctx.fillText(`Giáo viên phụ trách: ${r.meta.teacherName} — ${r.meta.subject}`, 52, 1324);
            ctx.textAlign = "right";
            ctx.fillText(window.location.host || "Hệ thống kiểm tra trực tuyến", W - 52, 1324);

            const a = document.createElement("a");
            a.download = `phieu-diem-${slugifyId(r.username || r.name) || "hoc-sinh"}.png`;
            a.href = canvas.toDataURL("image/png");
            a.click();
            toast("🖼️ Đã tải ảnh Phiếu Báo Điểm (PNG) — gửi thẳng qua Zalo cho phụ huynh nhé!");
        }

        return { open, close, copyZalo, downloadPng, computeStudentReport };
    })();

    global.ExamStudio = ExamStudio;
    global.LiveCommander = LiveCommander;
    global.StudentReportCard = StudentReportCard;
})(typeof window !== "undefined" ? window : globalThis);
