import { neon } from '@neondatabase/serverless';

export const PORTAL_SUBJECT = "toan";
export const SERVICE_NAME = "toan-comong-vercel-v4-postgres";
export const DEFAULT_SHEETS_MIRROR_URL = "https://script.google.com/macros/s/AKfycbzKkSInHShRqv-6F1Nb-K0nNmA5dmITEAKT5sep6BPweWcH6xAoUJ4-4uPm_RwF3tXt/exec";
const DEFAULT_ADMIN_PASS = 'admin123';
const DEFAULT_STUDENTS = [
  {
    "username": "hs10_01",
    "name": "Lê Hoàng Nam",
    "className": "10A1"
  },
  {
    "username": "hs01",
    "name": "Nguyễn Minh Anh",
    "className": "11A1"
  },
  {
    "username": "hs12_01",
    "name": "Phạm Thảo Vy",
    "className": "12A1"
  }
];

let _sql = null;
let _schemaReady = false;
let _schemaPromise = null;

export function getSql() {
    if (!_sql) {
        const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
        if (!url) throw new Error('DATABASE_URL chưa được cấu hình trên máy chủ.');
        _sql = neon(url);
    }
    return _sql;
}

export async function ensureSchema() {
    if (_schemaReady) return;
    if (_schemaPromise) return _schemaPromise;
    _schemaPromise = (async () => {
        const sql = getSql();
        await sql`
            CREATE TABLE IF NOT EXISTS portal_kv (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL DEFAULT '',
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS students (
                username TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                class_name TEXT NOT NULL DEFAULT '',
                active BOOLEAN NOT NULL DEFAULT TRUE,
                bound_device_id TEXT NOT NULL DEFAULT '',
                bound_device_info TEXT NOT NULL DEFAULT '',
                bound_at TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;
        await sql`
            CREATE TABLE IF NOT EXISTS submissions (
                id TEXT PRIMARY KEY,
                submitted_at_ms BIGINT NOT NULL,
                username TEXT NOT NULL,
                student_name TEXT NOT NULL DEFAULT '',
                student_class TEXT NOT NULL DEFAULT '',
                exam_id TEXT NOT NULL,
                exam_title TEXT NOT NULL DEFAULT '',
                score DOUBLE PRECISION NOT NULL DEFAULT 0,
                p1 DOUBLE PRECISION NOT NULL DEFAULT 0,
                p2 DOUBLE PRECISION NOT NULL DEFAULT 0,
                p3 DOUBLE PRECISION NOT NULL DEFAULT 0,
                p4 DOUBLE PRECISION NOT NULL DEFAULT 0,
                correct_count INT NOT NULL DEFAULT 0,
                partial_count INT NOT NULL DEFAULT 0,
                wrong_count INT NOT NULL DEFAULT 0,
                duration_sec INT NOT NULL DEFAULT 0,
                tf_mode TEXT NOT NULL DEFAULT 'moet',
                device_id TEXT NOT NULL DEFAULT '',
                tab_leaves INT NOT NULL DEFAULT 0,
                leave_sec INT NOT NULL DEFAULT 0,
                proctor_status TEXT NOT NULL DEFAULT 'clean',
                auto_reason TEXT NOT NULL DEFAULT '',
                proctor_logs JSONB NOT NULL DEFAULT '[]'::jsonb,
                details JSONB NOT NULL DEFAULT '[]'::jsonb,
                graded_on_server BOOLEAN NOT NULL DEFAULT TRUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;
        await sql`CREATE INDEX IF NOT EXISTS idx_submissions_user_exam ON submissions (LOWER(username), exam_id)`;
        await sql`CREATE INDEX IF NOT EXISTS idx_submissions_time ON submissions (submitted_at_ms DESC)`;
        await sql`
            CREATE TABLE IF NOT EXISTS live_sessions (
                session_key TEXT PRIMARY KEY,
                username TEXT NOT NULL,
                student_name TEXT NOT NULL DEFAULT '',
                student_class TEXT NOT NULL DEFAULT '',
                grade TEXT NOT NULL DEFAULT '11',
                exam_id TEXT NOT NULL,
                exam_title TEXT NOT NULL DEFAULT '',
                device_id TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'active',
                current_q_idx INT NOT NULL DEFAULT 0,
                current_q_label TEXT NOT NULL DEFAULT '',
                answered_count INT NOT NULL DEFAULT 0,
                total_questions INT NOT NULL DEFAULT 22,
                remaining_sec INT NOT NULL DEFAULT 0,
                tab_leaves INT NOT NULL DEFAULT 0,
                leave_sec INT NOT NULL DEFAULT 0,
                last_violation TEXT NOT NULL DEFAULT '',
                last_violation_at BIGINT NOT NULL DEFAULT 0,
                blur_active BOOLEAN NOT NULL DEFAULT FALSE,
                started_at_ms BIGINT NOT NULL DEFAULT 0,
                last_seen_ms BIGINT NOT NULL DEFAULT 0,
                submitted_score DOUBLE PRECISION
            )
        `;
        await sql`CREATE INDEX IF NOT EXISTS idx_live_last_seen ON live_sessions (last_seen_ms DESC)`;
        await sql`ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS command_id TEXT NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS command_type TEXT NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS command_msg TEXT NOT NULL DEFAULT ''`;
        await sql`ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS command_at BIGINT NOT NULL DEFAULT 0`;
        await sql`ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS command_ack_id TEXT NOT NULL DEFAULT ''`;
        await sql`
            CREATE TABLE IF NOT EXISTS exams (
                id TEXT PRIMARY KEY,
                grade TEXT NOT NULL DEFAULT '11',
                code TEXT NOT NULL DEFAULT 'ĐỀ MỚI',
                title TEXT NOT NULL,
                duration_min INT NOT NULL DEFAULT 50,
                exam_json JSONB NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `;

        await sql`
            INSERT INTO portal_kv (key, value)
            VALUES ('adminPass', ${DEFAULT_ADMIN_PASS})
            ON CONFLICT (key) DO NOTHING
        `;

        const cntRows = await sql`SELECT COUNT(*)::int AS cnt FROM students`;
        const migratedRows = await sql`SELECT value FROM portal_kv WHERE key = 'seeded_defaults'`;
        if ((cntRows[0]?.cnt || 0) === 0 && migratedRows.length === 0) {
            for (const s of DEFAULT_STUDENTS) {
                await sql`
                    INSERT INTO students (username, name, class_name, active)
                    VALUES (${s.username}, ${s.name}, ${s.className}, TRUE)
                    ON CONFLICT (username) DO NOTHING
                `;
            }
            await sql`
                INSERT INTO portal_kv (key, value)
                VALUES ('seeded_defaults', '1')
                ON CONFLICT (key) DO NOTHING
            `;
        }
        _schemaReady = true;
    })().catch((err) => {
        _schemaPromise = null;
        throw err;
    });
    return _schemaPromise;
}

export function normalizeLoginUsername(raw) {
    return String(raw || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/\blop\s+(?=(?:10|11|12)(?:\b|[a-z0-9]))/g, '')
        .replace(/[^a-z0-9_]/g, '');
}

export function inferExamGrade(examId, portalCfg, metaGrade) {
    if (metaGrade === '10' || metaGrade === '11' || metaGrade === '12') return metaGrade;
    const lower = String(examId || '').toLowerCase();
    if (/^(?:hoa|k)?10/.test(lower)) return '10';
    if (/^(?:hoa|k)?12/.test(lower)) return '12';
    if (portalCfg && Array.isArray(portalCfg.exams)) {
        const ex = portalCfg.exams.find(e => e && String(e.id) === String(examId));
        if (ex && (ex.grade === '10' || ex.grade === '11' || ex.grade === '12')) return ex.grade;
    }
    return '11';
}

export function getEffectiveGradeConfig(portalCfg, examId, metaGrade) {
    const grade = inferExamGrade(examId, portalCfg, metaGrade);
    const defaultProctor = {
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
    if (!portalCfg || typeof portalCfg !== 'object') {
        return {
            grade,
            allowHintsAndCheck: false,
            examMode: 'exam',
            proctoring: defaultProctor
        };
    }
    const gCfg = portalCfg.gradeConfigs && portalCfg.gradeConfigs[grade];
    const src = gCfg || portalCfg;
    const allowHintsAndCheck = typeof src.allowHintsAndCheck === 'boolean'
        ? src.allowHintsAndCheck
        : (src.examMode === 'practice');
    const proctoring = Object.assign(
        {},
        defaultProctor,
        portalCfg.proctoring || {},
        (gCfg && gCfg.proctoring) || {}
    );
    return {
        grade,
        allowHintsAndCheck,
        examMode: allowHintsAndCheck ? 'practice' : 'exam',
        proctoring
    };
}

export async function getKvValue(key) {
    await ensureSchema();
    const sql = getSql();
    const rows = await sql`SELECT value FROM portal_kv WHERE key = ${key}`;
    return rows.length ? rows[0].value : null;
}

export async function setKvValue(key, value) {
    await ensureSchema();
    const sql = getSql();
    await sql`
        INSERT INTO portal_kv (key, value, updated_at)
        VALUES (${key}, ${String(value ?? '')}, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
    `;
}

export async function getAdminPass() {
    const p = await getKvValue('adminPass');
    return (p && p.trim()) ? p.trim() : DEFAULT_ADMIN_PASS;
}

export async function getPortalConfig() {
    const raw = await getKvValue('portalConfig');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
}

export async function getSheetsMirrorUrl() {
    const saved = await getKvValue('sheetsMirrorUrl');
    if (saved !== null && saved.trim() !== '') return saved.trim();
    return process.env.SHEETS_MIRROR_URL || DEFAULT_SHEETS_MIRROR_URL || '';
}

export function formatVNDateTime(ms) {
    const d = new Date(Number(ms) || Date.now());
    try {
        return new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
        }).format(d);
    } catch {
        return d.toISOString();
    }
}

export function mapStudentRow(r) {
    return {
        username: r.username,
        name: r.name,
        className: r.class_name || '',
        active: r.active !== false,
        boundDeviceId: r.bound_device_id || '',
        boundDeviceInfo: r.bound_device_info || '',
        boundAt: r.bound_at || ''
    };
}

export function mapSubmissionRow(r) {
    return {
        id: r.id,
        submittedAt: Number(r.submitted_at_ms) || 0,
        studentUsername: r.username,
        studentName: r.student_name || '',
        studentClass: r.student_class || '',
        examId: r.exam_id,
        examTitle: r.exam_title || '',
        score: Number(r.score) || 0,
        partScores: {
            p1: Number(r.p1) || 0,
            p2: Number(r.p2) || 0,
            p3: Number(r.p3) || 0,
            p4: Number(r.p4) || 0
        },
        correctCount: Number(r.correct_count) || 0,
        partialCount: Number(r.partial_count) || 0,
        wrongCount: Number(r.wrong_count) || 0,
        durationSec: Number(r.duration_sec) || 0,
        tfMode: r.tf_mode || 'moet',
        deviceId: r.device_id || '',
        gradedOnServer: r.graded_on_server !== false,
        proctor: {
            leaves: Number(r.tab_leaves) || 0,
            totalLeaveSec: Number(r.leave_sec) || 0,
            status: r.proctor_status || 'clean',
            autoReason: r.auto_reason || '',
            logs: Array.isArray(r.proctor_logs) ? r.proctor_logs : []
        },
        details: Array.isArray(r.details) ? r.details : []
    };
}

export async function mirrorToGoogleSheets(payload) {
    try {
        const url = await getSheetsMirrorUrl();
        if (!url || !url.startsWith('https://script.google.com/')) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        try {
            await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload),
                signal: controller.signal
            });
        } finally {
            clearTimeout(timer);
        }
    } catch (err) {
        console.error('[sheets-mirror] background sync failed:', err?.message || err);
    }
}
