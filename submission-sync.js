/**
 * =========================================================================
 * SUBMISSION-SYNC.JS — HÀNG ĐỢI ĐỒNG BỘ BÀI NỘP & CHỐNG NGHẼN ĐỒNG LOẠT
 * (Random Jitter 500–10000ms + Exponential Backoff 3s->6s->12s->24s + Offline Queue)
 * Dùng chung cho index.html, exam.html và các trang đề thi.
 * =========================================================================
 */
(function () {
    "use strict";

    const PENDING_QUEUE_KEY = "toan11_pending_submissions_v1";
    const ONLINE_URL_KEY = "toan11_online_api_url_v1";
    const BACKOFF_MS = [3000, 6000, 12000, 24000, 24000];
    const MAX_SESSION_ATTEMPTS = 5;
    const PERMANENT_ERROR_CODES = new Set(["MAX_ATTEMPTS_EXCEEDED", "INVALID_ACCOUNT", "DEVICE_MISMATCH"]);

    let flushInProgress = false;
    let scheduledRetryTimer = null;
    let sessionAttemptCount = 0;
    const listeners = new Set();

    function getApiUrl() {
        const fromFile = (typeof window.PORTAL_ONLINE_API_URL === "string") ? window.PORTAL_ONLINE_API_URL.trim() : "";
        if (fromFile) return fromFile;
        try {
            return (localStorage.getItem(ONLINE_URL_KEY) || "").trim();
        } catch (e) {
            return "";
        }
    }

    function readQueue() {
        try {
            const raw = localStorage.getItem(PENDING_QUEUE_KEY);
            if (!raw) return [];
            const arr = JSON.parse(raw);
            return Array.isArray(arr) ? arr : [];
        } catch (e) {
            return [];
        }
    }

    function writeQueue(arr) {
        try {
            if (!arr || arr.length === 0) localStorage.removeItem(PENDING_QUEUE_KEY);
            else localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(arr));
        } catch (e) {}
        notifyChange();
    }

    function getPendingCount() {
        return readQueue().length;
    }

    function notifyChange(extraEvent) {
        const info = Object.assign({ pendingCount: getPendingCount(), flushing: flushInProgress }, extraEvent || {});
        listeners.forEach(fn => {
            try { fn(info); } catch (e) {}
        });
        try {
            if (window.self !== window.top && window.parent) {
                window.parent.postMessage({ type: "submissionQueueUpdate", pendingCount: info.pendingCount, flushing: info.flushing }, "*");
            }
        } catch (e) {}
    }

    function onChange(cb) {
        if (typeof cb === "function") listeners.add(cb);
        return () => listeners.delete(cb);
    }

    function enqueueSubmission(payload) {
        if (!payload || !payload.submission || !payload.submission.id) return;
        const queue = readQueue();
        const subId = payload.submission.id;
        if (!queue.some(item => item && item.submission && item.submission.id === subId)) {
            queue.push({
                id: subId,
                enqueuedAt: Date.now(),
                retries: 0,
                action: payload.action || "submitExam",
                username: payload.username,
                deviceId: payload.deviceId,
                submission: payload.submission
            });
            writeQueue(queue);
        }
    }

    async function sendOnePayload(apiUrl, item) {
        const resp = await fetch(apiUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: item.action || "submitExam",
                username: item.username,
                deviceId: item.deviceId,
                submission: item.submission
            })
        });
        if (!resp.ok) {
            throw new Error("HTTP " + resp.status);
        }
        return await resp.json();
    }

    function scheduleNextFlush() {
        if (scheduledRetryTimer) {
            clearTimeout(scheduledRetryTimer);
            scheduledRetryTimer = null;
        }
        if (getPendingCount() === 0) {
            sessionAttemptCount = 0;
            return;
        }
        if (sessionAttemptCount >= MAX_SESSION_ATTEMPTS) return;
        const delay = BACKOFF_MS[Math.min(sessionAttemptCount, BACKOFF_MS.length - 1)];
        sessionAttemptCount++;
        scheduledRetryTimer = setTimeout(() => {
            scheduledRetryTimer = null;
            flushSubmissionQueue({ isRetry: true });
        }, delay);
    }

    async function flushSubmissionQueue(opts) {
        const options = opts || {};
        if (options.manual) sessionAttemptCount = 0;
        if (flushInProgress) return { ok: false, busy: true, remaining: getPendingCount() };

        const apiUrl = getApiUrl();
        const queue = readQueue();
        if (!apiUrl || queue.length === 0) {
            notifyChange();
            return { ok: true, synced: 0, remaining: queue.length };
        }
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            notifyChange({ statusText: "Đang mất mạng — bài nộp đã được lưu an toàn và sẽ tự gửi khi có mạng." });
            return { ok: false, offline: true, remaining: queue.length };
        }

        flushInProgress = true;
        notifyChange({ statusText: "Đang đồng bộ bài nộp lên hệ thống..." });

        let synced = 0;
        let permanentRejected = [];
        const remaining = [];

        for (let i = 0; i < queue.length; i++) {
            const item = queue[i];
            try {
                const res = await sendOnePayload(apiUrl, item);
                if (res && res.ok) {
                    synced++;
                } else if (res && res.code && PERMANENT_ERROR_CODES.has(res.code)) {
                    permanentRejected.push({ id: item.id, code: res.code, message: res.message || res.error || "Bị từ chối bởi máy chủ." });
                } else {
                    item.retries = (Number(item.retries) || 0) + 1;
                    item.lastError = (res && (res.message || res.error)) || "Máy chủ đang bận";
                    remaining.push(item);
                }
            } catch (err) {
                item.retries = (Number(item.retries) || 0) + 1;
                item.lastError = String(err && err.message ? err.message : err);
                remaining.push(item);
            }
        }

        writeQueue(remaining);
        flushInProgress = false;

        if (remaining.length > 0) {
            scheduleNextFlush();
            notifyChange({
                synced,
                permanentRejected,
                statusText: `⏳ Còn ${remaining.length} bài chờ đồng bộ (sẽ tự thử lại khi kết nối ổn định).`
            });
            return { ok: false, synced, remaining: remaining.length, permanentRejected };
        }

        sessionAttemptCount = 0;
        notifyChange({
            synced,
            permanentRejected,
            statusText: synced > 0 ? "☁️ Đã đồng bộ bài nộp lên hệ thống thành công!" : ""
        });
        return { ok: true, synced, remaining: 0, permanentRejected };
    }

    /**
     * Nộp 1 bài vào hàng đợi an toàn và gửi lên GAS.
     * Nếu isAutoSubmit = true -> áp Random Jitter 500ms..10000ms chống nghẽn đồng loạt.
     */
    function submitWithQueue(payload, opts) {
        const options = opts || {};
        const apiUrl = getApiUrl();
        if (!apiUrl || !payload || !payload.username || !payload.deviceId) {
            return Promise.resolve({ ok: true, localOnly: true });
        }

        enqueueSubmission(payload);
        sessionAttemptCount = 0;

        const isAuto = !!options.isAutoSubmit;
        const isFastPostgres = getApiUrl().startsWith('/api/');
        const jitterMs = isAuto ? (isFastPostgres ? Math.floor(Math.random() * 250) : Math.floor(500 + Math.random() * 9500)) : 0;

        if (typeof options.onStatus === "function") {
            options.onStatus(
                isAuto
                    ? `⏳ Đang đồng bộ bài nộp lên hệ thống (chờ xếp hàng ${(jitterMs / 1000).toFixed(1)}s để tránh nghẽn mạng)...`
                    : "⏳ Đang đồng bộ bài nộp lên hệ thống..."
            );
        }

        return new Promise((resolve) => {
            const run = async () => {
                const result = await flushSubmissionQueue({ manual: true });
                if (typeof options.onStatus === "function") {
                    if (result.permanentRejected && result.permanentRejected.length > 0) {
                        options.onStatus("⚠️ " + result.permanentRejected[0].message, "error");
                    } else if (result.ok) {
                        options.onStatus("☁️ Đã nộp bài & đồng bộ điểm về bảng điểm của cô!", "ok");
                    } else {
                        options.onStatus("⏳ Đã lưu an toàn trên máy — sẽ tự động đồng bộ lên bảng điểm khi có mạng!", "warn");
                    }
                }
                resolve(result);
            };
            if (jitterMs > 0) setTimeout(run, jitterMs);
            else run();
        });
    }

    // Tự động đẩy hàng đợi khi có mạng trở lại hoặc có thay đổi từ tab/iframe khác
    if (typeof window !== "undefined") {
        window.addEventListener("online", () => {
            sessionAttemptCount = 0;
            flushSubmissionQueue({ isRetry: true });
        });
        window.addEventListener("storage", (e) => {
            if (e && e.key === PENDING_QUEUE_KEY) notifyChange();
        });
    }

    window.SubmissionSync = {
        PENDING_QUEUE_KEY,
        getApiUrl,
        readQueue,
        getPendingCount,
        enqueueSubmission,
        flushSubmissionQueue,
        submitWithQueue,
        onChange
    };
})();
