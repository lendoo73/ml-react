import assert from "node:assert/strict";
import test from "node:test";
import {
    colorizeSemanticClassMap,
    getSemanticClassEntries,
    normalizeSemanticPrediction,
    semanticPredictionContainsClass,
} from "./semanticSegmentationUtils.js";

test("normalizes the documented image response array and webcam response object", () => {
    const prediction = { width: 1, height: 1, class_map: [[0]], class_names: { 0: "road" } };

    assert.equal(normalizeSemanticPrediction([prediction]), prediction);
    assert.equal(normalizeSemanticPrediction(prediction), prediction);
    assert.equal(normalizeSemanticPrediction([]), null);
});

test("colorizes class IDs consistently and leaves ignored pixels transparent", () => {
    const first = colorizeSemanticClassMap([[0, 1, 255]]);
    const repeated = colorizeSemanticClassMap([[0, 1, 255]]);

    assert.deepEqual(first, repeated);
    assert.equal(first.pixels[3], 255);
    assert.equal(first.pixels[7], 255);
    assert.deepEqual(Array.from(first.pixels.slice(8, 12)), [0, 0, 0, 0]);
    assert.notDeepEqual(Array.from(first.pixels.slice(0, 3)), Array.from(first.pixels.slice(4, 7)));
});

test("renders only selected class IDs and hides every class when selection is empty", () => {
    const filtered = colorizeSemanticClassMap([[0, 1, 1]], new Set([1]));
    const hidden = colorizeSemanticClassMap([[0, 1]], new Set());

    assert.equal(filtered.pixels[3], 0);
    assert.equal(filtered.pixels[7], 255);
    assert.deepEqual(Array.from(hidden.pixels).filter((_, index) => index % 4 === 3), [0, 0]);
});

test("matches the backend class name instead of the Pexels search phrase", () => {
    const prediction = {
        class_map: [[0, 1]],
        class_names: { 0: "traffic_light", 1: "road" },
    };

    assert.equal(semanticPredictionContainsClass(prediction, "traffic light"), true);
    assert.equal(semanticPredictionContainsClass(prediction, "street lighting"), false);
});

test("rejects malformed class maps and lists present classes without pixel counts", () => {
    assert.throws(() => colorizeSemanticClassMap([[0], [1, 2]]), /equal, non-zero width/);
    assert.throws(() => colorizeSemanticClassMap([[0.5]]), /integers/);

    const classes = getSemanticClassEntries({
        class_map: [[1, 1, 255], [0, 1, 0]],
        class_names: { 0: "road", 1: "sidewalk" },
    });

    assert.deepEqual(classes.map(({ id, name }) => ({ id, name })), [
        { id: 0, name: "road" },
        { id: 1, name: "sidewalk" },
    ]);
    assert.ok(classes.every((entry) => !("count" in entry)));
});
