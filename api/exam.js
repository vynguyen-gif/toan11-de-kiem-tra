import { metric } from '@vercel/functions';
import {
    PORTAL_SUBJECT,
    ensureSchema,
    getSql,
    getAdminPass,
    getPortalConfig,
    getEffectiveGradeConfig,
    normalizeLoginUsername
} from './_lib/db.js';
import { loadPrivateExamAsync, stripAnswersForStudent, buildSolutionsPack } from './_lib/grader.js';

function json(data, status = 200) {
    return Response.json(data, {
        status,
        headers: { 'Cache-Control': 'no-store, max-age=0' }
    });
}

export async function GET(request) {
    const startedAt = performance.now();
    try {
        await ensureSchema();
        const url = new URL(request.url);
        const examId = (url.searchParams.get('id') || '').trim();
        const includeSolutions = url.searchParams.get('includeSolutions') === '1';
        const rawUser = (url.searchParams.get('username') || '').trim();
        const devId = (url.searchParams.get('deviceId') || '').trim();
        const adminPassHeader = (request.headers.get('x-admin-pass') || '').trim();

        const exam = await loadPrivateExamAsync(examId);
        if (!exam) {
            metric('portal.exam_delivered', 1, { subject: PORTAL_SUBJECT, outcome: 'not_found' });
            return json({ ok: false, error: 'Không tìm thấy đề thi: ' + examId }, 404);
        }

        const realAdminPass = await getAdminPass();
        const isTeacher = !!(adminPassHeader && adminPassHeader === realAdminPass);

        if (isTeacher) {
            metric('portal.exam_delivered', 1, { subject: PORTAL_SUBJECT, mode: 'teacher', outcome: 'success' });
            metric('portal.exam_latency_ms', performance.now() - startedAt, { subject: PORTAL_SUBJECT });
            return json({ ok: true, mode: 'teacher', exam, serverTime: Date.now() });
        }

        const portalCfg = await getPortalConfig();
        const eff = getEffectiveGradeConfig(portalCfg, examId, exam.grade);

        if (includeSolutions) {
            const hideAns = !!eff.proctoring.hideAnswersAfterSubmit;
            if (hideAns) {
                metric('portal.exam_delivered', 1, { subject: PORTAL_SUBJECT, mode: 'solutions_blocked', outcome: 'blocked' });
                return json({ ok: true, mode: 'hidden', hideAnswers: true, serverTime: Date.now() });
            }
            // Chỉ trả lời giải khi học sinh đã thực sự nộp bài đề này (hoặc không bắt buộc login)
            let allowed = !rawUser && portalCfg && portalCfg.requireStudentLogin === false;
            if (rawUser) {
                const sql = getSql();
                const normU = normalizeLoginUsername(rawUser);
                const subs = await sql`
                    SELECT id FROM submissions
                    WHERE (LOWER(username) = LOWER(${rawUser}) OR LOWER(username) = ${normU})
                      AND exam_id = ${examId}
                    LIMIT 1
                `;
                if (subs.length > 0) allowed = true;
            }
            if (!allowed) {
                return json({ ok: false, error: 'Em cần nộp bài trước khi xem đáp án & lời giải chi tiết.' }, 403);
            }
            metric('portal.exam_delivered', 1, { subject: PORTAL_SUBJECT, mode: 'solutions_published', outcome: 'success' });
            return json({
                ok: true,
                mode: 'published',
                hideAnswers: false,
                solutionsPack: buildSolutionsPack(exam),
                serverTime: Date.now()
            });
        }

        // Mặc định: giao đề BẢO MẬT ĐÃ TƯỚC TOÀN BỘ ĐÁP ÁN & LỜI GIẢI
        const safeExam = stripAnswersForStudent(exam, {
            allowHints: !!eff.allowHintsAndCheck,
            includeSolutions: false
        });
        metric('portal.exam_delivered', 1, { subject: PORTAL_SUBJECT, mode: 'student', grade: eff.grade, outcome: 'success' });
        metric('portal.exam_latency_ms', performance.now() - startedAt, { subject: PORTAL_SUBJECT });
        return json({
            ok: true,
            mode: 'student',
            exam: safeExam,
            allowHintsAndCheck: !!eff.allowHintsAndCheck,
            hideAnswersAfterSubmit: !!eff.proctoring.hideAnswersAfterSubmit,
            serverTime: Date.now()
        });
    } catch (err) {
        console.error('[api/exam] error:', err);
        metric('portal.exam_delivered', 1, { subject: PORTAL_SUBJECT, outcome: 'error' });
        return json({ ok: false, error: 'Lỗi máy chủ khi tải đề thi.' }, 500);
    }
}
