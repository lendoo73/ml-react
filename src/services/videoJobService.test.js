import assert from "node:assert/strict";
import test from "node:test";
import { waitForVideoJob } from "./videoJobService.js";

test("video progress streams resolve, report failures, and close on cancellation", async () => {
    const original = globalThis.EventSource;
    const connections = [];
    globalThis.EventSource = class {
        constructor(url) {
            this.url = url;
            this.closed = false;
            connections.push(this);
        }

        close() { this.closed = true; }
    };

    try {
        const progress = [];
        const completed = waitForVideoJob("/predict/video", "job/1", (value) => progress.push(value));
        const first = connections.at(-1);
        assert.equal(first.url, "/predict/video/progress/job%2F1");
        first.onmessage({ data: JSON.stringify({ status: "running", progress: 42 }) });
        first.onmessage({ data: JSON.stringify({ status: "completed", progress: 100, result: { download_url: "/result" } }) });
        assert.deepEqual(await completed, { download_url: "/result" });
        assert.deepEqual(progress, [42, 100]);
        assert.equal(first.closed, true);

        const failed = waitForVideoJob("/predict/video", "job2");
        const second = connections.at(-1);
        second.onmessage({ data: JSON.stringify({ status: "failed", error: "Processing failed" }) });
        await assert.rejects(failed, /Processing failed/);
        assert.equal(second.closed, true);

        const controller = new AbortController();
        const cancelled = waitForVideoJob("/predict/video", "job3", undefined, controller.signal);
        const third = connections.at(-1);
        controller.abort();
        await assert.rejects(cancelled, { name: "AbortError" });
        assert.equal(third.closed, true);
        await assert.rejects(waitForVideoJob("/predict/video", "job4", undefined, controller.signal), { name: "AbortError" });
        assert.equal(connections.length, 3);
    } finally {
        globalThis.EventSource = original;
    }
});
