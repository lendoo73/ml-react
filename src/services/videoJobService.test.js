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

test("temporary progress disconnects reconnect to the same job", async (t) => {
    const original = globalThis.EventSource;
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const connections = [];
    globalThis.EventSource = class {
        static CLOSED = 2;
        readyState = 0;
        constructor(url) { this.url = url; connections.push(this); }
        close() { this.closed = true; }
    };
    try {
        const result = waitForVideoJob("/predict/video", "existing-job");
        const source = connections[0];
        source.onerror();
        t.mock.timers.tick(119000);
        source.onopen();
        t.mock.timers.tick(2000);
        assert.equal(source.closed, undefined);
        source.onerror();
        source.onmessage({ data: JSON.stringify({ status: "running", progress: 71 }) });
        t.mock.timers.tick(120000);
        assert.equal(source.closed, undefined);
        source.onmessage({ data: JSON.stringify({ status: "completed", result: { download_url: "/result" } }) });
        assert.deepEqual(await result, { download_url: "/result" });
        assert.equal(connections.length, 1);
        assert.equal(source.closed, true);
    } finally {
        globalThis.EventSource = original;
    }
});

test("permanent disconnects fail and cancellation clears recovery timers", async (t) => {
    const original = globalThis.EventSource;
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let source;
    globalThis.EventSource = class {
        static CLOSED = 2;
        readyState = 0;
        constructor() { source = this; }
        close() { this.closed = true; }
    };
    try {
        const timedOut = waitForVideoJob("/predict/video", "job");
        const timeoutCheck = assert.rejects(timedOut, /connection was lost/);
        source.onerror();
        t.mock.timers.tick(60000);
        source.onerror();
        t.mock.timers.tick(60000);
        await timeoutCheck;
        assert.equal(source.closed, true);

        const closed = waitForVideoJob("/predict/video", "job");
        source.readyState = 2;
        source.onerror();
        await assert.rejects(closed, /connection was lost/);

        const controller = new AbortController();
        const cancelled = waitForVideoJob("/predict/video", "job", undefined, controller.signal);
        source.onerror();
        controller.abort();
        await assert.rejects(cancelled, { name: "AbortError" });
        t.mock.timers.tick(120000);
        assert.equal(source.closed, true);
    } finally {
        globalThis.EventSource = original;
    }
});
