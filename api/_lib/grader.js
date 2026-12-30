import fs from 'node:fs';
import path from 'node:path';
import { getSql, ensureSchema } from './db.js';

const EXAMS_DIR = path.join(process.cwd(), 'api', '_exams');
const _examCache = new Map();

export function clearExamCache(examId) {
    if (examId) _examCache.delete(String(examId).trim());
    else _examCache.clear();
}

export function loadPrivateExamFromFile(examId) {
    const safeId = String(examId || '').trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(safeId)) return null;
    if (_examCache.has(safeId)) return _examCache.get(safeId);
    const fullPath = path.join(EXAMS_DIR, safeId + '.json');
    if (!fs.existsSync(fullPath)) return null;
    const raw = fs.readFileSync(fullPath, 'utf8');
    const parsed = JSON.parse(raw);
    _examCache.set(safeId, parsed);
    return parsed;
}

export function loadPrivateExam(examId) {
    return loadPrivateExamFromFile(examId);
}

export async function loadPrivateExamAsync(examId) {
    const safeId = String(examId || '').trim();
    if (!/^[a-zA-Z0-9_-]+$/.test(safeId)) return null;
    try {
        await ensureSchema();
        const sql = getSql();
        const rows = await sql`SELECT exam_json FROM exams WHERE id = ${safeId} LIMIT 1`;
        if (rows.length > 0 && rows[0].exam_json) {
            return typeof rows[0].exam_json === 'string'
                ? JSON.parse(rows[0].exam_json)
                : rows[0].exam_json;
        }
    } catch (e) {
        // Fallback sang file tĩnh khi chạy unit test offline không có DATABASE_URL
    }
    return loadPrivateExamFromFile(safeId);
}

export function parseNumericAnswer(raw) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw).trim().replace(/\u2212/g, '-');
    if (!s) return null;
    s = s.replace(/\s+/g, '');

    if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) {
        s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) {
        s = s.replace(/\./g, '');
    } else if (/^[+-]?\d*,\d+$/.test(s)) {
        s = s.replace(',', '.');
    }

    if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s)) return null;
    const num = Number(s);
    return Number.isFinite(num) ? num : null;
}

export function calcTfPoints(correctCount, maxPoints, tfMode) {
    if (tfMode === 'linear') return Number(((correctCount / 4) * maxPoints).toFixed(4));
    const table = [0, 0.1, 0.25, 0.5, 1.0];
    return Number(((table[correctCount] || 0) * maxPoints).toFixed(4));
}

function cleanHtmlText(html) {
    return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function evaluateCanonicalQuestion(q, ans, tfMode) {
    if (q.type === 'mcq') {
        const isCorrect = typeof ans === 'number' && ans === q.correct;
        return {
            earned: isCorrect ? Number(q.points) : 0,
            maxPoints: Number(q.points),
            status: isCorrect ? 'correct' : 'wrong',
            correctCount: isCorrect ? 1 : 0
        };
    }
    if (q.type === 'tf') {
        const tfAns = (ans && typeof ans === 'object') ? ans : {};
        let correctCount = 0;
        (q.statements || []).forEach(st => {
            if (tfAns[st.id] === st.correct) correctCount++;
        });
        const earned = calcTfPoints(correctCount, Number(q.points), tfMode);
        const total = (q.statements || []).length || 4;
        const status = correctCount === total ? 'correct' : (correctCount > 0 ? 'partial' : 'wrong');
        return { earned, maxPoints: Number(q.points), status, correctCount };
    }
    if (q.type === 'short') {
        const rawUser = (ans === null || ans === undefined) ? '' : String(ans).trim();
        const isEmpty = rawUser === '';
        const userNum = parseNumericAnswer(rawUser);
        const candidates = [
            q.correct,
            ...(Array.isArray(q.accepted) ? q.accepted : []),
            ...(Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [])
        ].filter(v => v !== null && v !== undefined && String(v).trim() !== '');
        const tol = (typeof q.tolerance === 'number' && q.tolerance > 0) ? q.tolerance : 1e-9;
        let isCorrect = false;
        if (userNum !== null && typeof q.numeric === 'number' && Number.isFinite(q.numeric)) {
            if (Math.abs(userNum - q.numeric) <= tol) isCorrect = true;
        }
        if (!isCorrect) {
            for (const cand of candidates) {
                const expNum = parseNumericAnswer(cand);
                if (userNum !== null && expNum !== null) {
                    if (Math.abs(userNum - expNum) <= tol) { isCorrect = true; break; }
                } else if (!isEmpty && rawUser.toLowerCase() === String(cand).trim().toLowerCase()) {
                    isCorrect = true;
                    break;
                }
            }
        }
        return {
            earned: isCorrect ? Number(q.points) : 0,
            maxPoints: Number(q.points),
            status: isCorrect ? 'correct' : 'wrong',
            isEmpty
        };
    }
    return { earned: 0, maxPoints: Number(q.points) || 0, status: 'wrong' };
}

export function stripAnswersForStudent(exam, { allowHints = false, includeSolutions = false } = {}) {
    const clone = JSON.parse(JSON.stringify(exam));
    clone._secured = !includeSolutions;
    clone.parts = (clone.parts || []).map(part => ({
        ...part,
        questions: (part.questions || []).map(q => {
            const out = { ...q };
            if (!includeSolutions) {
                delete out.correct;
                delete out.accepted;
                delete out.acceptedAnswers;
                delete out.numeric;
                delete out.tolerance;
                delete out.solution;
                if (!allowHints) delete out.theory;
                if (out.type === 'tf' && Array.isArray(out.statements)) {
                    out.statements = out.statements.map(st => ({ id: st.id, text: st.text }));
                }
            }
            return out;
        })
    }));
    return clone;
}

export function buildSolutionsPack(exam) {
    const pack = {};
    (exam.parts || []).forEach(part => {
        (part.questions || []).forEach(q => {
            const entry = {
                type: q.type,
                solution: q.solution || '',
                theory: q.theory || ''
            };
            if (q.type === 'mcq') {
                entry.correct = q.correct;
            } else if (q.type === 'tf') {
                entry.statements = {};
                (q.statements || []).forEach(st => { entry.statements[st.id] = st.correct; });
            } else if (q.type === 'short') {
                entry.correct = q.correct;
                const acc = Array.isArray(q.accepted) ? q.accepted : (Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [q.correct]);
                entry.accepted = acc;
                entry.acceptedAnswers = acc;
            }
            pack[q.id] = entry;
        });
    });
    return pack;
}

export function gradeSingleQuestion(exam, qid, ans, tfMode = 'moet') {
    for (const part of (exam.parts || [])) {
        for (const q of (part.questions || [])) {
            if (q.id === qid) {
                const res = evaluateCanonicalQuestion(q, ans, tfMode);
                const keyInfo = {
                    type: q.type,
                    solution: q.solution || '',
                    theory: q.theory || ''
                };
                if (q.type === 'mcq') keyInfo.correct = q.correct;
                else if (q.type === 'tf') {
                    keyInfo.statements = {};
                    (q.statements || []).forEach(st => { keyInfo.statements[st.id] = st.correct; });
                } else if (q.type === 'short') {
                    keyInfo.correct = q.correct;
                }
                return { result: res, keyInfo };
            }
        }
    }
    return null;
}

export function gradeExamSubmission(exam, answers = {}, tfMode = 'moet') {
    const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const checked = {};
    const partScores = { p1: 0, p2: 0, p3: 0, p4: 0 };
    const details = [];
    let totalScore = 0;
    let correctCount = 0;
    let partialCount = 0;
    let wrongCount = 0;

    (exam.parts || []).forEach((part, pIdx) => {
        let pEarned = 0;
        (part.questions || []).forEach((q, qIdx) => {
            const ans = answers ? answers[q.id] : undefined;
            const res = evaluateCanonicalQuestion(q, ans, tfMode);
            checked[q.id] = res;
            pEarned += res.earned;
            totalScore += res.earned;
            if (res.status === 'correct') correctCount++;
            else if (res.status === 'partial') partialCount++;
            else wrongCount++;

            let ansText = '(Bỏ trống)';
            let correctText = '';
            if (q.type === 'mcq') {
                if (typeof ans === 'number' && q.options && q.options[ans] !== undefined) {
                    ansText = `${optionLetters[ans]}) ${cleanHtmlText(q.options[ans])}`;
                }
                if (q.options && q.options[q.correct] !== undefined) {
                    correctText = `${optionLetters[q.correct]}) ${cleanHtmlText(q.options[q.correct])}`;
                }
            } else if (q.type === 'tf') {
                const tfAns = (ans && typeof ans === 'object') ? ans : {};
                ansText = (q.statements || []).map(st => {
                    const v = tfAns[st.id];
                    return `${st.id}:${v === 'T' ? 'Đ' : (v === 'F' ? 'S' : '—')}`;
                }).join(' • ');
                correctText = (q.statements || []).map(st => `${st.id}:${st.correct === 'T' ? 'Đ' : 'S'}`).join(' • ');
            } else if (q.type === 'short') {
                const val = ans !== undefined && ans !== null ? String(ans).trim() : '';
                ansText = val || '(Bỏ trống)';
                correctText = String(q.correct || '');
            }

            details.push({
                qid: q.id,
                part: part.partKey,
                label: `P${pIdx + 1} - Câu ${qIdx + 1}`,
                type: q.type,
                status: res.status,
                earned: Math.round(res.earned * 100) / 100,
                max: Math.round(res.maxPoints * 100) / 100,
                ans: ansText,
                correctAns: correctText
            });
        });
        partScores[part.partKey] = Math.round(pEarned * 100) / 100;
    });

    return {
        score: Math.round(totalScore * 100) / 100,
        partScores,
        correctCount,
        partialCount,
        wrongCount,
        checked,
        details
    };
}
