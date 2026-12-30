import { waitUntil, metric } from '@vercel/functions';
import {
    PORTAL_SUBJECT,
    SERVICE_NAME,
    ensureSchema,
    getSql,
    getAdminPass,
    getPortalConfig,
    setKvValue,
    getEffectiveGradeConfig,
    normalizeLoginUsername,
    formatVNDateTime,
    mapStudentRow,
    mapSubmissionRow,
    mirrorToGoogleSheets
} from './_lib/db.js';
import {
    loadPrivateExamAsync,
    clearExamCache,
    gradeExamSubmission,
    gradeSingleQuestion,
    buildSolutionsPack
} from './_lib/grader.js';

function json(data, status = 200) {
    return Response.json(data, {
        status,
        headers: { 'Cache-Control': 'no-store, max-age=0' }
    });
}

async function findStudentByInput(sql, rawUsername) {
    const raw = String(rawUsername || '').trim().toLowerCase();
    const norm = normalizeLoginUsername(rawUsername);
    if (!raw && !norm) return null;
    const rows = await sql`
        SELECT * FROM students
        WHERE LOWER(username) = ${raw} OR LOWER(username) = ${norm}
        LIMIT 1
    `;
    if (rows.length > 0) return rows[0];
    // Dự phòng nếu giáo viên gõ có dấu trực tiếp trong DB
    const all = await sql`SELECT * FROM students`;
    return all.find(r => normalizeLoginUsername(r.username) === norm) || null;
}

export async function GET(request) {
    try {
        await ensureSchema();
        const url = new URL(request.url);
        const action = url.searchParams.get('action') || 'ping';
        if (action === 'ping' || action === 'getPublicConfig') {
            const config = await getPortalConfig();
            return json({
                ok: true,
                service: SERVICE_NAME,
                engine: 'neon-postgres-v4',
                serverTime: Date.now(),
                config
            });
        }
        return json({ ok: false, error: 'Hành động GET không hỗ trợ.' }, 400);
    } catch (err) {
        console.error('[api/portal GET] error:', err);
        return json({ ok: false, error: String(err?.message || err) }, 500);
    }
}

export async function POST(request) {
    const startedAt = performance.now();
    try {
        await ensureSchema();
        const sql = getSql();
        const body = await request.json().catch(() => ({}));
        const action = String(body.action || '');

        /* 1. Học sinh đăng nhập (Họ tên không dấu + Lớp, khóa cứng 1 thiết bị) */
        if (action === 'studentLogin') {
            const rawU = String(body.username || '').trim();
            const devId = String(body.deviceId || '').trim();
            const devInfo = String(body.deviceInfo || 'Thiết bị không rõ').trim();
            if (!rawU || !devId) {
                return json({ ok: false, error: 'Thiếu tên đăng nhập hoặc mã thiết bị!' });
            }
            const acc = await findStudentByInput(sql, rawU);
            if (!acc) {
                metric('portal.login', 1, { subject: PORTAL_SUBJECT, outcome: 'not_found' });
                return json({ ok: false, error: 'Tên đăng nhập không tồn tại. Vui lòng kiểm tra lại họ tên + lớp!' });
            }
            if (acc.active === false) {
                metric('portal.login', 1, { subject: PORTAL_SUBJECT, outcome: 'locked' });
                return json({ ok: false, error: 'Tài khoản này đang tạm khóa. Liên hệ giáo viên!' });
            }

            let boundAt = acc.bound_at || '';
            if (!acc.bound_device_id) {
                boundAt = formatVNDateTime(Date.now());
                await sql`
                    UPDATE students
                    SET bound_device_id = ${devId}, bound_device_info = ${devInfo}, bound_at = ${boundAt}
                    WHERE username = ${acc.username}
                `;
            } else if (acc.bound_device_id !== devId) {
                metric('portal.login', 1, { subject: PORTAL_SUBJECT, outcome: 'device_mismatch' });
                return json({
                    ok: false,
                    error: `Tên đăng nhập "${acc.username}" đã được sử dụng trên thiết bị khác (${acc.bound_device_info || acc.bound_device_id}). Mỗi tài khoản chỉ dùng cho 1 thiết bị — liên hệ giáo viên để gỡ khóa nếu em đổi máy!`
                });
            }

            const [config, mySubRows] = await Promise.all([
                getPortalConfig(),
                sql`SELECT * FROM submissions WHERE LOWER(username) = LOWER(${acc.username}) ORDER BY submitted_at_ms DESC LIMIT 100`
            ]);
            metric('portal.login', 1, { subject: PORTAL_SUBJECT, outcome: 'success' });
            return json({
                ok: true,
                engine: 'neon-postgres-v4',
                serverTime: Date.now(),
                student: {
                    username: acc.username,
                    name: acc.name,
                    className: acc.class_name || '',
                    deviceId: devId,
                    boundAt
                },
                config,
                mySubmissions: mySubRows.map(mapSubmissionRow)
            });
        }

        /* 2. Lấy lịch sử riêng của học sinh */
        if (action === 'studentGetHistory') {
            const rawU = String(body.username || '').trim();
            const devId = String(body.deviceId || '').trim();
            const acc = await findStudentByInput(sql, rawU);
            if (!acc || acc.active === false || acc.bound_device_id !== devId) {
                return json({ ok: false, error: 'Thiết bị hoặc tài khoản không hợp lệ.' });
            }
            const [config, mySubRows] = await Promise.all([
                getPortalConfig(),
                sql`SELECT * FROM submissions WHERE LOWER(username) = LOWER(${acc.username}) ORDER BY submitted_at_ms DESC LIMIT 100`
            ]);
            return json({
                ok: true,
                serverTime: Date.now(),
                config,
                mySubmissions: mySubRows.map(mapSubmissionRow)
            });
        }

        /* 3. Chấm thử 1 câu trên máy chủ (chỉ cho phép khi đang bật chế độ Ôn tập allowHintsAndCheck) */
        if (action === 'checkQuestion') {
            const examId = String(body.examId || '').trim();
            const qid = String(body.qid || '').trim();
            const tfMode = String(body.tfMode || 'moet');
            const exam = await loadPrivateExamAsync(examId);
            if (!exam) return json({ ok: false, error: 'Không tìm thấy đề thi.' }, 404);
            const portalCfg = await getPortalConfig();
            const eff = getEffectiveGradeConfig(portalCfg, examId, exam.grade);
            if (!eff.allowHintsAndCheck) {
                return json({ ok: false, error: 'Chế độ Kiểm tra đang khóa nút Kiểm tra từng câu!' }, 403);
            }
            const graded = gradeSingleQuestion(exam, qid, body.answer, tfMode);
            if (!graded) return json({ ok: false, error: 'Không tìm thấy câu hỏi.' }, 404);
            return json({ ok: true, result: graded.result, keyInfo: graded.keyInfo });
        }

        /* 4. Học sinh nộp bài -> CHẤM ĐIỂM ĐỘC LẬP 100% TRÊN MÁY CHỦ + LƯU NEON POSTGRES + SAO LƯU NGẦM GOOGLE SHEETS */
        if (action === 'submitExam') {
            const sub = body.submission || body || {};
            const rawU = String(sub.studentUsername || body.username || '').trim();
            const devId = String(sub.deviceId || body.deviceId || '').trim();
            const examId = String(sub.examId || body.examId || '').trim();
            const tfMode = String(sub.tfMode || body.tfMode || 'moet');

            const acc = await findStudentByInput(sql, rawU);
            if (!acc || acc.active === false) {
                metric('portal.submission_graded', 1, { subject: PORTAL_SUBJECT, outcome: 'invalid_account' });
                return json({ ok: false, code: 'INVALID_ACCOUNT', error: 'Tài khoản không hợp lệ hoặc đã bị khóa.' });
            }
            if (!acc.bound_device_id && devId) {
                const boundAt = formatVNDateTime(Date.now());
                await sql`
                    UPDATE students
                    SET bound_device_id = ${devId}, bound_device_info = 'Auto-bound on submit', bound_at = ${boundAt}
                    WHERE username = ${acc.username}
                `;
                acc.bound_device_id = devId;
            }
            if (!devId || acc.bound_device_id !== devId) {
                metric('portal.submission_graded', 1, { subject: PORTAL_SUBJECT, outcome: 'device_mismatch' });
                return json({ ok: false, code: 'DEVICE_MISMATCH', error: 'Phiên đăng nhập không hợp lệ hoặc thiết bị không khớp.' });
            }

            const subId = String(sub.id || `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
            const existingById = await sql`SELECT * FROM submissions WHERE id = ${subId} LIMIT 1`;
            const portalCfg = await getPortalConfig();
            const exam = await loadPrivateExamAsync(examId);
            const eff = getEffectiveGradeConfig(portalCfg, examId, exam && exam.grade);
            const hideAns = !!eff.proctoring.hideAnswersAfterSubmit;
            const hideScore = !!(hideAns && eff.proctoring.hideScoreAfterSubmit);

            if (existingById.length > 0) {
                const mapped = mapSubmissionRow(existingById[0]);
                return json({
                    ok: true,
                    duplicate: true,
                    id: mapped.id,
                    serverTime: Date.now(),
                    gradedOnServer: true,
                    score: hideScore ? null : mapped.score,
                    partScores: hideScore ? null : mapped.partScores,
                    correctCount: mapped.correctCount,
                    partialCount: mapped.partialCount,
                    wrongCount: mapped.wrongCount,
                    hideAnswers: hideAns,
                    hideScore,
                    solutionsPack: (!hideAns && exam) ? buildSolutionsPack(exam) : null
                });
            }

            // Ép cứng giới hạn số lượt nộp (maxAttempts + retryGrants) ở Backend Postgres
            if (eff.proctoring.enabled && Number(eff.proctoring.maxAttempts) > 0) {
                const cntRows = await sql`
                    SELECT COUNT(*)::int AS cnt FROM submissions
                    WHERE LOWER(username) = LOWER(${acc.username}) AND exam_id = ${examId}
                `;
                const prevCount = cntRows[0]?.cnt || 0;
                const grants = (portalCfg && portalCfg.retryGrants) || {};
                const extra = Number(grants[acc.username.toLowerCase() + '__' + examId]) || 0;
                const allowed = Number(eff.proctoring.maxAttempts) + extra;
                if (prevCount >= allowed) {
                    metric('portal.submission_graded', 1, { subject: PORTAL_SUBJECT, grade: eff.grade, outcome: 'max_attempts' });
                    return json({
                        ok: false,
                        code: 'MAX_ATTEMPTS_EXCEEDED',
                        error: 'Bạn đã hết lượt làm bài cho đề này.',
                        message: 'Bạn đã hết lượt làm bài cho đề này.'
                    });
                }
            }

            // CHẤM ĐIỂM ĐỘC LẬP TRÊN MÁY CHỦ từ kho đề kín api/_exams/<examId>.json
            let graded;
            let gradedOnServer = false;
            const rawAnswers = body.answers || sub.answers || null;
            if (exam && rawAnswers && typeof rawAnswers === 'object') {
                graded = gradeExamSubmission(exam, rawAnswers, tfMode);
                gradedOnServer = true;
            } else {
                const ps = sub.partScores || {};
                graded = {
                    score: Number(sub.score) || 0,
                    partScores: {
                        p1: Number(ps.p1) || 0,
                        p2: Number(ps.p2) || 0,
                        p3: Number(ps.p3) || 0,
                        p4: Number(ps.p4) || 0
                    },
                    correctCount: Number(sub.correctCount) || 0,
                    partialCount: Number(sub.partialCount) || 0,
                    wrongCount: Number(sub.wrongCount) || 0,
                    checked: {},
                    details: Array.isArray(sub.details) ? sub.details : []
                };
            }

            const ts = Number(sub.submittedAt) || Date.now();
            const pr = sub.proctor || {};
            const logsArr = Array.isArray(pr.logs) ? pr.logs.slice(0, 60) : [];
            const examTitle = String((exam && exam.examTitle) || sub.examTitle || examId);

            await sql`
                INSERT INTO submissions (
                    id, submitted_at_ms, username, student_name, student_class,
                    exam_id, exam_title, score, p1, p2, p3, p4,
                    correct_count, partial_count, wrong_count, duration_sec, tf_mode,
                    device_id, tab_leaves, leave_sec, proctor_status, auto_reason,
                    proctor_logs, details, graded_on_server
                ) VALUES (
                    ${subId}, ${ts}, ${acc.username}, ${acc.name}, ${acc.class_name || ''},
                    ${examId}, ${examTitle}, ${graded.score},
                    ${graded.partScores.p1 || 0}, ${graded.partScores.p2 || 0},
                    ${graded.partScores.p3 || 0}, ${graded.partScores.p4 || 0},
                    ${graded.correctCount}, ${graded.partialCount}, ${graded.wrongCount},
                    ${Number(sub.durationSec) || 0}, ${tfMode}, ${devId},
                    ${Number(pr.leaves) || 0}, ${Number(pr.totalLeaveSec) || 0},
                    ${String(pr.status || 'clean')}, ${String(pr.autoReason || '')},
                    ${JSON.stringify(logsArr)}::jsonb, ${JSON.stringify(graded.details)}::jsonb,
                    ${gradedOnServer}
                )
            `;

            // Cập nhật trạng thái phòng thi trực tiếp thành 'submitted'
            const liveKey = `${acc.username.toLowerCase()}__${examId}`;
            await sql`
                INSERT INTO live_sessions (
                    session_key, username, student_name, student_class, grade,
                    exam_id, exam_title, device_id, status,
                    answered_count, total_questions, remaining_sec,
                    tab_leaves, leave_sec, blur_active, last_seen_ms, submitted_score
                ) VALUES (
                    ${liveKey}, ${acc.username}, ${acc.name}, ${acc.class_name || ''}, ${eff.grade},
                    ${examId}, ${examTitle}, ${devId}, 'submitted',
                    ${graded.details.length || 22}, ${graded.details.length || 22}, 0,
                    ${Number(pr.leaves) || 0}, ${Number(pr.totalLeaveSec) || 0}, FALSE, ${Date.now()}, ${graded.score}
                )
                ON CONFLICT (session_key) DO UPDATE SET
                    status = 'submitted',
                    blur_active = FALSE,
                    tab_leaves = EXCLUDED.tab_leaves,
                    leave_sec = EXCLUDED.leave_sec,
                    last_seen_ms = EXCLUDED.last_seen_ms,
                    submitted_score = EXCLUDED.submitted_score
            `;

            // Sao lưu ngầm sang Google Sheets cũ (không làm chậm trải nghiệm học sinh)
            waitUntil(mirrorToGoogleSheets({
                action: 'submitExam',
                submission: {
                    id: subId,
                    submittedAt: ts,
                    studentUsername: acc.username,
                    studentName: acc.name,
                    studentClass: acc.class_name || '',
                    examId,
                    examTitle,
                    score: graded.score,
                    partScores: graded.partScores,
                    correctCount: graded.correctCount,
                    partialCount: graded.partialCount,
                    wrongCount: graded.wrongCount,
                    durationSec: Number(sub.durationSec) || 0,
                    tfMode,
                    deviceId: devId,
                    proctor: {
                        leaves: Number(pr.leaves) || 0,
                        totalLeaveSec: Number(pr.totalLeaveSec) || 0,
                        status: String(pr.status || 'clean'),
                        autoReason: String(pr.autoReason || ''),
                        logs: logsArr
                    },
                    details: graded.details
                }
            }));

            metric('portal.submission_graded', 1, { subject: PORTAL_SUBJECT, grade: eff.grade, outcome: 'success' });
            metric('portal.grade_duration_ms', performance.now() - startedAt, { subject: PORTAL_SUBJECT });

            return json({
                ok: true,
                id: subId,
                serverTime: Date.now(),
                gradedOnServer,
                score: hideScore ? null : graded.score,
                partScores: hideScore ? null : graded.partScores,
                correctCount: graded.correctCount,
                partialCount: graded.partialCount,
                wrongCount: graded.wrongCount,
                checked: hideScore ? {} : graded.checked,
                hideAnswers: hideAns,
                hideScore,
                solutionsPack: (!hideAns && exam) ? buildSolutionsPack(exam) : null
            });
        }

        /* ===== API QUẢN TRỊ GIÁO VIÊN (XÁC THỰC adminPass) ===== */
        const adminPass = await getAdminPass();
        if (String(body.adminPass || '') !== adminPass) {
            return json({ ok: false, error: 'Sai mật khẩu quản trị!' }, 401);
        }

        if (action === 'adminVerify') {
            const [config, stuRows, subRows, liveRows] = await Promise.all([
                getPortalConfig(),
                sql`SELECT * FROM students ORDER BY class_name ASC, username ASC`,
                sql`SELECT * FROM submissions ORDER BY submitted_at_ms DESC LIMIT 2000`,
                sql`SELECT COUNT(*)::int AS cnt FROM live_sessions WHERE status = 'active' AND last_seen_ms > ${Date.now() - 30000}`
            ]);
            return json({
                ok: true,
                engine: 'neon-postgres-v4',
                serverTime: Date.now(),
                config,
                students: stuRows.map(mapStudentRow),
                submissions: subRows.map(mapSubmissionRow),
                activeLiveCount: liveRows[0]?.cnt || 0
            });
        }


        /* Tạo mới hoặc chỉnh sửa nội dung đề thi trực tiếp trong Neon Postgres (không cần GitHub/redeploy) */
        if (action === 'adminSaveExam') {
            const rawExam = body.exam;
            if (!rawExam || typeof rawExam !== 'object' || !Array.isArray(rawExam.parts) || rawExam.parts.length === 0) {
                return json({ ok: false, error: 'Dữ liệu đề thi không hợp lệ (thiếu danh sách phần/câu hỏi).' }, 400);
            }
            const safeId = String(rawExam.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
            if (!safeId) return json({ ok: false, error: 'Mã ID đề thi không hợp lệ (chỉ dùng chữ không dấu, số, gạch ngang).' }, 400);

            const grade = (rawExam.grade === '10' || rawExam.grade === '12') ? rawExam.grade : '11';
            const code = String(rawExam.code || safeId.toUpperCase()).trim();
            const title = String(rawExam.title || rawExam.examTitle || code).trim();
            const durationMin = Math.max(5, Math.min(240, Number(rawExam.durationMin) || 50));

            let qCount = 0;
            let totalPoints = 0;
            let hasDiagrams = false;
            rawExam.parts.forEach(pt => {
                (pt.questions || []).forEach(q => {
                    qCount++;
                    totalPoints += Number(q.points) || 0;
                    if (q.diagramId) hasDiagrams = true;
                });
            });
            if (qCount === 0) return json({ ok: false, error: 'Đề thi phải có ít nhất 1 câu hỏi.' }, 400);

            const normalizedExam = Object.assign({}, rawExam, {
                id: safeId,
                grade,
                code,
                pageTitle: rawExam.pageTitle || title.toUpperCase(),
                examTitle: rawExam.examTitle || title,
                badge: rawExam.badge || `Khối ${grade} • ${code}`,
                heading: rawExam.heading || title.toUpperCase(),
                storageKey: rawExam.storageKey || `${PORTAL_SUBJECT}_k${grade}_${safeId}_v1`,
                durationMin,
                hasDiagrams
            });

            await sql`
                INSERT INTO exams (id, grade, code, title, duration_min, exam_json, updated_at)
                VALUES (${safeId}, ${grade}, ${code}, ${title}, ${durationMin}, ${JSON.stringify(normalizedExam)}::jsonb, NOW())
                ON CONFLICT (id) DO UPDATE SET
                    grade = EXCLUDED.grade,
                    code = EXCLUDED.code,
                    title = EXCLUDED.title,
                    duration_min = EXCLUDED.duration_min,
                    exam_json = EXCLUDED.exam_json,
                    updated_at = NOW()
            `;
            clearExamCache(safeId);

            // Tự động đồng bộ mục đề vào portalConfig.exams
            let cfg = (body.config && typeof body.config === 'object') ? body.config : (await getPortalConfig());
            if (cfg && Array.isArray(cfg.exams)) {
                const accent = grade === '10' ? 'emerald' : (grade === '12' ? 'indigo' : 'blue');
                const metaEntry = {
                    id: safeId,
                    grade,
                    code,
                    title,
                    description: String(rawExam.description || `${qCount} câu • ${Math.round(totalPoints * 100) / 100} điểm • ${durationMin} phút (tạo trực tiếp trên hệ thống)`),
                    file: `exam.html?id=${safeId}`,
                    storageKey: normalizedExam.storageKey,
                    questionsCount: qCount,
                    hasDiagrams,
                    enabled: rawExam.enabled !== false,
                    accent,
                    storedInDb: true
                };
                const existingIdx = cfg.exams.findIndex(e => e && e.id === safeId);
                if (existingIdx >= 0) {
                    metaEntry.enabled = cfg.exams[existingIdx].enabled !== false;
                    cfg.exams[existingIdx] = Object.assign({}, cfg.exams[existingIdx], metaEntry);
                } else {
                    cfg.exams.unshift(metaEntry);
                }
                await setKvValue('portalConfig', JSON.stringify(cfg));
                waitUntil(mirrorToGoogleSheets({ action: 'adminSaveConfig', adminPass, config: cfg }));
            }

            return json({
                ok: true,
                id: safeId,
                questionsCount: qCount,
                totalPoints: Math.round(totalPoints * 100) / 100,
                config: cfg,
                serverTime: Date.now()
            });
        }

        if (action === 'adminDeleteExam') {
            const safeId = String(body.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
            if (!safeId) return json({ ok: false, error: 'Thiếu mã đề cần xóa.' }, 400);
            await sql`DELETE FROM exams WHERE id = ${safeId}`;
            clearExamCache(safeId);
            const cfg = (body.config && typeof body.config === 'object') ? body.config : (await getPortalConfig());
            if (cfg && Array.isArray(cfg.exams)) {
                cfg.exams = cfg.exams.filter(e => e && e.id !== safeId);
                await setKvValue('portalConfig', JSON.stringify(cfg));
                waitUntil(mirrorToGoogleSheets({ action: 'adminSaveConfig', adminPass, config: cfg }));
            }
            return json({ ok: true, id: safeId, config: cfg, serverTime: Date.now() });
        }

        if (action === 'adminSaveConfig') {
            const cfg = body.config || {};
            await setKvValue('portalConfig', JSON.stringify(cfg));
            waitUntil(mirrorToGoogleSheets({ action: 'adminSaveConfig', adminPass, config: cfg }));
            return json({ ok: true, serverTime: Date.now() });
        }

        if (action === 'adminSaveStudents') {
            const list = Array.isArray(body.students) ? body.students : [];
            const usernames = list.map(s => String(s.username || '').trim()).filter(Boolean);
            for (const s of list) {
                const u = String(s.username || '').trim();
                if (!u) continue;
                await sql`
                    INSERT INTO students (username, name, class_name, active, bound_device_id, bound_device_info, bound_at)
                    VALUES (
                        ${u},
                        ${String(s.name || '').trim()},
                        ${String(s.className || '').trim()},
                        ${s.active !== false},
                        ${String(s.boundDeviceId || '').trim()},
                        ${String(s.boundDeviceInfo || '').trim()},
                        ${String(s.boundAt || '').trim()}
                    )
                    ON CONFLICT (username) DO UPDATE SET
                        name = EXCLUDED.name,
                        class_name = EXCLUDED.class_name,
                        active = EXCLUDED.active,
                        bound_device_id = EXCLUDED.bound_device_id,
                        bound_device_info = EXCLUDED.bound_device_info,
                        bound_at = EXCLUDED.bound_at
                `;
            }
            if (usernames.length === 0) {
                await sql`DELETE FROM students`;
            } else {
                const existing = await sql`SELECT username FROM students`;
                const keepSet = new Set(usernames);
                for (const row of existing) {
                    if (!keepSet.has(row.username)) {
                        await sql`DELETE FROM students WHERE username = ${row.username}`;
                    }
                }
            }
            waitUntil(mirrorToGoogleSheets({ action: 'adminSaveStudents', adminPass, students: list }));
            return json({ ok: true, count: usernames.length, serverTime: Date.now() });
        }

        if (action === 'adminDeleteSubmission') {
            const targetId = String(body.id || '');
            if (targetId) await sql`DELETE FROM submissions WHERE id = ${targetId}`;
            waitUntil(mirrorToGoogleSheets({ action: 'adminDeleteSubmission', adminPass, id: targetId }));
            return json({ ok: true });
        }

        if (action === 'adminClearSubmissions') {
            await sql`DELETE FROM submissions`;
            waitUntil(mirrorToGoogleSheets({ action: 'adminClearSubmissions', adminPass }));
            return json({ ok: true });
        }

        if (action === 'adminChangePass') {
            const nextPass = String(body.newPass || '').trim();
            if (nextPass.length < 4) return json({ ok: false, error: 'Mật khẩu mới cần ít nhất 4 ký tự.' });
            await setKvValue('adminPass', nextPass);
            waitUntil(mirrorToGoogleSheets({ action: 'adminChangePass', adminPass, newPass: nextPass }));
            return json({ ok: true });
        }

        /* Đồng bộ 1 lần toàn bộ dữ liệu đang có trên Google Sheets sang Neon Postgres */
        if (action === 'adminImportFromSheets') {
            const sheetUrl = String(body.sheetUrl || '').trim();
            const sheetPass = String(body.sheetPass || adminPass);
            if (!sheetUrl || !sheetUrl.startsWith('https://script.google.com/')) {
                return json({ ok: false, error: 'Link Google Apps Script không hợp lệ.' }, 400);
            }
            const resp = await fetch(sheetUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ action: 'adminVerify', adminPass: sheetPass })
            });
            const data = await resp.json();
            if (!data || !data.ok) {
                return json({ ok: false, error: 'Google Sheets trả lỗi: ' + ((data && data.error) || 'không rõ') }, 400);
            }

            if (data.config) {
                await setKvValue('portalConfig', JSON.stringify(data.config));
            }
            await setKvValue('sheetsMirrorUrl', sheetUrl);

            let importedStudents = 0;
            if (Array.isArray(data.students) && data.students.length > 0) {
                for (const s of data.students) {
                    const u = String(s.username || '').trim();
                    if (!u) continue;
                    await sql`
                        INSERT INTO students (username, name, class_name, active, bound_device_id, bound_device_info, bound_at)
                        VALUES (
                            ${u},
                            ${String(s.name || '').trim()},
                            ${String(s.className || '').trim()},
                            ${s.active !== false},
                            ${String(s.boundDeviceId || '').trim()},
                            ${String(s.boundDeviceInfo || '').trim()},
                            ${String(s.boundAt || '').trim()}
                        )
                        ON CONFLICT (username) DO UPDATE SET
                            name = EXCLUDED.name,
                            class_name = EXCLUDED.class_name,
                            active = EXCLUDED.active,
                            bound_device_id = CASE WHEN students.bound_device_id = '' THEN EXCLUDED.bound_device_id ELSE students.bound_device_id END,
                            bound_device_info = CASE WHEN students.bound_device_id = '' THEN EXCLUDED.bound_device_info ELSE students.bound_device_info END,
                            bound_at = CASE WHEN students.bound_device_id = '' THEN EXCLUDED.bound_at ELSE students.bound_at END
                    `;
                    importedStudents++;
                }
            }

            let importedSubs = 0;
            if (Array.isArray(data.submissions)) {
                for (const sub of data.submissions) {
                    if (!sub || !sub.id) continue;
                    const ps = sub.partScores || {};
                    const pr = sub.proctor || {};
                    await sql`
                        INSERT INTO submissions (
                            id, submitted_at_ms, username, student_name, student_class,
                            exam_id, exam_title, score, p1, p2, p3, p4,
                            correct_count, partial_count, wrong_count, duration_sec, tf_mode,
                            device_id, tab_leaves, leave_sec, proctor_status, auto_reason,
                            proctor_logs, details, graded_on_server
                        ) VALUES (
                            ${String(sub.id)}, ${Number(sub.submittedAt) || Date.now()},
                            ${String(sub.studentUsername || '')}, ${String(sub.studentName || '')}, ${String(sub.studentClass || '')},
                            ${String(sub.examId || '')}, ${String(sub.examTitle || '')}, ${Number(sub.score) || 0},
                            ${Number(ps.p1) || 0}, ${Number(ps.p2) || 0}, ${Number(ps.p3) || 0}, ${Number(ps.p4) || 0},
                            ${Number(sub.correctCount) || 0}, ${Number(sub.partialCount) || 0}, ${Number(sub.wrongCount) || 0},
                            ${Number(sub.durationSec) || 0}, ${String(sub.tfMode || 'moet')}, ${String(sub.deviceId || '')},
                            ${Number(pr.leaves) || 0}, ${Number(pr.totalLeaveSec) || 0},
                            ${String(pr.status || 'clean')}, ${String(pr.autoReason || '')},
                            ${JSON.stringify(Array.isArray(pr.logs) ? pr.logs : [])}::jsonb,
                            ${JSON.stringify(Array.isArray(sub.details) ? sub.details : [])}::jsonb,
                            FALSE
                        )
                        ON CONFLICT (id) DO NOTHING
                    `;
                    importedSubs++;
                }
            }
            return json({
                ok: true,
                importedConfig: !!data.config,
                importedStudents,
                importedSubmissions: importedSubs
            });
        }

        return json({ ok: false, error: 'Không rõ hành động: ' + action }, 400);
    } catch (err) {
        console.error('[api/portal POST] error:', err);
        return json({ ok: false, error: 'Lỗi máy chủ: ' + String(err?.message || err) }, 500);
    }
}
