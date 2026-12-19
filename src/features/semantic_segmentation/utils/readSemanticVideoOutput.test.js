import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readSemanticClassMapVideoResponse } from "./readSemanticVideoOutput.js";

test("semantic sources use class-map output without exposing an output selector", async () => {
    const pageSource = await readFile(new URL("../pages/yolo26/Yolo26SemanticSegmentation.jsx", import.meta.url), "utf8");
    const imageSource = await readFile(new URL("../components/SemanticSegmentationImage.jsx", import.meta.url), "utf8");
    const webcamSource = await readFile(new URL("../components/SemanticSegmentationWebcam.jsx", import.meta.url), "utf8");

    assert.doesNotMatch(pageSource, /semantic-segmentation-output|outputSelector/);
    assert.match(pageSource, /queryParams: \{ output: CLASS_MAP_OUTPUT \}/);
    assert.match(pageSource, /output=\{CLASS_MAP_OUTPUT\}/);
    assert.match(pageSource, /responseParser=\{readSemanticClassMapVideoResponse\}/);
    assert.match(imageSource, /output === "class_map" \? decodeSemanticPngResponse/);
    assert.match(webcamSource, /getWebSocketUrl\(model\.apiModel, output\)/);
});

test("semantic class-map video decodes streamed masks and completes progress", async () => {
    const previousCreateImageBitmap = globalThis.createImageBitmap;
    const previousDocument = globalThis.document;
    globalThis.createImageBitmap = async () => ({
        width: 1,
        height: 1,
        close() {},
    });
    globalThis.document = {
        createElement: () => ({
            width: 0,
            height: 0,
            getContext: () => ({
                drawImage() {},
                getImageData: () => ({ data: new Uint8ClampedArray([7, 7, 7, 255]) }),
            }),
        }),
    };

    try {
        const events = [
            {
                type: "frame",
                frame_index: 0,
                width: 1,
                height: 1,
                class_ids: [7],
                class_names: { 7: "road" },
                mask_png: "AA==",
                progress: 50,
            },
            { type: "completed", progress: 100, frame_count: 1 },
        ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
        const progress = [];
        const frames = await readSemanticClassMapVideoResponse(
            new Response(events, { headers: { "content-type": "text/event-stream" } }),
            { onProgress: (value) => progress.push(value) },
        );

        assert.equal(frames.length, 1);
        assert.deepEqual([...frames[0].mask_ids], [7]);
        assert.deepEqual(frames[0].segmentations, [{ class_name: "road" }]);
        assert.deepEqual(progress, [50, 100]);
    } finally {
        if (previousCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
        else globalThis.createImageBitmap = previousCreateImageBitmap;
        if (previousDocument === undefined) delete globalThis.document;
        else globalThis.document = previousDocument;
    }
});
