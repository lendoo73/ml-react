import test from "node:test";
import assert from "node:assert/strict";
import { colorizeDepthMap, depthAtPosition, depthPositionFromPointer, inspectDepthMap } from "./depthMap.js";

const range = { max: 8, stops: [0.25, 0.5, 0.75] };

test("colors exact stops, interpolates, and clamps distances above maximum", () => {
    let pixels;
    globalThis.document = {
        createElement: () => ({
            getContext: () => ({
                createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
                putImageData: (data) => { pixels = [...data.data]; },
            }),
        }),
    };
    try {
        const prediction = { width: 7, height: 1, depth_map: [[0, 1, 2, 4, 6, 8, 10]] };
        assert.equal(colorizeDepthMap(prediction, range).maximum, 10);
        assert.deepEqual(pixels, [
            255, 0, 0, 255, 255, 128, 0, 255, 255, 255, 0, 255,
            0, 255, 0, 255, 0, 0, 255, 255, 128, 0, 255, 255, 128, 0, 255, 255,
        ]);
        colorizeDepthMap({ width: 1, height: 1, depth_map: new Float32Array([2]) }, { max: 8, stops: [0.5, 0.6, 0.8] });
        assert.deepEqual(pixels, [255, 128, 0, 255]);
    } finally {
        delete globalThis.document;
    }
});

test("finds the highest distance independently of the selected color scale", () => {
    assert.equal(inspectDepthMap([{ width: 2, height: 1, depth_map: [[1, 3]] }]).maximum, 3);
    assert.equal(inspectDepthMap({ width: 2, height: 1, depth_map: new Float32Array([8, 2]) }).maximum, 8);
});

test("maps pointer coordinates through contained media and reads the underlying pixel", () => {
    const bounds = { left: 10, top: 20, width: 200, height: 200 };
    assert.equal(depthPositionFromPointer(bounds, 4, 2, 60, 40), null);
    assert.deepEqual(depthPositionFromPointer(bounds, 4, 2, 135, 145), { x: 0.625, y: 0.75 });
    assert.equal(depthPositionFromPointer(bounds, 4, 2, 210, 145), null);
    const position = { x: 0.625, y: 0.75 };
    assert.equal(depthAtPosition({ width: 4, height: 2, depth_map: [[1, 2, 3, 4], [5, 6, 7, 8]] }, position), 7);
    assert.equal(depthAtPosition({ width: 4, height: 2, depth_map: new Float32Array([1, 2, 3, 4, 5, 6, 7, 8]) }, position), 7);
    assert.equal(depthPositionFromPointer({ ...bounds, width: 0 }, 4, 2, 10, 10), null);
});

test("rejects malformed predictions and invalid ranges", () => {
    for (const value of [
        null, { width: 2, height: 1, depth_map: [[1]] },
        { width: 1, height: 1, depth_map: [[NaN]] },
    ]) assert.throws(() => inspectDepthMap(value), /Invalid depth/);
    for (const value of [
        null, { max: 0, stops: [0.25, 0.5, 0.75] },
        { max: 10, stops: [0.5, 0.5, 0.75] }, { max: 10, stops: [0.25, 0.5, 1] },
    ]) assert.throws(() => colorizeDepthMap({ width: 1, height: 1, depth_map: [[1]] }, value), /Invalid depth color range/);
});
