import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import test from "node:test";
import { deflateSync } from "node:zlib";
import { decodeDepthVideoFrame, readDepthVideoStream } from "./readDepthVideoStream.js";

const responseFor = (events) => new Response(events, {
    headers: { "content-type": "text/event-stream" },
});
const event = (payload) => `data: ${JSON.stringify(payload)}\n\n`;
const makeFrame = () => {
    const bytes = Buffer.alloc(8);
    bytes.writeFloatLE(1.25, 0);
    bytes.writeFloatLE(2.5, 4);
    return {
        type: "frame",
        frame_index: 0,
        width: 2,
        height: 1,
        progress: 50,
        depth_deflate: deflateSync(bytes).toString("base64"),
    };
};

test("reads and decodes compressed depth frames and progress", async () => {
    const progress = [];
    const stream = event(makeFrame()) + event({ type: "completed", frame_count: 1 });
    const frames = await readDepthVideoStream(responseFor(stream), {
        onProgress: (value) => progress.push(value),
    });
    const decoded = await decodeDepthVideoFrame(frames[0]);
    assert.deepEqual([...decoded.depth_map], [1.25, 2.5]);
    assert.equal(decoded.unit, "m");
    assert.deepEqual(progress, [50, 100]);
});

test("handles event boundaries split across chunks", async () => {
    const text = event(makeFrame()) + event({ type: "completed", frame_count: 1 });
    const bytes = new TextEncoder().encode(text.replaceAll("\n\n", "\r\n\r\n"));
    const response = new Response(new ReadableStream({
        start(controller) {
            for (let index = 0; index < bytes.length; index += 3) {
                controller.enqueue(bytes.slice(index, index + 3));
            }
            controller.close();
        },
    }), { headers: { "content-type": "text/event-stream" } });
    assert.equal((await readDepthVideoStream(response)).length, 1);
});

test("rejects failed, incomplete, out-of-order, and inconsistent streams", async () => {
    for (const stream of [
        event({ type: "failed", error: "inference failed" }),
        event(makeFrame()),
        event({ ...makeFrame(), frame_index: 1 }),
        event(makeFrame()) + event({ type: "completed", frame_count: 2 }),
        event({ type: "completed", frame_count: 0 }),
    ]) {
        await assert.rejects(readDepthVideoStream(responseFor(stream)));
    }
    await assert.rejects(readDepthVideoStream(new Response("not a stream")));
    const frames = await readDepthVideoStream(responseFor(
        event({ ...makeFrame(), width: 3 }) + event({ type: "completed", frame_count: 1 }),
    ));
    await assert.rejects(decodeDepthVideoFrame(frames[0]), /dimensions/);
});
