import assert from "node:assert/strict";
import test from "node:test";
import { estimateDuration, readTimingSamples } from "./predictionTiming.js";

test("estimates recent successful durations, with no invented first estimate", () => {
    assert.equal(estimateDuration([]), null);
    assert.equal(estimateDuration([1000, 2000, 3000]), 2000);
    const samples = readTimingSamples([1000, 2000, 3000, 4000, 5000, 6000]);
    assert.deepEqual(samples, [2000, 3000, 4000, 5000, 6000]);
    assert.equal(estimateDuration(samples), 4000);
});

test("rejects corrupt timing history", () => {
    for (const value of [null, {}, [0], [-1], ["100"], [NaN], [Infinity]]) {
        assert.throws(() => readTimingSamples(value), /Invalid/);
    }
});
