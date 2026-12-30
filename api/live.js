import { metric } from '@vercel/functions';
import {
    PORTAL_SUBJECT,
    ensureSchema,
    getSql,
    getAdminPass,
    normalizeLoginUsername
} from './_lib/db.js';

function json(data, status = 200) {
    return Response.json(data, {
        status,
        headers: { 'Cache-Control': 'no-store, max-age=0' }
    });
}

/* POST /api/live — Nhịp tim giám sát trực tiếp từ máy học sinh */
export async function POST(request) {
    try {
        await ensureSchema();
        const sql = getSql();
        const body = await request.json().catch(() => ({}));
        const rawU = String(body.username || '').trim();
        const examId = String(body.examId || '').trim();
        if (!rawU || !examId) {
            return json({ ok: false, error: 'Missing username or examId' }, 400);
        }

        const normU = normalizeLoginUsername(rawU);
        const sessionKey = `${normU}__${examId}`;
        const now = Date.now();
        const status = body.status === 'submitted' ? 'submitted' : 'active';
        const blurActive = !!body.blurActive && status !== 'submitted';
        const tabLeaves = Math.max(0, Number(body.tabLeaves) || 0);
        const leaveSec = Math.max(0, Number(body.leaveSec) || 0);
        const lastViolation = String(body.lastViolation || '').slice(0, 180);
        const lastViolationAt = lastViolation ? (Number(body.lastViolationAt) || now) : 0;
        const submittedScore = body.submittedScore != null ? Number(body.submittedScore) : null;

        await sql`
            INSERT INTO live_sessions (
                session_key, username, student_name, student_class, grade,
                exam_id, exam_title, device_id, status,
                current_q_idx, current_q_label, answered_count, total_questions,
                remaining_sec, tab_leaves, leave_sec, last_violation, last_violation_at,
                blur_active, started_at_ms, last_seen_ms, submitted_score
            ) VALUES (
                ${sessionKey}, ${rawU}, ${String(body.studentName || rawU).slice(0, 100)},
                ${String(body.studentClass || '').slice(0, 30)}, ${String(body.grade || '11').slice(0, 4)},
                ${examId}, ${String(body.examTitle || examId).slice(0, 120)},
                ${String(body.deviceId || '').slice(0, 40)}, ${status},
                ${Math.max(0, Number(body.currentQIdx) || 0)},
                ${String(body.currentQLabel || '').slice(0, 40)},
                ${Math.max(0, Number(body.answeredCount) || 0)},
                ${Math.max(1, Number(body.totalQuestions) || 22)},
                ${Math.max(0, Number(body.remainingSec) || 0)},
                ${tabLeaves}, ${leaveSec}, ${lastViolation}, ${lastViolationAt},
                ${blurActive}, ${Number(body.startedAtMs) || now}, ${now}, ${submittedScore}
            )
            ON CONFLICT (session_key) DO UPDATE SET
                student_name = EXCLUDED.student_name,
                student_class = EXCLUDED.student_class,
                grade = EXCLUDED.grade,
                exam_title = EXCLUDED.exam_title,
                device_id = EXCLUDED.device_id,
                status = CASE WHEN live_sessions.status = 'submitted' AND EXCLUDED.status <> 'submitted' AND EXCLUDED.started_at_ms = live_sessions.started_at_ms THEN 'submitted' ELSE EXCLUDED.status END,
                current_q_idx = EXCLUDED.current_q_idx,
                current_q_label = EXCLUDED.current_q_label,
                answered_count = EXCLUDED.answered_count,
                total_questions = EXCLUDED.total_questions,
                remaining_sec = EXCLUDED.remaining_sec,
                tab_leaves = GREATEST(live_sessions.tab_leaves, EXCLUDED.tab_leaves),
                leave_sec = GREATEST(live_sessions.leave_sec, EXCLUDED.leave_sec),
                last_violation = CASE WHEN EXCLUDED.last_violation <> '' THEN EXCLUDED.last_violation ELSE live_sessions.last_violation END,
                last_violation_at = CASE WHEN EXCLUDED.last_violation <> '' THEN EXCLUDED.last_violation_at ELSE live_sessions.last_violation_at END,
                blur_active = EXCLUDED.blur_active,
                last_seen_ms = EXCLUDED.last_seen_ms,
                submitted_score = COALESCE(EXCLUDED.submitted_score, live_sessions.submitted_score)
        `;

        if (blurActive || lastViolation) {
            metric('portal.live_heartbeat', 1, { subject: PORTAL_SUBJECT, status: 'violation' });
        }
        return json({ ok: true, serverTime: now });
    } catch (err) {
        console.error('[api/live POST] error:', err);
        return json({ ok: false, error: 'Live heartbeat failed' }, 500);
    }
}

/* GET /api/live — Bảng theo dõi phòng thi trực tiếp cho giáo viên */
export async function GET(request) {
    try {
        await ensureSchema();
        const adminPassHeader = (request.headers.get('x-admin-pass') || '').trim();
        const realPass = await getAdminPass();
        if (!adminPassHeader || adminPassHeader !== realPass) {
            return json({ ok: false, error: 'Sai mật khẩu quản trị!' }, 401);
        }

        const url = new URL(request.url);
        const gradeFilter = (url.searchParams.get('grade') || 'all').trim();
        const examFilter = (url.searchParams.get('examId') || 'all').trim();
        const sql = getSql();
        const cutoff = Date.now() - 4 * 60 * 60 * 1000; // 4 giờ gần nhất

        const rows = await sql`
            SELECT * FROM live_sessions
            WHERE last_seen_ms >= ${cutoff}
            ORDER BY blur_active DESC, (status = 'active') DESC, tab_leaves DESC, last_seen_ms DESC
            LIMIT 300
        `;

        const now = Date.now();
        const sessions = rows
            .filter(r => (gradeFilter === 'all' || r.grade === gradeFilter) && (examFilter === 'all' || r.exam_id === examFilter))
            .map(r => {
                const ageSec = Math.max(0, Math.round((now - Number(r.last_seen_ms)) / 1000));
                let liveState = 'active';
                if (r.status === 'submitted') liveState = 'submitted';
                else if (ageSec > 28) liveState = 'offline';
                else if (r.blur_active) liveState = 'alert';
                return {
                    sessionKey: r.session_key,
                    username: r.username,
                    studentName: r.student_name,
                    studentClass: r.student_class,
                    grade: r.grade,
                    examId: r.exam_id,
                    examTitle: r.exam_title,
                    deviceId: r.device_id,
                    status: r.status,
                    liveState,
                    ageSec,
                    currentQIdx: Number(r.current_q_idx) || 0,
                    currentQLabel: r.current_q_label || '',
                    answeredCount: Number(r.answered_count) || 0,
                    totalQuestions: Number(r.total_questions) || 22,
                    remainingSec: Number(r.remaining_sec) || 0,
                    tabLeaves: Number(r.tab_leaves) || 0,
                    leaveSec: Number(r.leave_sec) || 0,
                    lastViolation: r.last_violation || '',
                    lastViolationAt: Number(r.last_violation_at) || 0,
                    blurActive: !!r.blur_active,
                    lastSeenMs: Number(r.last_seen_ms) || 0,
                    submittedScore: r.submitted_score != null ? Number(r.submitted_score) : null
                };
            });

        return json({ ok: true, serverTime: now, sessions });
    } catch (err) {
        console.error('[api/live GET] error:', err);
        return json({ ok: false, error: 'Lỗi tải phòng thi trực tiếp' }, 500);
    }
}

/* DELETE /api/live — Dọn sạch các phiên phòng thi cũ trước ca kiểm tra mới */
export async function DELETE(request) {
    try {
        await ensureSchema();
        const adminPassHeader = (request.headers.get('x-admin-pass') || '').trim();
        const realPass = await getAdminPass();
        if (!adminPassHeader || adminPassHeader !== realPass) {
            return json({ ok: false, error: 'Sai mật khẩu quản trị!' }, 401);
        }
        const sql = getSql();
        const url = new URL(request.url);
        const mode = url.searchParams.get('mode') || 'stale';
        if (mode === 'all') {
            await sql`DELETE FROM live_sessions`;
        } else {
            await sql`DELETE FROM live_sessions WHERE status = 'submitted' OR last_seen_ms < ${Date.now() - 60000}`;
        }
        return json({ ok: true, serverTime: Date.now() });
    } catch (err) {
        console.error('[api/live DELETE] error:', err);
        return json({ ok: false, error: 'Lỗi dọn phiên trực tuyến' }, 500);
    }
}
