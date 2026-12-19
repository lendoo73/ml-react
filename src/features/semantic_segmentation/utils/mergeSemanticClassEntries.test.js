import assert from "node:assert/strict";
import test from "node:test";
import { mergeSemanticClassEntries } from "./mergeSemanticClassEntries.js";

test("keeps detected classes across frames and only appends newly observed classes", () => {
    const road = { id: 0, name: "road", color: [1, 2, 3] };
    const car = { id: 13, name: "car", color: [4, 5, 6] };
    const sidewalk = { id: 1, name: "sidewalk", color: [7, 8, 9] };

    const afterFirstFrame = mergeSemanticClassEntries([], [road, car]);
    const afterFrameWithoutCar = mergeSemanticClassEntries(afterFirstFrame, [road, sidewalk]);

    assert.deepEqual(afterFrameWithoutCar, [road, car, sidewalk]);
    assert.strictEqual(mergeSemanticClassEntries(afterFrameWithoutCar, [road]), afterFrameWithoutCar);
});
