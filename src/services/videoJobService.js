/**
 * Wait for a backend video job and resolve with its completed result.
 *
 * @param {string} endpoint - The video submission endpoint.
 * @param {string} jobId - The job identifier returned by the API.
 * @param {(progress: number) => void} onProgress - Progress callback.
 * @param {AbortSignal} [signal] - Cancels the progress stream when aborted.
 * @returns {Promise<unknown>} The completed prediction result.
 */
export const waitForVideoJob = (endpoint, jobId, onProgress = () => {}, signal) => new Promise((resolve, reject) => {
    if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
    }
    const eventSource = new EventSource(`${endpoint}/progress/${encodeURIComponent(jobId)}`);
    let settled = false;
    let reconnectTimer;

    const clearReconnectTimer = () => {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
    };

    const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        clearReconnectTimer();
        eventSource.close();
        signal?.removeEventListener("abort", onAbort);
        callback(value);
    };

    const onAbort = () => finish(reject, new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", onAbort, { once: true });

    eventSource.onopen = clearReconnectTimer;
    eventSource.onmessage = (event) => {
        if (settled) return;
        clearReconnectTimer();
        try {
            const payload = JSON.parse(event.data);
            onProgress(Number(payload.progress) || 0);
            if (payload.status === "completed") finish(resolve, payload.result);
            if (payload.status === "failed") finish(reject, new Error(payload.error || "Video prediction failed."));
        } catch {
            finish(reject, new Error("Invalid progress response from the video prediction service."));
        }
    };

    eventSource.onerror = () => {
        if (settled) return;
        const connectionLost = () => finish(reject, new Error("The video prediction progress connection was lost."));
        if (eventSource.readyState === EventSource.CLOSED) {
            connectionLost();
        } else if (reconnectTimer === undefined) {
            // EventSource reconnects automatically to the existing job.
            console.warn("Video progress disconnected; waiting for automatic reconnection.");
            reconnectTimer = setTimeout(connectionLost, 120000);
        }
    };
});
